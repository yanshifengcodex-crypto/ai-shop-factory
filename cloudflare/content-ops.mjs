// Operator-only exact-snapshot batch review. No research token or public write capability.
import {initEditorial,validateEditorial,validateEditorialDetail,validateEditorialQuality,validateEditorialAssessment,validateResourceAssessment,initEditorialDetail} from './editorial.mjs';
import {initGoods,validateKit} from './goods.mjs';
import {adminBenefits,validateBenefit,publicBenefits} from './benefits.mjs';
import {validateInbox,validEditorialBatch,initEditorialBatches} from './skill-inbox.mjs';
import {validateMaterialInbox,materialRecoveryDays,validMaterialBatch,initMaterialBatches} from './material-inbox.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const types=['editorial','material','benefit'];
const noop=(v,status=200)=>Response.json(v,{status});
const marker="EXISTS(SELECT 1 FROM sf_content_review_receipts WHERE id=?)";
const fields=['category','title','summary','action','risk','source','source_label','day'];
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,'0')).join('');
const validId=(kind,id)=>typeof id==='string'&&(kind==='benefit'?/^[a-z0-9][a-z0-9-]{0,79}$/:/^[a-f0-9-]{36}$/).test(id);
const materialGuard="NOT EXISTS(SELECT 1 FROM sf_goods_pdf WHERE gid=sf_goods.id AND version=sf_goods.version) AND NOT EXISTS(SELECT 1 FROM sf_goods_drive WHERE gid=sf_goods.id AND version=sf_goods.version)";
async function init(db){
 await initEditorial(db);await initEditorialDetail(db);await initGoods(db);
 await publicBenefits(db,noop);
 await adminBenefits(db,'/api/admin/benefits/drafts','GET',null,noop);
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_content_review_receipts(id TEXT PRIMARY KEY,kind TEXT NOT NULL,item_id TEXT NOT NULL,snapshot TEXT NOT NULL,note TEXT NOT NULL,checks TEXT NOT NULL,public_id TEXT NOT NULL,reviewed INTEGER NOT NULL,UNIQUE(kind,item_id,snapshot))").run();
}
async function rawRow(db,kind,id){
 if(kind==='editorial')return q(db,"SELECT id,category,title,summary,action,risk,source,source_label,day,state FROM sf_editorial WHERE id=? AND state='draft'",id).first();
 if(kind==='material')return q(db,"SELECT id,version,title,summary,payload,basis,state FROM sf_goods WHERE id=? AND state='draft' AND "+materialGuard,id).first();
 return q(db,"SELECT d.id,d.payload FROM sf_benefit_drafts d WHERE d.id=? AND NOT EXISTS(SELECT 1 FROM sf_benefit_draft_reviews r WHERE r.id=d.id)",id).first();
}
const snapshot=(kind,r)=>hash([kind,r.id,...(kind==='editorial'?fields.map(k=>r[k]):kind==='material'?[r.version,r.title,r.summary,r.payload,r.basis]:[r.payload])]);
function view(kind,r,token){
 const data=kind==='editorial'?Object.fromEntries(fields.map(k=>[k,r[k]])):kind==='material'?{title:r.title,summary:r.summary,version:r.version,basis:r.basis,kit:JSON.parse(r.payload)}:JSON.parse(r.payload);
 return {kind,id:r.id,snapshot:token,data};
}
export async function contentQueue(db,json){
 await init(db);
 const queries=[
 "SELECT id,category,title,summary,action,risk,source,source_label,day,state FROM sf_editorial WHERE state='draft' ORDER BY created DESC,id LIMIT 50",
 "SELECT id,version,title,summary,payload,basis,state FROM sf_goods WHERE state='draft' AND "+materialGuard+" ORDER BY created DESC,id LIMIT 50",
 "SELECT d.id,d.payload FROM sf_benefit_drafts d WHERE NOT EXISTS(SELECT 1 FROM sf_benefit_draft_reviews r WHERE r.id=d.id) ORDER BY d.created DESC,d.id LIMIT 50"];
 const rows=await db.batch(queries.map(s=>db.prepare(s)));
 const items=[];for(let i=0;i<types.length;i++)for(const r of rows[i].results)items.push(view(types[i],r,await snapshot(types[i],r)));
 const receipts=(await db.prepare("SELECT id,kind,item_id,public_id,note,reviewed FROM sf_content_review_receipts ORDER BY reviewed DESC,id LIMIT 30").all()).results;
 return json({items,receipts,limit_per_type:50,note:'仅当前待审、无附件的原创资料；附件或条件需改写的福利请用原专项审核。'});
}
const checks=['source','claims','rights','quality'];
function validEntry(x){return x&&types.includes(x.kind)&&validId(x.kind,x.id)&&typeof x.snapshot==='string'&&/^[a-f0-9]{64}$/.test(x.snapshot)&&typeof x.note==='string'&&x.note.trim().length>=10&&x.note.length<=1000&&checks.every(k=>x.checks?.[k]===true)&&(!('resolved' in x)||Array.isArray(x.resolved)&&x.resolved.length<=12&&x.resolved.every(s=>typeof s==='string'&&s.length<=200))}
async function approve(db,x,t,independent=null,detail=null){
 const {kind,id}=x,r=await rawRow(db,kind,id);
 if(!r||await snapshot(kind,r)!==x.snapshot)return {kind,id,state:'stale-or-ineligible'};
 const rid=crypto.randomUUID(),pub=kind==='benefit'?crypto.randomUUID():id;
 let guard,args,writes;
 if(kind==='editorial'){
  validateEditorial(r);
  guard="EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='draft' AND "+fields.map(k=>k+'=?').join(' AND ')+")";args=[id,...fields.map(k=>r[k])];
  writes=[q(db,"UPDATE sf_editorial SET state='published',published=? WHERE id=? AND state='draft' AND "+marker,t,id,rid)];
  if(detail)detail=validateEditorialDetail(detail);
 }else if(kind==='material'){
  validateKit(JSON.parse(r.payload));
  guard="EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND state='draft' AND version=? AND title=? AND summary=? AND payload=? AND basis=? AND "+materialGuard+")";args=[id,r.version,r.title,r.summary,r.payload,r.basis];
  writes=[q(db,"UPDATE sf_goods SET state='published',published=? WHERE id=? AND state='draft' AND version=? AND "+marker,t,id,r.version,rid)];
 }else{
  const raw=JSON.parse(r.payload);
  if(!Array.isArray(raw.missing)||!raw.missing.every(s=>(x.resolved||[]).includes(s)))return {kind,id,state:'unresolved-conditions'};
  const b=validateBenefit({...raw,reviewed:true,promoted:false},t);
  guard="EXISTS(SELECT 1 FROM sf_benefit_drafts WHERE id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM sf_benefit_draft_reviews WHERE id=?) AND NOT EXISTS(SELECT 1 FROM sf_benefits WHERE source=? AND title=?)";args=[id,r.payload,id,b.source,b.title];
  writes=[q(db,"INSERT INTO sf_benefits SELECT ?,?,?,?,?,?,?,?,?,?,?,1 WHERE "+marker,pub,b.title,b.provider,b.summary,b.conditions,b.category,b.source,b.claim,b.promoted,b.expires,t,rid),q(db,"INSERT INTO sf_benefit_draft_reviews SELECT ?,'approve',?,?,? WHERE "+marker,id,x.note.trim(),pub,t,rid)];
 }
 // Each item has its own atomic approval and immutable review receipt. No blanket approval; conflicts cannot republish.
 const tasks=[q(db,"INSERT INTO sf_content_review_receipts SELECT ?,?,?,?,?,?,?,? WHERE "+guard+" AND NOT EXISTS(SELECT 1 FROM sf_content_review_receipts WHERE kind=? AND item_id=? AND snapshot=?)",rid,kind,id,x.snapshot,x.note.trim(),JSON.stringify({checks:x.checks,resolved:x.resolved||[],...(independent?{independent}:{}) ,...(detail?{detail}:{})}),pub,t,...args,kind,id,x.snapshot),...writes];
 const result=await db.batch(tasks);
 return result[0].meta.changes?{kind,id,state:'published',public_id:pub,review_id:rid}:{kind,id,state:'stale-or-conflict'};
}
export async function reviewContentBatch(db,d,json){
 if(d?.confirm!==true||!Array.isArray(d.items)||d.items.length<1||d.items.length>15||!d.items.every(validEntry)||new Set(d.items.map(x=>x.kind+':'+x.id)).size!==d.items.length)return json({error:'每批1–15项；须逐条核验、填写依据、确认具体草稿版本'},400);
 await init(db);
 const results=[],t=Math.floor(Date.now()/1000);
 for(const x of d.items){try{results.push(await approve(db,x,t))}catch{results.push({kind:x.kind,id:x.id,state:'validation-or-db-error'})}}
 const published=results.filter(x=>x.state==='published').length;
 return json({state:published===results.length?'published':'partial',published,requested:results.length,results,note:'已发布表示数据库事务成功；需再从公开API核对实际展示。'});
}

