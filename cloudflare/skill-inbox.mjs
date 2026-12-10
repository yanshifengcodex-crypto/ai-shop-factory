// Fixed-repository inbox: GitHub writers can submit drafts, never publish.
// No credentials in content, no arbitrary URLs or external code execution.
import {initEditorial,validateEditorial,validateEditorialDetail,validateEditorialQuality} from './editorial.mjs';
import {initGoods,validateKit} from './goods.mjs';
import {initBenefitDrafts,normalizeBenefitDraft} from './benefits.mjs';
// Hourly during the Beijing 08:37–23:37 window; completed receipts skip network reads.
export const SKILL_INBOX_CRON='37 0-15 * * *';
const BASE='https://raw.githubusercontent.com/yanshifengcodex-crypto/ai-shop-factory/main/docs/ops-agent/inbox/';
const FALLBACK='https://api.github.com/repos/yanshifengcodex-crypto/ai-shop-factory/contents/docs/ops-agent/inbox/';
async function fetchEditorial(day,fetcher){
 const request=(url,accept)=>fetcher(url,{headers:{Accept:accept,'User-Agent':'SideDo-skill-inbox'},redirect:'error',signal:AbortSignal.timeout(6000)});
 let first;try{first=await request(BASE+day+'.json','application/json')}catch{}
 // Only a transport/5xx outage permits one official alternate; never bypass 403/429.
 if(first&&first.status<500)return first;
 if(first)await first.body?.cancel().catch(()=>{});
 return request(FALLBACK+day+'.json?ref=main','application/vnd.github.raw+json');
}
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const MAX=65536,DAY=86400000;
const dateString=t=>new Date(t+8*3600000).toISOString().slice(0,10);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('')}
async function editorialId(x){const h=await hash(x.source+'\n'+x.title);return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32)}
function noSecrets(v){return !/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=)/i.test(JSON.stringify(v))}
function safeLink(v){const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/\/(?:invite|referral|refer|affiliate|ref|r)(?:\/|$)/i.test(u.pathname)||[...u.searchParams.keys()].some(k=>/token|secret|password|signature|api.?key|credential|auth|referral|affiliate|invite|promo|^ref$|^aff$|^via$|^coupon$/i.test(k)))throw Error('unsafe-link');return u.href}
export function enforceEditorialQualityVersion(pack,day,enabled){
 if(enabled&&day>='2026-12-11'&&Array.isArray(pack?.editorial)&&pack.editorial.length&&pack.content_quality_version!==2)throw Error('content-quality-version-required');
}
export function validateInbox(d,day,now=Date.now()){
 if(!d||d.schema_version!==1||d.day!==day||d.state!=='review-required'||d.published!==false||!noSecrets(d)||!Array.isArray(d.editorial)||d.editorial.length>15||!Array.isArray(d.benefits)||d.benefits.length>5||!(d.material===null||typeof d.material==='object'&&d.material!==null))throw Error('invalid-manifest');
 const editorial=d.editorial.map(x=>{
  if(x.state!=='review-required'||x.published!==false||x.verified_revenue!==null)throw Error('invalid-editorial-state');
  safeLink(x.source);
  if(x.detail!==undefined)validateEditorialDetail(x.detail);
  if(d.content_quality_version===2)validateEditorialQuality(x);
  return validateEditorial({...x,day,source_label:'多鱼 Skill · 待核验'});
 });
 const benefits=d.benefits.map(x=>{
  safeLink(x.source);safeLink(x.claim);
  if(!Array.isArray(x.evidence)||!x.evidence.length)throw Error('missing-benefit-evidence');
  x.evidence.forEach(safeLink);
  return {id:x.id,payload:normalizeBenefitDraft(x,Math.floor(now/1000))};
 });
 const material=d.material===null?null:(()=>{
  if(!uuid.test(d.material.id)||d.material.state!=='review-required'||d.material.published!==false)throw Error('invalid-material');
  return {id:d.material.id,kit:validateKit(d.material.kit)};
 })();
 if(new Set(editorial.map(x=>x.source+'\n'+x.title)).size!==editorial.length||new Set(benefits.map(x=>x.id)).size!==benefits.length)throw Error('duplicate-items');
 return {editorial,benefits,material};
}
async function init(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_inbox_runs(day TEXT PRIMARY KEY,digest TEXT NOT NULL,state TEXT NOT NULL,checked INTEGER NOT NULL,editorial INTEGER NOT NULL,benefits INTEGER NOT NULL,materials INTEGER NOT NULL,skipped INTEGER NOT NULL)").run()}
async function bounded(res){
 if(res.status===404)return null;
 if(!res.ok)throw Error('source-unavailable');
 if(Number(res.headers.get('Content-Length')||0)>MAX)throw Error('size-limit');
 const reader=res.body?.getReader();if(!reader)throw Error('empty-source');
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX)throw Error('size-limit');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
// Supplemental editorial batches are bounded, immutable and separate from daily receipts.
export const validEditorialBatch=b=>typeof b==='string'&&/^(?:extra|benefit)-[1-3]$/.test(b);
export async function initEditorialBatches(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_editorial_batches(day TEXT NOT NULL,batch_id TEXT NOT NULL,digest TEXT NOT NULL,state TEXT NOT NULL,checked INTEGER NOT NULL,editorial INTEGER NOT NULL,benefits INTEGER NOT NULL,materials INTEGER NOT NULL,skipped INTEGER NOT NULL,PRIMARY KEY(day,batch_id))").run()}
export async function importEditorialBatch(db,day,raw,now=Date.now()){
 const d=JSON.parse(raw),batch=d.batch_id;
 if(!validEditorialBatch(batch)||day!==dateString(now)&&day!==dateString(now-DAY)||new TextEncoder().encode(raw).length>MAX)return {day,batch_id:batch,state:'invalid-manifest'};
 let pack;try{pack=validateInbox(d,day,now);if(pack.material||(batch.startsWith('extra-')?(!pack.editorial.length||pack.editorial.length>5||pack.benefits.length):(!pack.benefits.length||pack.benefits.length>5||pack.editorial.length)))throw Error('batch scope')}catch{return {day,batch_id:batch,state:'invalid-manifest'}}
 await initEditorialBatches(db);await initEditorial(db);await initBenefitDrafts(db);
 const digest=await hash(raw),t=Math.floor(now/1000);
 const prior=await q(db,'SELECT * FROM sf_skill_editorial_batches WHERE day=? AND batch_id=?',day,batch).first();
 if(prior)return prior.digest===digest?{...prior,duplicate:true}:{day,batch_id:batch,state:'changed-after-import'};
 const guard=["NOT EXISTS(SELECT 1 FROM sf_skill_editorial_batches WHERE day=? AND batch_id=?)","(SELECT COUNT(*) FROM sf_editorial)+?<=200"],args=[day,batch,pack.editorial.length];
 for(const x of pack.editorial){guard.push("NOT EXISTS(SELECT 1 FROM sf_editorial WHERE source=? AND title=?)");args.push(x.source,x.title)}
 if(pack.benefits.length){
  guard.push("(SELECT COUNT(*) FROM sf_benefit_drafts)+?<=300");args.push(pack.benefits.length);
  for(const x of pack.benefits){guard.push("NOT EXISTS(SELECT 1 FROM sf_benefit_drafts WHERE id=?)");args.push(x.id)}
 }
 const tasks=[q(db,"INSERT INTO sf_skill_editorial_batches SELECT ?,?,?,'stored-draft',?,?,?,0,0 WHERE "+guard.join(" AND "),day,batch,digest,t,pack.editorial.length,pack.benefits.length,...args)];
 for(const x of pack.editorial){const id=await editorialId(x);tasks.push(q(db,"INSERT INTO sf_editorial SELECT ?,?,?,?,?,?,?,?,?, 'draft',?,NULL WHERE EXISTS(SELECT 1 FROM sf_skill_editorial_batches WHERE day=? AND batch_id=? AND digest=? AND checked=?) AND NOT EXISTS(SELECT 1 FROM sf_editorial WHERE source=? AND title=?)",id,x.category,x.title,x.summary,x.action,x.risk,x.source,x.source_label,x.day,t,day,batch,digest,t,x.source,x.title))}
 for(const x of pack.benefits)tasks.push(q(db,"INSERT INTO sf_benefit_drafts SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_skill_editorial_batches WHERE day=? AND batch_id=? AND digest=? AND checked=?) AND NOT EXISTS(SELECT 1 FROM sf_benefit_drafts WHERE id=?)",x.id,x.payload,t,day,batch,digest,t,x.id));
 const results=await db.batch(tasks);
 if(!results[0].meta.changes){const current=await q(db,'SELECT * FROM sf_skill_editorial_batches WHERE day=? AND batch_id=?',day,batch).first();return current?.digest===digest?{...current,duplicate:true}:{day,batch_id:batch,state:current?'changed-after-import':'duplicate-or-capacity'}}
 const receipt=await q(db,'SELECT * FROM sf_skill_editorial_batches WHERE day=? AND batch_id=? AND digest=?',day,batch,digest).first();
 if(!receipt||results.slice(1).some(x=>x.meta.changes!==1))throw Error('batch-readback');
 return receipt;
}
export async function importInbox(db,day,raw,now=Date.now()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day!==dateString(now)&&day!==dateString(now-DAY)||typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX)throw Error('invalid-day-or-size');
 const digest=await hash(raw),t=Math.floor(now/1000);
 await init(db);
 const existing=await q(db,'SELECT * FROM sf_skill_inbox_runs WHERE day=?',day).first();
 if(existing&&existing.digest!==digest&&existing.state!=='invalid-manifest'&&existing.digest!=='')return {day,state:'changed-after-import',editorial:existing.editorial,benefits:existing.benefits,materials:existing.materials,skipped:existing.skipped};
 if(existing?.digest===digest&&['stored-draft','no-qualified-content'].includes(existing.state))return {...existing,duplicate:true};
 let pack;
 try{pack=validateInbox(JSON.parse(raw),day,now)}catch{
  await q(db,"INSERT INTO sf_skill_inbox_runs VALUES(?,?,'invalid-manifest',?,0,0,0,0) ON CONFLICT(day) DO UPDATE SET digest=excluded.digest,state=excluded.state,checked=excluded.checked WHERE sf_skill_inbox_runs.state IN ('invalid-manifest','missing','source-unavailable')",day,digest,t).run();
  return {day,state:'invalid-manifest'};
 }
 await initEditorial(db);await initBenefitDrafts(db);await initGoods(db);
 const tasks=[],checks=[];
 for(const x of pack.editorial){
  const id=await editorialId(x);
  tasks.push(q(db,"INSERT INTO sf_editorial SELECT ?,?,?,?,?,?,?,?,?, 'draft',?,NULL WHERE (SELECT COUNT(*) FROM sf_editorial)<200 ON CONFLICT(source,title) DO NOTHING",id,x.category,x.title,x.summary,x.action,x.risk,x.source,x.source_label,x.day,t));
  checks.push({kind:'editorial',query:q(db,'SELECT id FROM sf_editorial WHERE source=? AND title=? AND category=? AND summary=? AND action=? AND risk=?',x.source,x.title,x.category,x.summary,x.action,x.risk)});
 }
 for(const x of pack.benefits){
  tasks.push(q(db,"INSERT INTO sf_benefit_drafts SELECT ?,?,? WHERE (SELECT COUNT(*) FROM sf_benefit_drafts)<300 ON CONFLICT(id) DO NOTHING",x.id,x.payload,t));
  checks.push({kind:'benefits',query:q(db,'SELECT id FROM sf_benefit_drafts WHERE id=? AND payload=?',x.id,x.payload)});
 }
 if(pack.material){
  const {id,kit}=pack.material,payload=JSON.stringify(kit);
  tasks.push(q(db,"INSERT INTO sf_goods SELECT ?,?,?,?,'manual','draft',1,?,?,?,NULL WHERE (SELECT COUNT(*) FROM sf_goods)<200 AND NOT EXISTS(SELECT 1 FROM sf_goods WHERE title=?) ON CONFLICT(id) DO NOTHING",id,'manual:'+id,kit.title,kit.summary,payload,'SideDo Skill 待审原创资料',t,kit.title));
  checks.push({kind:'materials',query:q(db,'SELECT id FROM sf_goods WHERE id=? AND payload=?',id,payload)});
 }
 // Inserts and subsequent readbacks share the same D1 batch transaction.
 const results=tasks.length?await db.batch([...tasks,...checks.map(x=>x.query)]):[];
 const counts={editorial:0,benefits:0,materials:0};let skipped=0;
 checks.forEach((x,i)=>{if(results[tasks.length+i].results.length)counts[x.kind]++;else skipped++});
 const state=skipped?'partial':checks.length?'stored-draft':'no-qualified-content';
 await q(db,"INSERT INTO sf_skill_inbox_runs VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET digest=excluded.digest,state=excluded.state,checked=excluded.checked,editorial=excluded.editorial,benefits=excluded.benefits,materials=excluded.materials,skipped=excluded.skipped WHERE sf_skill_inbox_runs.digest=excluded.digest OR sf_skill_inbox_runs.state IN ('invalid-manifest','missing','source-unavailable')",day,digest,state,t,counts.editorial,counts.benefits,counts.materials,skipped).run();
 return {day,state,...counts,skipped};
}
export async function pullSkillInbox(db,env,now=Date.now(),fetcher=fetch){
 if(env.SHOP_SKILL_INBOX!=='1')return {state:'disabled'};
 await init(db);
 const runs=[];
 for(const day of [dateString(now),dateString(now-DAY)]){
  const prior=await q(db,'SELECT * FROM sf_skill_inbox_runs WHERE day=?',day).first();
  if(prior&&['stored-draft','no-qualified-content'].includes(prior.state)){runs.push({...prior,duplicate:true});continue}
  try{
   const res=await fetchEditorial(day,fetcher);
   const raw=await bounded(res);
   if(raw!==null){try{enforceEditorialQualityVersion(JSON.parse(raw),day,env.SHOP_CONTENT_QUALITY_V2==='1')}catch{runs.push({day,state:'content-quality-required'});continue}runs.push(await importInbox(db,day,raw,now));continue}
   await q(db,"INSERT INTO sf_skill_inbox_runs VALUES(?,'','missing',?,0,0,0,0) ON CONFLICT(day) DO UPDATE SET state=excluded.state,checked=excluded.checked WHERE sf_skill_inbox_runs.state IN ('missing','source-unavailable')",day,Math.floor(now/1000)).run();
   runs.push({day,state:'missing'});
  }catch{
   await q(db,"INSERT INTO sf_skill_inbox_runs VALUES(?,'','source-unavailable',?,0,0,0,0) ON CONFLICT(day) DO UPDATE SET state=excluded.state,checked=excluded.checked WHERE sf_skill_inbox_runs.state IN ('missing','source-unavailable')",day,Math.floor(now/1000)).run();
   runs.push({day,state:'source-unavailable'});
  }
 }
 return {runs};
}
export async function skillInboxStatus(db,env,json){
 await init(db);
 const rows=(await db.prepare('SELECT day,digest,state,checked,editorial,benefits,materials,skipped FROM sf_skill_inbox_runs ORDER BY day DESC LIMIT 7').all()).results;
 return json({enabled:env.SHOP_SKILL_INBOX==='1',schedule_utc:SKILL_INBOX_CRON,runs:rows,note:'计数为通过结构验证且数据库读回匹配的内容，不是公开发布数量；需完成独立审核。'});
}
