// Independent daily material inbox. GitHub is a draft transport, never a publish capability.
import {initSources,validateSource} from './materials.mjs';
import {initGoods,validateKit} from './goods.mjs';
import {initLibrary,validateCollection} from './library.mjs';
import {BUNDLED_MATERIALS} from './material-bundled.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const BASE='https://raw.githubusercontent.com/yanshifengcodex-crypto/ai-shop-factory/main/docs/ops-agent/material-inbox/';
// Same public repository/path via GitHub's official Contents API, raw media type.
const FALLBACK='https://api.github.com/repos/yanshifengcodex-crypto/ai-shop-factory/contents/docs/ops-agent/material-inbox/';
async function fetchMaterial(day,fetcher,onTransport=()=>{}){
 const request=(url,accept)=>fetcher(url,{headers:{Accept:accept,'User-Agent':'SideDo-material-inbox'},redirect:'error',signal:AbortSignal.timeout(6000)});
 let first;
 onTransport('github-raw');
 try{first=await request(BASE+day+'.json','application/json')}catch{console.warn('material-inbox',day,'raw-transport-failed')}
 // Do not switch endpoints on missing/permission/rate-limit responses or invalid content.
 // Only network/5xx failure warrants one alternate, fixed-origin request.
 if(first&&first.status<500)return first;
 if(first)await first.body?.cancel().catch(()=>{});
 console.warn('material-inbox',day,'official-contents-fallback');
 onTransport('github-contents');
 return request(FALLBACK+day+'.json?ref=main','application/vnd.github.raw+json');
}
export const MATERIAL_INBOX_CRON='47 0-15 * * *';
const MAX=65536,DAY=86400000;
// Fixed public diagnostic codes only. Never store raw exceptions, response bodies or URLs.
const RETRY_STATES="('invalid-manifest','missing','source-unavailable','source-http-403','source-http-429','source-http-error','source-read-error','db-init-failed','db-write-failed','db-receipt-failed')";
const retryable=s=>['invalid-manifest','missing','source-unavailable','source-http-403','source-http-429','source-http-error','source-read-error','db-init-failed','db-write-failed','db-receipt-failed'].includes(s);
const dayFor=t=>new Date(t+8*3600000).toISOString().slice(0,10);
// Recovery is bounded to the same seven-day public receipt window. No arbitrary path/URL.
export const materialRecoveryDays=(now=Date.now())=>Array.from({length:7},(_,i)=>dayFor(now-i*DAY));
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
function safeURL(raw){
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!u.hostname.includes('.')||[...u.searchParams.keys()].some(k=>/token|secret|password|signature|auth|credential|key|referral|affiliate|invite|^ref$|^aff$/i.test(k)))throw Error('unsafe public source');
 return u.href;
}
export function validateMaterialInbox(d,day){
 if(!d||d.schema_version!==2||d.day!==day||d.state!=='review-required'||d.published!==false||!Array.isArray(d.sources)||d.sources.length>10||!Array.isArray(d.materials)||d.materials.length>3||!Array.isArray(d.collections)||d.collections.length>3)throw Error('invalid material package');
 if(/-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=/i.test(JSON.stringify(d)))throw Error('potential credential');
 const sources=d.sources.map(x=>{
  if(x.rights!=='link-only'||x.state!=='review-required'||typeof x.evidence!=='string'||x.evidence.trim().length<12)throw Error('source requires evidence; permission is operator-only');
  return validateSource({...x,url:safeURL(x.url),rights:'link-only'});
 });
 const urls=new Set(sources.map(x=>x.url));
 if(urls.size!==sources.length)throw Error('duplicate source');
 const materials=d.materials.map(x=>{
  if(!uuid.test(x.id)||x.state!=='review-required'||x.published!==false||!Array.isArray(x.sources)||!x.sources.length||x.sources.length>10||x.kind!=='original-kit')throw Error('invalid kit');
  const references=x.sources.map(safeURL);
  if(new Set(references).size!==references.length||references.some(u=>!urls.has(u)))throw Error('unregistered material evidence');
  return {id:x.id,kit:validateKit(x.kit),sources:references};
 });
 const collections=d.collections.map(x=>{
  // Metadata is accepted only for a file the caller says it has downloaded and inspected.
  // This does not store any bytes; private upload and file-level review are independent.
  if(x.published!==false||!urls.has(safeURL(x.source)))throw Error('unregistered collection evidence');
  safeURL(x.license_url);
  return validateCollection(x);
 });
 if(new Set(materials.map(x=>x.id)).size!==materials.length||new Set(materials.map(x=>x.kit.title)).size!==materials.length||new Set(collections.map(x=>x.sha256)).size!==collections.length)throw Error('duplicate material');
 return {sources,materials,collections};
}
async function init(db){await db.batch([
 db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_material_runs(day TEXT PRIMARY KEY,digest TEXT NOT NULL,state TEXT NOT NULL,checked INTEGER NOT NULL,sources INTEGER NOT NULL,materials INTEGER NOT NULL,awaiting_files INTEGER NOT NULL,skipped INTEGER NOT NULL)"),
 db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_material_evidence(gid TEXT PRIMARY KEY,day TEXT NOT NULL,source_urls TEXT NOT NULL)"),
 db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_material_attempts(day TEXT NOT NULL,trigger TEXT NOT NULL,id TEXT NOT NULL,scheduled INTEGER NOT NULL,started INTEGER NOT NULL,finished INTEGER,state TEXT NOT NULL,transport TEXT NOT NULL,PRIMARY KEY(day,trigger))")
])}
export const validMaterialBatch=b=>typeof b==='string'&&/^material-[1-3]$/.test(b);
export async function initMaterialBatches(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_material_batches(day TEXT NOT NULL,batch_id TEXT NOT NULL,digest TEXT NOT NULL,state TEXT NOT NULL,checked INTEGER NOT NULL,sources INTEGER NOT NULL,materials INTEGER NOT NULL,awaiting_files INTEGER NOT NULL,skipped INTEGER NOT NULL,PRIMARY KEY(day,batch_id))").run();
}
// Supplemental original kits only; file collections keep the existing specialist path.
export async function importMaterialBatch(db,day,raw,now=Date.now()){
 const d=JSON.parse(raw),batch=d.batch_id;
 if(!validMaterialBatch(batch)||!materialRecoveryDays(now).slice(0,2).includes(day)||new TextEncoder().encode(raw).length>MAX)return {day,batch_id:batch,state:'invalid-manifest'};
 let pack;try{pack=validateMaterialInbox(d,day);if(!pack.materials.length||pack.collections.length||!pack.sources.length)throw Error('batch scope')}catch{return {day,batch_id:batch,state:'invalid-manifest'}}
 await init(db);await initMaterialBatches(db);await initSources(db);await initGoods(db);
 const sha=await digest(raw),t=Math.floor(now/1000);
 const get=()=>q(db,"SELECT * FROM sf_skill_material_batches WHERE day=? AND batch_id=?",day,batch).first();
 const prior=await get();if(prior)return prior.digest===sha?{...prior,duplicate:true}:{day,batch_id:batch,state:'changed-after-import'};
 const urls=pack.sources.map(x=>x.url),ph=urls.map(()=>'?').join(',');
 const guard=["NOT EXISTS(SELECT 1 FROM sf_skill_material_batches WHERE day=? AND batch_id=?)","(SELECT COUNT(*) FROM sf_goods)+?<=200","(SELECT COUNT(*) FROM sf_material_sources)+?-(SELECT COUNT(*) FROM sf_material_sources WHERE url IN ("+ph+"))<=300"],args=[day,batch,pack.materials.length,urls.length,...urls];
 for(const x of pack.materials){guard.push("NOT EXISTS(SELECT 1 FROM sf_goods WHERE id=? OR title=?)");args.push(x.id,x.kit.title);guard.push("NOT EXISTS(SELECT 1 FROM sf_skill_material_evidence WHERE gid=?)");args.push(x.id)}
 const tasks=[q(db,"INSERT INTO sf_skill_material_batches SELECT ?,?,?,'stored-draft',?,?,?,0,0 WHERE "+guard.join(" AND "),day,batch,sha,t,pack.sources.length,pack.materials.length,...args)];
 const gate="EXISTS(SELECT 1 FROM sf_skill_material_batches WHERE day=? AND batch_id=? AND digest=? AND checked=?)",ga=[day,batch,sha,t];
 for(const x of pack.sources)tasks.push(q(db,"INSERT INTO sf_material_sources SELECT ?,?,?,?,?,?,?,? WHERE "+gate+" ON CONFLICT(url) DO NOTHING",crypto.randomUUID(),x.title,x.url,x.kind,'link-only',x.evidence,t,t,...ga));
 const writes=[];
 for(const x of pack.materials){
  const payload=JSON.stringify(x.kit);
  writes.push(tasks.length);
  tasks.push(q(db,"INSERT INTO sf_goods SELECT ?,?,?,?,'manual','draft',1,?,?,?,NULL WHERE "+gate+" AND NOT EXISTS(SELECT 1 FROM sf_goods WHERE id=? OR title=?)",x.id,'manual:'+x.id,x.kit.title,x.kit.summary,payload,'SideDo Skill 资料挖掘 · 原创待审',t,...ga,x.id,x.kit.title));
  writes.push(tasks.length);
  tasks.push(q(db,"INSERT INTO sf_skill_material_evidence SELECT ?,?,? WHERE "+gate+" AND EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND payload=? AND state='draft') ON CONFLICT(gid) DO NOTHING",x.id,day,JSON.stringify(x.sources),...ga,x.id,payload));
 }
 const results=await db.batch(tasks),receipt=await get();
 if(!results[0].meta.changes)return receipt?.digest===sha?{...receipt,duplicate:true}:{day,batch_id:batch,state:receipt?'changed-after-import':'duplicate-or-capacity'};
 if(!receipt||writes.some(i=>results[i].meta.changes!==1))throw Error('batch-readback');
 for(const x of pack.materials)if(!await q(db,"SELECT g.id FROM sf_goods g JOIN sf_skill_material_evidence e ON e.gid=g.id WHERE g.id=? AND g.payload=? AND e.day=? AND e.source_urls=?",x.id,JSON.stringify(x.kit),day,JSON.stringify(x.sources)).first())throw Error('batch-readback');
 return receipt;
}
export async function importMaterialInbox(db,day,raw,now=Date.now(),stage=()=>{}){
 if(!materialRecoveryDays(now).includes(day)||typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX)throw Error('day or size');
 stage('db-init-failed');await init(db);
 const sha=await digest(raw),t=Math.floor(now/1000);
 const prior=await q(db,'SELECT * FROM sf_skill_material_runs WHERE day=?',day).first();
 if(prior?.digest&&prior.digest!==sha&&!retryable(prior.state))return {day,state:'changed-after-import'};
 if(prior?.digest===sha&&['stored-draft','no-qualified-content'].includes(prior.state))return {...prior,duplicate:true};
 const save=(state,counts)=>q(db,"INSERT INTO sf_skill_material_runs VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET digest=excluded.digest,state=excluded.state,checked=excluded.checked,sources=excluded.sources,materials=excluded.materials,awaiting_files=excluded.awaiting_files,skipped=excluded.skipped WHERE sf_skill_material_runs.digest=excluded.digest OR sf_skill_material_runs.state IN "+RETRY_STATES,day,sha,state,t,counts.sources,counts.materials,counts.awaiting_files,counts.skipped);
 let pack;
 try{pack=validateMaterialInbox(JSON.parse(raw),day)}catch{await save('invalid-manifest',{sources:0,materials:0,awaiting_files:0,skipped:0}).run();return {day,state:'invalid-manifest'}}
 stage('db-init-failed');
 if(pack.sources.length)await initSources(db);
 if(pack.materials.length)await initGoods(db);
 if(pack.collections.length)await initLibrary(db);
 stage('db-write-failed');
 const writes=[],checks=[];
 for(const x of pack.sources){
  writes.push(q(db,"INSERT INTO sf_material_sources SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_material_sources)<300 ON CONFLICT(url) DO NOTHING",crypto.randomUUID(),x.title,x.url,x.kind,'link-only',x.evidence,t,t));
  // Existing source is enough: never replace operator-recorded rights, title or evidence.
  checks.push({kind:'sources',stmt:q(db,'SELECT id FROM sf_material_sources WHERE url=?',x.url)});
 }
 for(const x of pack.materials){
  const payload=JSON.stringify(x.kit),evidence=JSON.stringify(x.sources);
  const allSources="(SELECT COUNT(*) FROM sf_material_sources WHERE url IN ("+x.sources.map(()=>'?').join(',')+"))=?";
  writes.push(q(db,"INSERT INTO sf_goods SELECT ?,?,?,?,'manual','draft',1,?,?,?,NULL WHERE (SELECT COUNT(*) FROM sf_goods)<200 AND NOT EXISTS(SELECT 1 FROM sf_goods WHERE title=?) AND "+allSources+" ON CONFLICT(id) DO NOTHING",x.id,'manual:'+x.id,x.kit.title,x.kit.summary,payload,'SideDo Skill 资料挖掘 · 原创待审',t,x.kit.title,...x.sources,x.sources.length));
  writes.push(q(db,"INSERT INTO sf_skill_material_evidence SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND payload=? AND state='draft' AND basis='SideDo Skill 资料挖掘 · 原创待审') AND "+allSources+" ON CONFLICT(gid) DO NOTHING",x.id,day,evidence,x.id,payload,...x.sources,x.sources.length));
  checks.push({kind:'materials',stmt:q(db,'SELECT g.id FROM sf_goods g JOIN sf_skill_material_evidence e ON e.gid=g.id WHERE g.id=? AND g.payload=? AND e.source_urls=?',x.id,payload,evidence)});
 }
 for(const x of pack.collections){
  writes.push(q(db,"INSERT INTO sf_library SELECT ?,?,?,?,?,?,?,?,?,'awaiting-file','',?,NULL WHERE (SELECT COUNT(*) FROM sf_library)<500 ON CONFLICT(sha256) DO NOTHING",x.sha256,x.title,x.authors,x.source,x.license,x.license_url,x.category,x.bytes,x.pages,t));
  // Count accepted metadata, not actual file storage. Never claim bytes were uploaded.
  checks.push({kind:'awaiting_files',stmt:q(db,'SELECT sha256 FROM sf_library WHERE sha256=? AND bytes=? AND pages=? AND source=? AND license=? AND license_url=?',x.sha256,x.bytes,x.pages,x.source,x.license,x.license_url)});
 }
 const results=writes.length?await db.batch([...writes,...checks.map(x=>x.stmt)]):[];
 const counts={sources:0,materials:0,awaiting_files:0,skipped:0};
 checks.forEach((x,i)=>{if(results[writes.length+i].results.length)counts[x.kind]++;else counts.skipped++});
 const state=counts.skipped?'partial':checks.length?'stored-draft':'no-qualified-content';
 stage('db-receipt-failed');await save(state,counts).run();
 return {day,state,...counts};
}
async function readBounded(res){
 if(res.status===404)return null;if(!res.ok)throw Error('source unavailable');
 if(Number(res.headers.get('Content-Length')||0)>MAX||!res.body)throw Error('size');
 const reader=res.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX)throw Error('size');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const data=new Uint8Array(size);let pos=0;for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.length}
 return new TextDecoder('utf-8',{fatal:true}).decode(data);
}
export async function pullMaterialInbox(db,env,now=Date.now(),fetcher=fetch,requestedDay=null,trigger='internal'){
 if(!['internal','manual','cron-independent','cron-shared'].includes(trigger))throw Error('invalid trigger');
 if(env.SHOP_SKILL_MATERIAL_INBOX!=='1')return {state:'disabled'};
 if(requestedDay!==null&&!materialRecoveryDays(now).includes(requestedDay))throw Error('invalid recovery day');
 await init(db);const runs=[];
 const days=requestedDay===null?materialRecoveryDays(now).slice(0,2):[requestedDay];
 // Keep a bounded latest attempt per day/trigger; a retry never erases the accepted receipt.
 await q(db,'DELETE FROM sf_skill_material_attempts WHERE day<?',materialRecoveryDays(now).at(-1)).run();
 for(const day of days){
  const id=crypto.randomUUID(),started=Math.floor(Date.now()/1000);
  let transport='none';
  await q(db,"INSERT INTO sf_skill_material_attempts VALUES(?,?,?,?,?,NULL,'started','none') ON CONFLICT(day,trigger) DO UPDATE SET id=excluded.id,scheduled=excluded.scheduled,started=excluded.started,finished=NULL,state='started',transport='none'",day,trigger,id,Math.floor(now/1000),started).run();
  const finish=async state=>{try{await q(db,'UPDATE sf_skill_material_attempts SET finished=?,state=?,transport=? WHERE day=? AND trigger=? AND id=?',Math.floor(Date.now()/1000),state,transport,day,trigger,id).run()}catch{console.warn('material-inbox',day,'attempt-receipt-failed')}};
  const prior=await q(db,'SELECT * FROM sf_skill_material_runs WHERE day=?',day).first();
  if(prior&&['stored-draft','no-qualified-content'].includes(prior.state)){runs.push({...prior,duplicate:true});await finish('duplicate');continue}
  let state='source-unavailable',res;
  try{
   // Exact checkout bytes are preferred for already deployed pending packages.
   // No request input or alternate user-supplied URL; days without a bundle use normal GitHub transport.
   if(env.SHOP_MATERIAL_BUNDLED_RECOVERY==='1'&&Object.hasOwn(BUNDLED_MATERIALS,day)){
    transport='deployment-bundle';
    res=new Response(BUNDLED_MATERIALS[day],{headers:{'Content-Type':'application/json'}});
   }else res=await fetchMaterial(day,fetcher,x=>{transport=x});
   if(res.status===404){state='missing';await res.body?.cancel().catch(()=>{})}
   else if(!res.ok){state=res.status===403?'source-http-403':res.status===429?'source-http-429':'source-http-error';await res.body?.cancel().catch(()=>{})}
   else{
    state='source-read-error';
    const raw=await readBounded(res);
    state='db-init-failed';
    const result=await importMaterialInbox(db,day,raw,now,s=>{state=s});runs.push(result);await finish(result.state);continue;
   }
  }catch{console.warn('material-inbox',day,state)}
  // A failed attempt must not erase a previously accepted digest or partial counts.
  // If D1 itself is exhausted the fixed code is still available in Worker logs.
  try{await q(db,"INSERT INTO sf_skill_material_runs VALUES(?,'',?,?,0,0,0,0) ON CONFLICT(day) DO UPDATE SET state=excluded.state,checked=excluded.checked WHERE sf_skill_material_runs.digest='' AND sf_skill_material_runs.state IN "+RETRY_STATES,day,state,Math.floor(now/1000)).run()}
  catch{console.warn('material-inbox',day,'db-receipt-failed')}
  runs.push({day,state});await finish(state);
 }
 return {runs};
}
export async function materialInboxStatus(db,env,json){
 await init(db);
 const runs=(await db.prepare('SELECT day,digest,state,checked,sources,materials,awaiting_files,skipped FROM sf_skill_material_runs ORDER BY day DESC LIMIT 7').all()).results;
 const attempts=(await db.prepare('SELECT day,trigger,scheduled,started,finished,state,transport FROM sf_skill_material_attempts ORDER BY started DESC,day DESC LIMIT 28').all()).results;
 return json({enabled:env.SHOP_SKILL_MATERIAL_INBOX==='1',schema_version:2,diagnostics_revision:2,attempt_revision:1,bundled_recovery:env.SHOP_MATERIAL_BUNDLED_RECOVERY==='1',bundled_days:env.SHOP_MATERIAL_BUNDLED_RECOVERY==='1'?Object.keys(BUNDLED_MATERIALS).filter(day=>materialRecoveryDays().includes(day)):[],attempts,independent_schedule_utc:MATERIAL_INBOX_CRON,recovery_days:materialRecoveryDays(),runs,note:'sources=来源登记；materials=草稿读回；awaiting_files=已登记文件元数据（不代表实际存储）；正式上新需独立审核。source-unavailable=请求失败；source-http-*=HTTP失败；source-read-error=响应读取失败；db-*=入库阶段失败。'});
}
export async function materialEvidence(db,gid){
 await init(db);
 const row=await q(db,'SELECT day,source_urls FROM sf_skill_material_evidence WHERE gid=?',gid).first();
 return row?{day:row.day,sources:JSON.parse(row.source_urls)}:null;
}