// One Agent may share the existing research credential, only with explicit release opt-in.
// An optional separate review credential overrides it; invalid configured values fail closed.
// Shared mode separates workflow stages, not the permissions of credential holders.
function reviewCredential(env){
 if(env.SHOP_INDEPENDENT_REVIEW!=='1')return null;
 const separate=env.SHOP_INDEPENDENT_REVIEW_TOKEN!==undefined&&env.SHOP_INDEPENDENT_REVIEW_TOKEN!==null&&env.SHOP_INDEPENDENT_REVIEW_TOKEN!=='';
 const s=separate?env.SHOP_INDEPENDENT_REVIEW_TOKEN:env.SHOP_RESEARCH_TOKEN;
 return typeof s==='string'&&s.length>=32&&s.length<=256&&s!==env.SHOP_PASSWORD&&(!separate||s!==env.SHOP_RESEARCH_TOKEN)?s:null;
}
export function independentReviewReady(env){return reviewCredential(env)!==null}
export async function independentReviewAuth(req,env){
 const s=reviewCredential(env),a=req.headers.get('Authorization')||'';
 if(!s||!a.startsWith('Bearer ')||a.length>263)return false;
 const enc=new TextEncoder(),dig=async v=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(v)));
 const [x,y]=await Promise.all([dig(s),dig(a.slice(7))]);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
