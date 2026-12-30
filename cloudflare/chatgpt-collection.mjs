// ChatGPT may write only a bounded refresh request to the fixed operator-owned main path.
// Source fetching and all mapping/DB mutation remain in the existing Radar implementation.
import {radarStatus,syncRadar} from './freebie-radar.mjs';
export const COLLECTION_INTERVAL=36000;
export const COLLECTION_REQUEST_URL='https://raw.githubusercontent.com/yanshifengcodex-crypto/ai-shop-factory/main/docs/ops-agent/collection-control/latest.json';
const q=(db,s,...args)=>db.prepare(s).bind(...args);
async function init(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_chatgpt_collection(id INTEGER PRIMARY KEY CHECK(id=1),slot INTEGER NOT NULL,attempt INTEGER NOT NULL,state TEXT NOT NULL,activated INTEGER NOT NULL DEFAULT 0)").run();
}
export async function collectionStatus(db){
 await init(db);
 const r=await db.prepare('SELECT slot,attempt,state,activated FROM sf_chatgpt_collection WHERE id=1').first();
 return {slot:r?.slot??null,attempt:r?.attempt??0,state:r?.state??'not-requested',activated:r?.activated===1,interval_seconds:COLLECTION_INTERVAL};
}
export function validateCollectionRequest(d,now){
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).sort().join(',')!=='requested_at,schema_version,slot,target'||d.schema_version!==1||d.target!=='radar'||!Number.isSafeInteger(d.requested_at)||!Number.isSafeInteger(d.slot)||d.slot!==Math.floor(d.requested_at/COLLECTION_INTERVAL)||d.requested_at>now+300||d.requested_at<now-43200)return false;
 return true;
}
export async function requestCollection(db,d,now=Math.floor(Date.now()/1000),fetcher=fetch){
 if(!validateCollectionRequest(d,now))return {state:'invalid-request'};
 await init(db);
 const prior=await collectionStatus(db);
 if(prior.slot!==null&&(d.slot<prior.slot||d.slot===prior.slot&&(!['busy','running'].includes(prior.state)||prior.attempt>now-900)))return {state:'duplicate',slot:d.slot,activated:prior.activated};
 // Do not compete with a currently running legacy refresh during the transition.
 const radar=await radarStatus(db);
 if(radar.attempt>now-900)return {state:'busy',slot:d.slot};
 const lock=await q(db,"INSERT INTO sf_chatgpt_collection VALUES(1,?,?,'running',0) ON CONFLICT(id) DO UPDATE SET slot=excluded.slot,attempt=excluded.attempt,state='running' WHERE slot<excluded.slot OR (slot=excluded.slot AND state IN ('busy','running') AND attempt<=?)",d.slot,now,now-900).run();
 if(!lock.meta.changes)return {state:'duplicate',slot:d.slot};
 let result;
 try{result=await syncRadar(db,fetcher,now)}catch{result={state:'failed',reason:'collection-execution-failed'}}
 // A busy race must not activate cutover or claim data imported.
 const state=result.state==='synced'?'synced':result.state==='busy'?'busy':'failed';
 await q(db,"UPDATE sf_chatgpt_collection SET state=?,activated=CASE WHEN ?='synced' THEN 1 ELSE activated END WHERE id=1 AND slot=? AND attempt=?",state,state,d.slot,now).run();
 return {...result,state,slot:d.slot,activated:(await collectionStatus(db)).activated};
}
export async function pullCollectionRequest(db,now=Math.floor(Date.now()/1000),fetcher=fetch,dispatch=requestCollection){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8000);
 try{
  const r=await fetcher(COLLECTION_REQUEST_URL,{redirect:'error',signal:ctl.signal,headers:{Accept:'application/json','Cache-Control':'no-cache'}});
  if(!r.ok)return {state:'request-http-'+r.status};
  const raw=await r.text();if(raw.length>2048)return {state:'request-too-large'};
  let d;try{d=JSON.parse(raw)}catch{return {state:'invalid-request'}}
  return await dispatch(db,d,now,fetcher);
 }catch{return {state:'request-unavailable'}}finally{clearTimeout(timer)}
}
