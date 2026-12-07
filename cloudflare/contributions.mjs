// Community leads are private until an operator reviews a separate catalog draft.
import {BENEFITS,validateBenefitDraft,initBenefitCatalog,publicBenefits} from './benefits.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const CAT=new Set(['cloud','ai','data','dev','learn']);
const clean=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
function source(raw){
 if(!clean(raw,1000))return null;
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/^(?:\d+\.){3}\d+$/.test(u.hostname)||/\.(?:local|internal|localhost|test|invalid)$/.test(u.hostname))return null;
 // Never automatically fetch or navigate submitted URLs. Strip query, fragments and tracking.
 u.search='';u.hash='';return u.href;
 }catch{return null}
}
export async function initContributions(db){
 await db.batch([
 'CREATE TABLE IF NOT EXISTS sf_benefit_leads(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,provider TEXT NOT NULL,title TEXT NOT NULL,category TEXT NOT NULL,url TEXT NOT NULL,note TEXT NOT NULL,state TEXT NOT NULL,decision TEXT,benefit_id TEXT,version INTEGER NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sf_benefit_leads_queue ON sf_benefit_leads(state,updated)',
 'CREATE INDEX IF NOT EXISTS sf_benefit_leads_owner ON sf_benefit_leads(uid,updated)'
 ].map(s=>db.prepare(s)));
}
const fields='id,provider,title,category,url,note,state,decision,benefit_id,version,created,updated';
export async function userContributions(db,uid,path,method,d,json){
 await initContributions(db);
 if(method==='GET'&&path==='benefit-leads'){
  const rows=(await q(db,'SELECT '+fields+' FROM sf_benefit_leads WHERE uid=? ORDER BY updated DESC LIMIT 30',uid).all()).results;
  const live=new Set((await publicBenefits(db)).items.map(x=>x.id));
  const published=(await db.prepare('SELECT id,withdrawn,published FROM sf_benefit_catalog WHERE published IS NOT NULL').all()).results;
  const prior=new Set(published.map(x=>x.id));
  return json({items:rows.map(x=>({...x,catalog_state:x.benefit_id?(live.has(x.benefit_id)?'published':prior.has(x.benefit_id)?'unavailable':'draft'):null}))});
 }
 if(method!=='POST')return json({error:'操作无效'},405);
 if(path==='benefit-lead-create'){
  const url=source(d?.url);
  if(!url||!CAT.has(d.category)||!clean(d.provider,80)||!clean(d.title,100)||!clean(d.note,500)||d.confirm!==true)return json({error:'请提供公开官方来源、具体福利线索，并确认无敏感信息或推广链接'},400);
  const id=crypto.randomUUID(),now=Date.now();
  const r=await q(db,"INSERT INTO sf_benefit_leads SELECT ?,?,?,?,?,?,?,'pending',NULL,NULL,1,?,? WHERE (SELECT COUNT(*) FROM sf_benefit_leads WHERE uid=?)<30 AND (SELECT COUNT(*) FROM sf_benefit_leads WHERE uid=? AND state='pending')<5 AND NOT EXISTS(SELECT 1 FROM sf_benefit_leads WHERE uid=? AND url=? AND state IN ('pending','drafted'))",id,uid,d.provider.trim(),d.title.trim(),d.category,url,d.note.trim(),now,now,uid,uid,uid,url).run();
  if(!r.meta.changes)return json({error:'已有同一来源的待核对线索，或达到投稿上限'},409);
  return json(await q(db,'SELECT '+fields+' FROM sf_benefit_leads WHERE id=? AND uid=?',id,uid).first(),201);
 }
 if(path==='benefit-lead-withdraw'&&UUID.test(d?.id||'')&&Number.isSafeInteger(d.version)&&d.confirm===true){
  const r=await q(db,"UPDATE sf_benefit_leads SET state='withdrawn',version=version+1,updated=? WHERE id=? AND uid=? AND version=? AND state='pending'",Date.now(),d.id,uid,d.version).run();
  return r.meta.changes?json({ok:true}):json({error:'投稿不可撤回或状态已变化'},409);
 }
 return json({error:'操作无效'},400);
}
export async function adminContributions(db,path,method,d,json){
 await initContributions(db);await initBenefitCatalog(db);
 if(method==='GET'&&path==='/api/admin/benefits/leads'){
  const rows=(await db.prepare("SELECT "+fields+" FROM sf_benefit_leads ORDER BY CASE state WHEN 'pending' THEN 0 ELSE 1 END,updated DESC LIMIT 100").all()).results;
  return json({items:rows});
 }
 if(method!=='POST'||!UUID.test(d?.id||'')||!Number.isSafeInteger(d.version)||d.confirm!==true)return json({error:'确认参数无效'},400);
 const old=await q(db,"SELECT * FROM sf_benefit_leads WHERE id=? AND version=? AND state='pending'",d.id,d.version).first();
 if(!old)return json({error:'线索已处理，请刷新'},409);
 const now=Date.now();
 if(path==='/api/admin/benefits/leads/reject'){
  if(!clean(d.reason,200))return json({error:'请填写核对结果'},400);
  const r=await q(db,"UPDATE sf_benefit_leads SET state='rejected',decision=?,version=version+1,updated=? WHERE id=? AND version=? AND state='pending'",d.reason.trim(),now,d.id,d.version).run();
  return r.meta.changes?json({ok:true}):json({error:'线索已更新'},409);
 }
 if(path==='/api/admin/benefits/leads/draft'){
  let draft;try{draft=validateBenefitDraft(d.draft)}catch(e){return json({error:e.message},400)}
  if(d.source_checked!==true)return json({error:'先核对实际官方来源，不直接使用投稿网址'},400);
  if(BENEFITS.some(x=>x.id===draft.id)||await q(db,'SELECT id FROM sf_benefit_catalog WHERE id=?',draft.id).first())return json({error:'目录编号已存在，请使用现有目录编辑功能'},409);
  const day=new Date(now).toISOString().slice(0,10);
  const r=await db.batch([
   q(db,"INSERT INTO sf_benefit_catalog SELECT ?,?,NULL,0,1,? WHERE EXISTS(SELECT 1 FROM sf_benefit_leads WHERE id=? AND version=? AND state='pending') AND (SELECT COUNT(*) FROM sf_benefit_catalog)<200 ON CONFLICT(id) DO NOTHING",draft.id,JSON.stringify(draft),day,d.id,d.version),
   q(db,"UPDATE sf_benefit_leads SET state='drafted',decision='已转入目录草稿，仍需独立审核发布',benefit_id=?,version=version+1,updated=? WHERE id=? AND version=? AND state='pending' AND changes()=1",draft.id,now,d.id,d.version)
  ]);
  return r[1].meta.changes?json({ok:true,id:draft.id}):json({error:'目录容量或版本冲突'},409);
 }
 return json({error:'操作无效'},404);
}
