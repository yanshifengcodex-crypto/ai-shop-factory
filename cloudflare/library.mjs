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
const LIBRARY_SQL="CREATE TABLE IF NOT EXISTS sf_library(sha256 TEXT PRIMARY KEY,title TEXT NOT NULL,authors TEXT NOT NULL,source TEXT NOT NULL,license TEXT NOT NULL,license_url TEXT NOT NULL,category TEXT NOT NULL,bytes INTEGER NOT NULL,pages INTEGER NOT NULL,state TEXT NOT NULL,rights_note TEXT NOT NULL,created INTEGER NOT NULL,stored INTEGER)";
export async function initLibrary(db){await db.prepare(LIBRARY_SQL).run()}
// Version-specific attachment approval. Never expose the private bucket URL.
const PDF_DELIVERY_SQL="CREATE TABLE IF NOT EXISTS sf_goods_pdf(gid TEXT NOT NULL,version INTEGER NOT NULL,sha256 TEXT NOT NULL,attribution TEXT NOT NULL,review_note TEXT NOT NULL,approved INTEGER NOT NULL,PRIMARY KEY(gid,version))";
export async function initPdfDelivery(db){await db.batch([LIBRARY_SQL,PDF_DELIVERY_SQL].map(sql=>db.prepare(sql)))}
function hex(bytes){return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
async function verifiedPdf(storage,row){
 if(!storage||storage.isPrivate&&!await storage.isPrivate().catch(()=>false))return null;
 const f=await storage.get('review/'+row.sha256+'.pdf');
 if(!f||f.size!==row.bytes||!Number.isSafeInteger(row.bytes)||row.bytes<1024||row.bytes>MAX_PDF){if(f?.body?.cancel)await f.body.cancel().catch(()=>{});return null}
 const data=f.body instanceof Uint8Array?f.body:await bounded({headers:new Headers(),body:f.body},row.bytes);
 if(data.length!==row.bytes||new TextDecoder().decode(data.slice(0,5))!=='%PDF-'||!new TextDecoder().decode(data.slice(-2048)).includes('%%EOF')||hex(await crypto.subtle.digest('SHA-256',data))!==row.sha256)return null;
 return data;
}
export async function pdfInfo(db,gid,version){
 const row=await q(db,"SELECT l.title,l.authors,l.source,l.license,l.license_url,l.pages,l.bytes,p.attribution FROM sf_goods_pdf p JOIN sf_library l ON l.sha256=p.sha256 WHERE p.gid=? AND p.version=? AND l.state='delivery-review-passed' AND l.stored IS NOT NULL",gid,version).first();
 return row||null;
}
export async function deliverPdf(db,env,gid,version,uid,json){
 const find=()=>q(db,"SELECT l.* FROM sf_goods_pdf p JOIN sf_library l ON l.sha256=p.sha256 JOIN sf_goods g ON g.id=p.gid JOIN sf_goods_claims c ON c.gid=g.id AND c.uid=? WHERE p.gid=? AND p.version=? AND l.state='delivery-review-passed' AND l.stored IS NOT NULL AND (g.state='published' OR g.state='withdrawn') AND (g.version=p.version OR EXISTS(SELECT 1 FROM sf_goods_archive a WHERE a.gid=g.id AND a.version=p.version))",uid,gid,version).first();
 const row=await find();
 if(!row)return json({error:'该版本没有可交付的已审 PDF，或授权已撤回'},404);
 try{
  const data=await verifiedPdf(env.MATERIAL_FILES||supabaseFiles(env),row);
  if(!data)return json({error:'私有文件完整性核验失败'},503);
  // Recheck entitlement and rights after storage IO, before responding. No public or signed URL.
  const current=await find();if(!current||current.sha256!==row.sha256)return json({error:'资料权限或授权已变化'},409);
  return new Response(data,{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="toolkit-'+gid.slice(0,8)+'-v'+version+'.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }catch{return json({error:'私有文件暂不可用'},503)}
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
  await initPdfDelivery(db);
  const attachments=(await db.prepare('SELECT gid,version,sha256,attribution,approved FROM sf_goods_pdf ORDER BY approved DESC LIMIT 500').all()).results;
  return json({items:rows,attachments,storage:storageDetail==='ready'?'configured':'not-configured',storage_detail:storageDetail});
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
   const verified=await verifiedPdf(storage,row).catch(()=>null);
   if(!verified)return json({error:'存储读回哈希核验失败'},503);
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
 if(path==='/api/admin/library/attach'&&method==='POST'){
  const d=await body(req);
  if(!hashRE.test(d?.sha256||'')||typeof d.gid!=='string'||! /^[a-f0-9-]{36}$/.test(d.gid)||!Number.isSafeInteger(d.version)||d.version<1||d.confirm!==true)return json({error:'须指定待审商品版本并明确批准文件交付'},400);
  let attribution,note;try{attribution=str(d.attribution,1000);note=str(d.note,1000);if(attribution.length<12||note.length<20)throw Error('short')}catch{return json({error:'须提供完整署名及交付审核依据'},400)}
  await initPdfDelivery(db);
  const row=await q(db,"SELECT * FROM sf_library WHERE sha256=? AND state='delivery-review-passed' AND stored IS NOT NULL AND length(rights_note)>=20",d.sha256).first();
  const kit=await q(db,"SELECT id FROM sf_goods WHERE id=? AND version=? AND state='draft'",d.gid,d.version).first();
  if(!row||!kit)return json({error:'只允许绑定已完成文件级审核的真实 PDF 与未发布商品版本'},409);
  if(!await verifiedPdf(storage,row).catch(()=>null))return json({error:'文件存储或哈希核验失败'},503);
  const r=await q(db,"INSERT INTO sf_goods_pdf SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND version=? AND state='draft') AND EXISTS(SELECT 1 FROM sf_library WHERE sha256=? AND state='delivery-review-passed' AND stored IS NOT NULL) ON CONFLICT(gid,version) DO NOTHING",d.gid,d.version,d.sha256,attribution,note,Math.floor(Date.now()/1000),d.gid,d.version,d.sha256).run();
  return r.meta.changes?json({ok:true,gid:d.gid,version:d.version},201):json({error:'版本已有附件或审核状态已变化'},409);
 }
 if(path==='/api/admin/library/revoke'&&method==='POST'){
  const d=await body(req);if(!hashRE.test(d?.sha256||'')||d.confirm!==true)return json({error:'须明确确认撤销文件交付'},400);
  let note;try{note=str(d.note,1000);if(note.length<20)throw Error('short')}catch{return json({error:'须填写撤回原因'},400)}
  const r=await q(db,"UPDATE sf_library SET state='delivery-revoked',rights_note=rights_note||' | 撤回：'||? WHERE sha256=? AND state='delivery-review-passed'",note,d.sha256).run();
  return r.meta.changes?json({ok:true}):json({error:'文件未处于已审核状态'},409);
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
