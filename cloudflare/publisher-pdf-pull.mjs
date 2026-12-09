// Bounded, reviewed publisher collection pilot. Only the fixed original file may be fetched.
// This is internal review storage, not commercial clearance or publication.
import {initLibrary,importCollection,adminLibrary} from './library.mjs';
import {supabaseFiles} from './supabase-files.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const ITEM=Object.freeze({
 state:'downloaded-review-required',commercial_clearance:false,
 title:'Business/Technical Mathematics',authors:'Izabela Mazur and Kim Moshenko; edited by Harper Friedman',
 source:'https://pressbooks.bccampus.ca/mycopy/',
 license:'CC BY 4.0, except where otherwise noted',license_url:'https://creativecommons.org/licenses/by/4.0/',
 category:'university-courses',pages:920,bytes:27556393,sha256:'43e842a707630d769dac73e60f566cafbe23c9b9978c169b469f4ad0f4dc96f7'
});
const START='https://pressbooks.bccampus.ca/mycopy/open/download?type=pdf';
const dayFor=t=>new Date(t+8*3600000).toISOString().slice(0,10);
const response=(v,status=200)=>Response.json(v,{status});
async function init(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_publisher_pdf_runs(day TEXT PRIMARY KEY,state TEXT NOT NULL,checked INTEGER NOT NULL)").run()}
function allowed(u){return u.protocol==='https:'&&u.hostname==='pressbooks.bccampus.ca'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/mycopy/')}
async function fetchOriginal(fetcher){
 let url=new URL(START);
 for(let attempt=0;attempt<3;attempt++){
  if(!allowed(url))throw Error('publisher origin rejected');
  const r=await fetcher(url.href,{headers:{Accept:'application/pdf','User-Agent':'SideDo-private-pdf-review'},redirect:'manual',signal:AbortSignal.timeout(30000)});
  if([301,302,303,307,308].includes(r.status)){
   const location=r.headers.get('Location');await r.body?.cancel();if(!location)throw Error('invalid redirect');
   url=new URL(location,url);continue;
  }
  if(!r.ok||! /^(application\/pdf|application\/octet-stream)(?:;|$)/i.test(r.headers.get('Content-Type')||'')||!r.body){await r.body?.cancel();throw Error('publisher response invalid')}
  return r;
 }
 throw Error('too many redirects');
}
export async function collectPublisherPdf(db,env,now=Date.now(),fetcher=fetch){
 if(env.SHOP_PUBLISHER_PDF_REVIEW!=='1')return {state:'disabled'};
 await init(db);await initLibrary(db);
 const day=dayFor(now),t=Math.floor(now/1000);
 const previous=await q(db,'SELECT state FROM sf_library WHERE sha256=? AND stored IS NOT NULL',ITEM.sha256).first();
 if(previous)return {day,state:'already-collected',file_state:previous.state};
 const attempts=await db.prepare('SELECT COUNT(*) AS n FROM sf_publisher_pdf_runs').first();
 if(attempts.n>=3)return {day,state:'pilot-attempt-limit'};
 const lock=await q(db,"INSERT INTO sf_publisher_pdf_runs VALUES(?,'running',?) ON CONFLICT(day) DO NOTHING",day,t).run();
 if(!lock.meta.changes)return {day,state:'already-attempted'};
 const finish=async state=>{await q(db,'UPDATE sf_publisher_pdf_runs SET state=?,checked=? WHERE day=?',state,t,day).run();return {day,state}};
 try{
  const storage=env.MATERIAL_FILES||supabaseFiles(env);
  if(!storage||storage.isPrivate&&!await storage.isPrivate())return finish('storage-unavailable');
  await importCollection(db,{published:false,review_required:true,materials:[ITEM]},response);
  const row=await q(db,'SELECT * FROM sf_library WHERE sha256=?',ITEM.sha256).first();
  if(!row||row.bytes!==ITEM.bytes||row.pages!==ITEM.pages||row.source!==ITEM.source||row.license!==ITEM.license||row.license_url!==ITEM.license_url||row.state!=='awaiting-file')return finish('metadata-conflict');
  const raw=await fetchOriginal(fetcher);
  // The private library applies its existing byte limits, digest check, upload and full readback.
  const uploaded=await adminLibrary(new Request('https://internal.invalid/api/admin/library/file/'+ITEM.sha256,{method:'PUT',headers:{'Content-Type':'application/pdf',...(raw.headers.get('Content-Length')?{'Content-Length':raw.headers.get('Content-Length')}:{})},body:raw.body,duplex:'half'}),env,response,async()=>null);
  if(!uploaded.ok)return finish(uploaded.status===400?'source-version-changed':'private-upload-failed');
  const stored=await q(db,'SELECT state,stored FROM sf_library WHERE sha256=?',ITEM.sha256).first();
  return finish(stored?.state==='stored-review'&&stored.stored?'stored-review':'storage-readback-failed');
 }catch{return finish('collection-failed')}
}
export async function publisherPdfStatus(db,env,json){
 await init(db);await initLibrary(db);
 const row=await q(db,'SELECT state,stored FROM sf_library WHERE sha256=?',ITEM.sha256).first();
 const runs=(await db.prepare('SELECT day,state,checked FROM sf_publisher_pdf_runs ORDER BY day DESC LIMIT 7').all()).results;
 return json({enabled:env.SHOP_PUBLISHER_PDF_REVIEW==='1',title:ITEM.title,pages:ITEM.pages,bytes:ITEM.bytes,file_state:row?.state||'not-registered',stored:!!row?.stored,runs,note:'固定出版社文件私有收集验收，未自动审核或发布。许可例外、署名、内容及安全仍须独立审核。'});
}
