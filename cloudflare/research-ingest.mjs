// Narrow research ingestion capability: cannot publish, read private records or authorize delivery.
import {validateSource,initSources} from './materials.mjs';
import {adminEditorial,editorialFeedbackSummary} from './editorial.mjs';
import {importCollection,initLibrary} from './library.mjs';
import {adminGoods} from './goods.mjs';
import {saveBenefitDraft} from './benefits.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
export async function researchAuth(req,env){
 const secret=env.SHOP_RESEARCH_TOKEN;
 const supplied=req.headers.get('Authorization')||'';
 if(typeof secret!=='string'||secret.length<32||secret.length>256||!supplied.startsWith('Bearer ')||supplied.length>263)return false;
 const enc=new TextEncoder(),a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(secret))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(supplied.slice(7))));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export async function researchBody(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||'')||Number(req.headers.get('Content-Length')||0)>32768)throw Error('invalid research body');
 const reader=req.body?.getReader();if(!reader)throw Error('missing body');const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>32768)throw Error('body limit');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length}
 const d=JSON.parse(new TextDecoder().decode(bytes));if(!d||typeof d!=='object'||Array.isArray(d))throw Error('invalid json');return d;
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
