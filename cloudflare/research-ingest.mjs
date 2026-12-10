// Narrow research ingestion capability: cannot publish, read private records or authorize delivery.
import {validateSource,initSources} from './materials.mjs';
import {adminEditorial,editorialFeedbackSummary} from './editorial.mjs';
import {importCollection,initLibrary} from './library.mjs';
import {adminGoods} from './goods.mjs';
import {saveBenefitDraft} from './benefits.mjs';
import {importInbox,importEditorialBatch,enforceEditorialQualityVersion} from './skill-inbox.mjs';
import {importMaterialInbox,importMaterialBatch,materialRecoveryDays} from './material-inbox.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
export async function researchAuth(req,env){
 const secret=env.SHOP_RESEARCH_TOKEN;
 const supplied=req.headers.get('Authorization')||'';
 if(typeof secret!=='string'||secret.length<32||secret.length>256||!supplied.startsWith('Bearer ')||supplied.length>263)return false;
 const enc=new TextEncoder(),a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(secret))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(supplied.slice(7))));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export async function readResearchRaw(req,limit=32768){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||'')||Number(req.headers.get('Content-Length')||0)>limit)throw Error('invalid research body');
 const reader=req.body?.getReader();if(!reader)throw Error('missing body');const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('body limit');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length}
 return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
}
export async function researchBody(req){const d=JSON.parse(await readResearchRaw(req));if(!d||typeof d!=='object'||Array.isArray(d))throw Error('invalid json');return d;}
// Exact manifest bytes are shared by the direct transport and fixed GitHub fallback.
// The existing importers perform validation, deduplication and database readback; no approval capability.
export async function ingestResearchManifest(db,req,track,json,now=Date.now(),requireQuality=false){
 const raw=await readResearchRaw(req,65536),pack=JSON.parse(raw),day=pack?.day;
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!materialRecoveryDays(now).includes(day)||track==='editorial'&&!materialRecoveryDays(now).slice(0,2).includes(day))return json({error:'日期超出允许同步范围'},400);
 if(track==='editorial'){try{enforceEditorialQualityVersion(pack,day,requireQuality)}catch{return json({error:'新情报须符合内容质量V2合同'},400)}}
 const r=track==='editorial'?(pack.batch_id===undefined?await importInbox(db,day,raw,now):await importEditorialBatch(db,day,raw,now)):(pack.batch_id===undefined?await importMaterialInbox(db,day,raw,now):await importMaterialBatch(db,day,raw,now));
 const ok=['stored-draft','no-qualified-content'].includes(r.state),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
 const counts=Object.fromEntries((track==='editorial'?['editorial','benefits','materials','skipped']:['sources','materials','awaiting_files','skipped']).filter(k=>Number.isInteger(r[k])).map(k=>[k,r[k]]));
 return json({track,day,...(pack.batch_id!==undefined?{batch_id:r.batch_id}:{}),state:r.state,...counts,duplicate:r.duplicate===true,request_sha256:digest,database_verified:ok,published:false},ok?200:r.state==='invalid-manifest'?400:409);
}
export async function ingestResearch(db,path,d,json){
 if(path==='/api/research/feedback')return json(await editorialFeedbackSummary(db));
 if(path==='/api/research/editorial')return adminEditorial(db,'/api/admin/editorial/import','POST',d,json);
 if(path==='/api/research/editorial-draft'){
  if(d.state!=='review-required'||d.published!==false||d.verified_revenue!==null||typeof d.source!=='string'||!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/blob\/[a-f0-9]{40}\/[A-Za-z0-9_./%-]+$/.test(d.source)||!Number.isSafeInteger(d.source_line)||d.source_line<1||d.source_line>1000000)return json({error:'仅接收有固定版本证据的待审情报'},400);
  if(d.source.split('/').some(x=>x==='..'||x==='.')||!['guide','opportunity','resource'].includes(d.category))return json({error:'来源或分类不合法'},400);
  return adminEditorial(db,'/api/admin/editorial/draft','POST',{category:d.category,title:d.title,summary:d.summary,action:d.action,risk:d.risk,source:d.source,source_label:'GitHub 版本证据 · 第'+d.source_line+'行 · 待核验',day:d.day},json);
 }
 if(path==='/api/research/collection')return importCollectionAfterInit(db,d,json);
 if(path==='/api/research/material-draft'){
  if(d.state!=='review-required'||d.published!==false)return json({error:'只允许提交待审原创资料'},400);
  return adminGoods(db,'/api/admin/goods/draft','POST',{id:d.id,kit:d.kit},json);
 }
 if(path==='/api/research/benefit-draft')return saveBenefitDraft(db,d,json);
 if(path!=='/api/research/sources')return json({error:'Not found'},404);
 if(!Array.isArray(d.sources)||d.sources.length>20)return json({error:'最多20条公开来源'},400);
 let rows;try{rows=d.sources.map(x=>validateSource({title:x.title,url:x.url,kind:x.kind,rights:'link-only',evidence:'每日公开研究线索；尚未核实再分发授权。'}))}catch{return json({error:'来源清单无效'},400)}
 await initSources(db);
 const now=Math.floor(Date.now()/1000),result=rows.length?await db.batch(rows.map(x=>q(db,"INSERT INTO sf_material_sources SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_material_sources)<300 ON CONFLICT(url) DO NOTHING",crypto.randomUUID(),x.title,x.url,x.kind,x.rights,x.evidence,now,now))):[];
 return json({imported:result.reduce((n,r)=>n+(r.meta?.changes||0),0),candidates:rows.length});
}
async function importCollectionAfterInit(db,d,json){await initLibrary(db);return importCollection(db,d,json)}
