// Operator-only exact-snapshot batch review. No research token or public write capability.
import {initEditorial,validateEditorial} from './editorial.mjs';
import {initGoods,validateKit} from './goods.mjs';
import {adminBenefits,validateBenefit,publicBenefits} from './benefits.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const types=['editorial','material','benefit'];
const noop=(v,status=200)=>Response.json(v,{status});
const marker="EXISTS(SELECT 1 FROM sf_content_review_receipts WHERE id=?)";
const fields=['category','title','summary','action','risk','source','source_label','day'];
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,'0')).join('');
const validId=(kind,id)=>typeof id==='string'&&(kind==='benefit'?/^[a-z0-9][a-z0-9-]{0,79}$/:/^[a-f0-9-]{36}$/).test(id);
const materialGuard="NOT EXISTS(SELECT 1 FROM sf_goods_pdf WHERE gid=sf_goods.id AND version=sf_goods.version) AND NOT EXISTS(SELECT 1 FROM sf_goods_drive WHERE gid=sf_goods.id AND version=sf_goods.version)";
async function init(db){
 await initEditorial(db);await initGoods(db);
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
async function approve(db,x,t){
 const {kind,id}=x,r=await rawRow(db,kind,id);
 if(!r||await snapshot(kind,r)!==x.snapshot)return {kind,id,state:'stale-or-ineligible'};
 const rid=crypto.randomUUID(),pub=kind==='benefit'?crypto.randomUUID():id;
 let guard,args,writes;
 if(kind==='editorial'){
  validateEditorial(r);
  guard="EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='draft' AND "+fields.map(k=>k+'=?').join(' AND ')+")";args=[id,...fields.map(k=>r[k])];
  writes=[q(db,"UPDATE sf_editorial SET state='published',published=? WHERE id=? AND state='draft' AND "+marker,t,id,rid)];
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
 const tasks=[q(db,"INSERT INTO sf_content_review_receipts SELECT ?,?,?,?,?,?,?,? WHERE "+guard+" AND NOT EXISTS(SELECT 1 FROM sf_content_review_receipts WHERE kind=? AND item_id=? AND snapshot=?)",rid,kind,id,x.snapshot,x.note.trim(),JSON.stringify({checks:x.checks,resolved:x.resolved||[]}),pub,t,...args,kind,id,x.snapshot),...writes];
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