const shaText=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const safeEvidence=e=>{try{const u=new URL(e.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&typeof e.finding==='string'&&e.finding.trim().length>=10&&e.finding.length<=1000&&/^\d{4}-\d{2}-\d{2}$/.test(e.checked_day)}catch{return false}};
export async function independentReviewBatch(db,d,json,now=Date.now(),requireQuality=false){
 const raw=d?.manifest,review=d?.review,track=review?.track,day=review?.day;
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>65536||!['editorial','material'].includes(track)||!materialRecoveryDays(now).includes(day)||review.schema_version!==1||review.reviewer_role!=='independent-reviewer'||review.published!==false||review.manifest_sha256!==await shaText(raw)||!Array.isArray(review.items))return json({error:'审核包身份、日期或原字节不匹配'},400);
 let original,pack;try{original=JSON.parse(raw);pack=track==='editorial'?validateInbox(original,day,now):validateMaterialInbox(original,day)}catch{return json({error:'清单无效'},400)}
 const groups=track==='editorial'?{editorial:original.editorial,benefit:original.benefits,...(original.material?{material:[original.material]}:{})}:{material:original.materials,collection:original.collections,source:original.sources};
 const expected=new Map();for(const [k,list] of Object.entries(groups))for(let i=0;i<list.length;i++)expected.set(k+':'+i,list[i]);
 if(review.items.length!==expected.size)return json({error:'必须完整逐项审核'},400);
 const seen=new Set(),days=materialRecoveryDays(now);
 for(const x of review.items){
  const k=x?.kind+':'+x?.index,item=expected.get(k);
  if(!item||!Number.isSafeInteger(x.index)||seen.has(k)||x.item_sha256!==await shaText(stable(item))||!['recommend-approve','hold','reject'].includes(x.decision)||typeof x.note!=='string'||x.note.trim().length<10||x.note.length>1000||!x.checks||Object.keys(x.checks).length!==4||!checks.every(c=>typeof x.checks[c]==='boolean')||!Array.isArray(x.evidence)||x.evidence.length>(x.kind==='material'?10:8)||!x.evidence.every(safeEvidence))return json({error:'审核条目缺失、重复、过期或版本不一致'},400);
  seen.add(k);
  if(x.decision==='recommend-approve'&&(!checks.every(c=>x.checks[c]===true)||!x.evidence.length||!Array.isArray(x.unresolved)||x.unresolved.length||!x.evidence.every(e=>days.includes(e.checked_day))))return json({error:'批准缺少有效证据或仍有未解决事项'},400);
 }
 // Confirm exact bytes already accepted by D1. Never import from a publish call.
 let accepted;try{
 if(original.batch_id!==undefined){
  if(review.batch_id!==original.batch_id||(track==='editorial'?!validEditorialBatch(original.batch_id):!validMaterialBatch(original.batch_id)))return json({error:'补充批次不匹配'},400);
  if(track==='editorial'){await initEditorialBatches(db);accepted=await q(db,'SELECT digest,state,skipped FROM sf_skill_editorial_batches WHERE day=? AND batch_id=?',day,original.batch_id).first()}
  else{await initMaterialBatches(db);accepted=await q(db,'SELECT digest,state,skipped FROM sf_skill_material_batches WHERE day=? AND batch_id=?',day,original.batch_id).first()}
 }else{
  if(review.batch_id!==undefined)return json({error:'批次不匹配'},400);
  accepted=await q(db,track==='editorial'?'SELECT digest,state,skipped FROM sf_skill_inbox_runs WHERE day=?':'SELECT digest,state,skipped FROM sf_skill_material_runs WHERE day=?',day).first()
 }
 }catch{return json({error:'尚无入库回执'},409)}
 if(!accepted||accepted.digest!==review.manifest_sha256||accepted.state!=='stored-draft'||accepted.skipped!==0)return json({error:'尚无对应完整入库回执'},409);
 await init(db);
 const results=[],t=Math.floor(now/1000);
 for(const x of review.items){
  const key={kind:x.kind,index:x.index};
  if(x.decision!=='recommend-approve'){results.push({...key,state:x.decision});continue}
  // Only official, fully resolved, non-promoted benefits qualify for this path.
  if(x.kind==='collection'||x.kind==='source'||track==='editorial'&&x.kind==='material'){results.push({...key,state:'special-review-required'});continue}
  // Recover only the exact independent decision receipt. No repeat write, no
  // implication that a withdrawn item is still public; clients must read back.
  const decisionDigest=await shaText(stable(x));
  const prior=await q(db,"SELECT id,item_id,public_id FROM sf_content_review_receipts WHERE kind=? AND json_extract(checks,'$.independent.manifest_sha256')=? AND json_extract(checks,'$.independent.item_sha256')=? AND json_extract(checks,'$.independent.decision_sha256')=? AND json_extract(checks,'$.independent.role')='independent-reviewer' LIMIT 1",x.kind,review.manifest_sha256,x.item_sha256,decisionDigest).first();
  if(prior){results.push({...key,id:prior.item_id,state:'already-published',public_id:prior.public_id,review_id:prior.id});continue}
  if((x.kind==='material'||x.kind==='benefit')&&(x.editorial_assessment||requireQuality&&day>='2026-12-11')){
   try{validateResourceAssessment(x.kind,expected.get(x.kind+':'+x.index),x)}catch{results.push({...key,state:'resource-quality-required'});continue}
  }
  let r,id;
  if(x.kind==='editorial'){
   const originalItem=expected.get('editorial:'+x.index);
   if(original.content_quality_version===2||requireQuality&&day>='2026-12-11'){
    try{if(original.content_quality_version!==2)throw Error('quality version required');validateEditorialQuality(originalItem,x);if(x.editorial_assessment||requireQuality&&day>='2026-12-11')validateEditorialAssessment(originalItem.detail,x)}catch{results.push({...key,state:'content-quality-required'});continue}
   }
   if(originalItem.detail){const detail=validateEditorialDetail(originalItem.detail);let valid=true;for(const kid of detail.related_kits){if(!await q(db,"SELECT id FROM sf_goods WHERE id=? AND state='published'",kid).first()){valid=false;break}}if(!valid){results.push({...key,state:'attachment-not-public'});continue}}
   const e=pack.editorial[x.index];if(!x.evidence.some(v=>v.url===e.source)){results.push({...key,state:'missing-original-source-evidence'});continue}
   r=await q(db,"SELECT id,category,title,summary,action,risk,source,source_label,day,state FROM sf_editorial WHERE source=? AND title=? AND state='draft'",e.source,e.title).first();
   if(!r||!fields.every(k=>r[k]===e[k])){results.push({...key,state:'stale-or-ineligible'});continue}id=r.id;
  }else if(x.kind==='benefit'){
   const b=pack.benefits[x.index],p=JSON.parse(b.payload);id=b.id;
   if(p.missing.length||p.promoted!==false){results.push({...key,state:'special-review-required'});continue}
   const required=new Set([p.source,p.claim,...p.evidence]);
   if(![...required].every(s=>x.evidence.some(v=>v.url===s))){results.push({...key,state:'missing-original-source-evidence'});continue}
   // Cross-domain claim links require specialist review, even if the manifest labels them official.
   if(new URL(p.source).hostname!==new URL(p.claim).hostname){results.push({...key,state:'special-review-required'});continue}
   r=await rawRow(db,'benefit',id);
   if(!r||r.payload!==b.payload){results.push({...key,state:'stale-or-ineligible'});continue}
  }else{
   const m=pack.materials[x.index];if(!m.sources.every(s=>x.evidence.some(v=>v.url===s))){results.push({...key,state:'missing-original-source-evidence'});continue}
   r=await rawRow(db,'material',m.id);id=m.id;
   const er=await q(db,'SELECT day,source_urls FROM sf_skill_material_evidence WHERE gid=?',id).first();
   if(!r||r.version!==1||r.basis!=='SideDo Skill 资料挖掘 · 原创待审'||r.payload!==JSON.stringify(m.kit)||r.title!==m.kit.title||r.summary!==m.kit.summary||er?.day!==day||er.source_urls!==JSON.stringify(m.sources)){results.push({...key,state:'stale-or-ineligible'});continue}
  }
  try{results.push({...key,...await approve(db,{kind:x.kind,id,snapshot:await snapshot(x.kind,r),note:x.note,checks:x.checks},t,{manifest_sha256:review.manifest_sha256,item_sha256:x.item_sha256,decision_sha256:decisionDigest,day,evidence:x.evidence,role:'independent-reviewer',...(x.editorial_assessment?{editorial_assessment:x.editorial_assessment}:{}),...(x.resource_quality?{resource_quality:x.resource_quality}:{})},x.kind==='editorial'?(expected.get('editorial:'+x.index).detail??null):null)})}catch{results.push({...key,state:'validation-or-db-error'})}
 }
 return json({state:'review-processed',published:results.filter(x=>x.state==='published').length,results,public_readback_verified:false});
}
