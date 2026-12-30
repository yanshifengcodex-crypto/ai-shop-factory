// Fixed-source catalog orchestration. Request carries only slot/time, never URLs or SQL.
// Process at most one upstream target per invocation; replay advances unfinished targets.
import {COLLECTION_INTERVAL,collectionStatus,requestCollection} from './chatgpt-collection.mjs';
import {handbookStatus,handbookDue,syncHandbookArchive} from './handbook.mjs';
import {SOURCES,learnStatus,learnDue,syncLearn} from './learn-sources.mjs';
const q=(db,s,...args)=>db.prepare(s).bind(...args);
export const CATALOG_REVISION=2;
export const CATALOG_TARGETS=['radar','handbook',...SOURCES.map(s=>'learn:'+s.id)];
const allFlags={radar:true,handbook:true,learn:true};
const enabled=(k,flags)=>k.startsWith('learn:')?flags.learn===true:flags[k]===true;
async function init(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_chatgpt_catalog_control(target TEXT PRIMARY KEY,slot INTEGER NOT NULL,attempt INTEGER NOT NULL,state TEXT NOT NULL,activated INTEGER NOT NULL DEFAULT 0,detail TEXT NOT NULL DEFAULT '{}')").run()}
export function validateCatalogRequest(d,now){return !!d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).sort().join(',')==='requested_at,schema_version,slot,target'&&d.schema_version===2&&d.target==='catalogs'&&Number.isSafeInteger(d.requested_at)&&Number.isSafeInteger(d.slot)&&d.slot===Math.floor(d.requested_at/COLLECTION_INTERVAL)&&d.requested_at<=now+300&&d.requested_at>=now-43200}
export async function catalogStatus(db,flags=allFlags){
 await init(db);const rows=(await db.prepare('SELECT target,slot,attempt,state,activated,detail FROM sf_chatgpt_catalog_control').all()).results;
 const radar=await collectionStatus(db);
 const targets=CATALOG_TARGETS.map(target=>{if(target==='radar')return {target,enabled:enabled(target,flags),...radar};
 const r=rows.find(x=>x.target===target);let detail={};try{detail=JSON.parse(r?.detail||'{}')}catch{}return {target,enabled:enabled(target,flags),slot:r?.slot??null,attempt:r?.attempt??0,state:r?.state??'not-requested',activated:r?.activated===1,detail}});
 return {revision:CATALOG_REVISION,collection_mode:'chatgpt-only',legacy_autonomous_enabled:false,interval_seconds:COLLECTION_INTERVAL,targets,activated:{radar:radar.activated,handbook:targets.find(x=>x.target==='handbook').activated,learn:targets.filter(x=>x.target.startsWith('learn:')).every(x=>x.activated)}};
}
async function actual(db,target,now,fetcher){
 if(target==='handbook'){if(!handbookDue(await handbookStatus(db),now))return {state:'busy'};return await syncHandbookArchive(db,fetcher,now)}
 const id=target.slice(6),before=await learnStatus(db),source=before.sources.find(s=>s.id===id);
 if(!source||!learnDue({sources:[source]},now))return {state:'busy'};
 const r=await syncLearn(db,fetcher,now,id);
 if(!r)return {state:'busy'};
 if(r.error)return {state:'failed',error:r.error};
 const after=(await learnStatus(db)).sources.find(s=>s.id===id);
 if(!after||after.synced!==now||after.error)return {state:'failed',error:'receipt-mismatch'};
 return {state:'synced',source:id,count:after.count,templates:after.templates,pending:after.pending,changed_requires_review:after.pending>0};
}
function boundedDetail(r){const d={};for(const k of ['indexed','imported','available','count','templates','pending'])if(Number.isSafeInteger(r[k])&&r[k]>=0)d[k]=r[k];if(typeof r.changed_requires_review==='boolean')d.changed_requires_review=r.changed_requires_review;if(typeof r.error==='string'&&/^[a-z0-9-]{1,80}$/.test(r.error))d.error=r.error;return d}
export async function requestCatalogs(db,d,now=Math.floor(Date.now()/1000),fetcher=fetch,flags=allFlags,run=actual){
 if(!validateCatalogRequest(d,now))return {state:'invalid-request'};
 const st=await catalogStatus(db,flags);
 const relevant=st.targets.filter(t=>t.enabled);
 if(!relevant.length)return {state:'disabled',slot:d.slot};
 // Don't consume a slot on a transient lock. Skip it and let another target proceed.
 for(const t of relevant){
  if(t.slot!==null&&t.slot>d.slot)continue;
  if(t.target==='radar'){
   if(t.slot===d.slot&&(!['busy','running'].includes(t.state)||t.attempt>now-900))continue;
   const r=await requestCollection(db,{...d,schema_version:1,target:'radar'},now,fetcher);
   if(r.state==='busy'||r.state==='duplicate')continue;
   return {state:'progress',slot:d.slot,target:t.target,result:r,targets:(await catalogStatus(db,flags)).targets};
  }
  if(t.slot===d.slot&&(!['busy','running'].includes(t.state)||t.attempt>now-900))continue;
  const lock=await q(db,"INSERT INTO sf_chatgpt_catalog_control(target,slot,attempt,state,activated,detail) VALUES(?,?,?,'running',0,'{}') ON CONFLICT(target) DO UPDATE SET slot=excluded.slot,attempt=excluded.attempt,state='running',detail='{}' WHERE slot<excluded.slot OR (slot=excluded.slot AND state IN ('busy','running') AND attempt<=?)",t.target,d.slot,now,now-900).run();
  if(!lock.meta.changes)continue;
  let r;try{r=await run(db,t.target,now,fetcher)}catch{r={state:'failed',error:'collection-execution-failed'}}
  const state=['synced','busy'].includes(r?.state)?r.state:'failed',detail=boundedDetail(r||{});
  await q(db,"UPDATE sf_chatgpt_catalog_control SET state=?,detail=?,activated=CASE WHEN ?='synced' THEN 1 ELSE activated END WHERE target=? AND slot=? AND attempt=?",state,JSON.stringify(detail),state,t.target,d.slot,now).run();
  if(state==='busy')continue;
  return {state:'progress',slot:d.slot,target:t.target,result:{state,...detail},targets:(await catalogStatus(db,flags)).targets};
 }
 const targets=(await catalogStatus(db,flags)).targets,active=targets.filter(t=>t.enabled);
 const state=active.every(t=>t.slot===d.slot&&t.state==='synced')?'synced':active.every(t=>t.slot===d.slot&&['synced','failed'].includes(t.state))?'failed':'waiting';
 return {state,slot:d.slot,targets};
}
