import {supabaseFiles} from './supabase-files.mjs';

// Private file library. Metadata alone never counts as a stored file.
const q=(db,s,...a)=>db.prepare(s).bind(...a);
export const MAX_PDF=40*1024*1024;
const hashRE=/^[a-f0-9]{64}$/;
function str(v,max){if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error('invalid field');return v.trim()}
function https(v){const u=new URL(str(v,500));if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||[...u.searchParams.keys()].some(k=>/token|secret|password|signature|auth|credential|key/i.test(k)))throw Error('invalid source');return u.href}
export function validateCollection(row){
 if(!row||row.state!=='downloaded-review-required'||row.commercial_clearance!==false||!hashRE.test(row.sha256||'')||!Number.isSafeInteger(row.bytes)||row.bytes<1024||row.bytes>MAX_PDF||!Number.isSafeInteger(row.pages)||row.pages<1||row.pages>20000)throw Error('invalid collection');
 return {sha256:row.sha256,title:str(row.title,180),authors:str(row.authors,300),source:https(row.source),license:str(row.license,180),license_url:https(row.license_url),category:str(row.category,80),bytes:row.bytes,pages:row.pages};
}
export async function initLibrary(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_library(sha256 TEXT PRIMARY KEY,title TEXT NOT NULL,authors TEXT NOT NULL,source TEXT NOT NULL,license TEXT NOT NULL,license_url TEXT NOT NULL,category TEXT NOT NULL,bytes INTEGER NOT NULL,pages INTEGER NOT NULL,state TEXT NOT NULL,rights_note TEXT NOT NULL,created INTEGER NOT NULL,stored INTEGER)").run();
}
export async function importCollection(db,d,json){
 if(!d||d.published!==false||d.review_required!==true||!Array.isArray(d.materials)||d.materials.length<1||d.materials.length>10)return json({error:'无效的文件收集清单'},400);
 let rows;try{rows=d.materials.filter(r=>r?.state==='downloaded-review-required').map(validateCollection)}catch{return json({error:'文件元数据无效'},400)}
 if(!rows.length)return json({imported:0,skipped:d.materials.length});
 const now=Math.floor(Date.now()/1000);
 const results=await db.batch(rows.map(x=>q(db,"INSERT INTO sf_library SELECT ?,?,?,?,?,?,?,?,?,'awaiting-file','',?,NULL WHERE (SELECT COUNT(*) FROM sf_library)<500 ON CONFLICT(sha256) DO NOTHING",x.sha256,x.title,x.authors,x.source,x.license,x.license_url,x.category,x.bytes,x.pages,now)));
 return json({imported:results.reduce((n,r)=>n+(r.meta?.changes||0),0),candidates:rows.length,storage:'awaiting-file-or-existing'});
}
async function bounded(req,expected){
 if(Number(req.headers.get('Content-Length')||0)>expected||!req.body)throw Error('size');
 const reader=req.body.getReader(),data=new Uint8Array(expected);let pos=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(pos+value.length>expected)throw Error('size');data.set(value,pos);pos+=value.length}}finally{await reader.cancel().catch(()=>{})}
 if(pos!==expected)throw Error('size');
 return data;
}
export async function adminLibrary(req,env,json,body){
 const db=env.DB,path=new URL(req.url).pathname,method=req.method;
 await initLibrary(db);
 const storage=env.MATERIAL_FILES||supabaseFiles(env);
 if(path==='/api/admin/library'&&method==='GET'){
  const rows=(await db.prepare('SELECT * FROM sf_library ORDER BY created DESC,sha256 LIMIT 500').all()).results;
  let storageDetail='ready';
  if(!storage){
   if(!env.SHOP_SUPABASE_FILES_BUCKET)storageDetail='missing-bucket-variable';
   else if(!env.SHOP_AUTH_SERVICE_ROLE_KEY)storageDetail='missing-server-credential';
   else storageDetail='invalid-supabase-configuration';
  }else if(storage.isPrivate){
   try{
    if(!await storage.isPrivate())storageDetail='private-bucket-check-rejected';
   }catch{
    storageDetail='storage-request-failed';
   }
  }
  return json({items:rows,storage:storageDetail==='ready'?'configured':'not-configured',storage_detail:storageDetail});
 }
 if(path==='/api/admin/library/import'&&method==='POST')return importCollection(db,await body(req),json);
 const m=path.match(/^\/api\/admin\/library\/file\/([a-f0-9]{64})$/);
 if(m){
  const hash=m[1],row=await q(db,'SELECT * FROM sf_library WHERE sha256=?',hash).first();
  if(!row)return json({error:'先导入收集清单'},404);
  if(!storage||storage.isPrivate&&!await storage.isPrivate().catch(()=>false))return json({error:'私有文件存储未配置'},503);
  const key='review/'+hash+'.pdf';
  if(method==='PUT'){
   if(!/^application\/pdf(?:;|$)/i.test(req.headers.get('Content-Type')||''))return json({error:'仅接受 PDF'},415);
   let data;try{data=await bounded(req,row.bytes)}catch{return json({error:'文件大小不符'},400)}
   const head=new TextDecoder().decode(data.slice(0,5)),tail=new TextDecoder().decode(data.slice(-2048));
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
   if(head!=='%PDF-'||!tail.includes('%%EOF')||digest!==hash)return json({error:'PDF 或哈希不匹配'},400);
   await storage.put(key,data);
   const verified=await storage.head(key);
   if(!verified||verified.size!==row.bytes)return json({error:'存储读回检查失败'},503);
   await q(db,"UPDATE sf_library SET state=CASE WHEN state='awaiting-file' THEN 'stored-review' ELSE state END,stored=COALESCE(stored,?) WHERE sha256=?",Math.floor(Date.now()/1000),hash).run();
   return json({ok:true,sha256:hash,bytes:row.bytes});
  }
  if(method==='GET'){
   if(!row.stored)return json({error:'文件尚未入库'},404);
   const file=await storage.get(key);
   if(!file||file.size!==row.bytes)return json({error:'文件不可用'},503);
   return new Response(file.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+hash+'.pdf"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
  }
 }
 if(path==='/api/admin/library/review'&&method==='POST'){
  const d=await body(req);
  if(!hashRE.test(d?.sha256||'')||d.rights_checked!==true||d.quality_checked!==true||d.attribution_checked!==true)return json({error:'需完成文件级许可、内容与署名核对'},400);
  let note;try{note=str(d.note,1000);if(note.length<20)throw Error('short')}catch{return json({error:'请记录具体许可及例外审核依据'},400)}
  const r=await q(db,"UPDATE sf_library SET state='delivery-review-passed',rights_note=? WHERE sha256=? AND state='stored-review' AND stored IS NOT NULL",note,d.sha256).run();
  return r.meta.changes?json({ok:true}):json({error:'文件未入库或状态已变化'},409);
 }
 return json({error:'Not found'},404);
}
