// In-app service requests. A ticket never charges, refunds, changes payment state or grants downloads.
import {initCommerce} from './commerce.mjs';
import {initGoods} from './goods.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const TYPES=new Set(['payment_pending','download_problem','refund_request','content_problem','account_problem','other']);
const clean=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x);
export async function initSupport(db){
 await initGoods(db);await initCommerce(db);
 await db.batch([
 'CREATE TABLE IF NOT EXISTS sf_support(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,order_id TEXT REFERENCES sf_orders(id),kind TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL,version INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_support_messages(id TEXT PRIMARY KEY,ticket TEXT NOT NULL REFERENCES sf_support(id) ON DELETE CASCADE,role TEXT NOT NULL,message TEXT NOT NULL,created INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sf_support_account ON sf_support(uid,updated)',
 'CREATE INDEX IF NOT EXISTS sf_support_queue ON sf_support(state,updated)'
 ].map(s=>db.prepare(s)));
}
async function detail(db,id,uid){
 const ticket=await q(db,'SELECT t.id,t.order_id,t.kind,t.state,t.created,t.updated,t.version,o.state order_state,o.price,f.title FROM sf_support t LEFT JOIN sf_orders o ON o.id=t.order_id LEFT JOIN sf_offers f ON f.id=o.offer_id WHERE t.id=?'+(uid?' AND t.uid=?':''),id,...(uid?[uid]:[])).first();
 if(!ticket)return null;
 const messages=(await q(db,'SELECT role,message,created FROM sf_support_messages WHERE ticket=? ORDER BY created,rowid LIMIT 40',id).all()).results;
 return {...ticket,messages};
}
export async function userSupport(db,uid,path,method,d,json){
 await initSupport(db);
 if(method==='GET'&&path==='support'){
  const rows=(await q(db,'SELECT t.id,t.order_id,t.kind,t.state,t.created,t.updated,t.version,f.title FROM sf_support t LEFT JOIN sf_orders o ON o.id=t.order_id LEFT JOIN sf_offers f ON f.id=o.offer_id WHERE t.uid=? ORDER BY t.updated DESC,t.id LIMIT 30',uid).all()).results;
  return json({items:rows});
 }
 if(method!=='POST')return json({error:'操作无效'},405);
 if(path==='support-create'){
  if(!TYPES.has(d?.kind)||!clean(d.message,600)||d.confirm!==true)return json({error:'请选择问题、填写说明并确认不包含敏感信息'},400);
  const order=d.order_id||null;
  if(order&&(!UUID.test(order)||!await q(db,'SELECT id FROM sf_orders WHERE id=? AND uid=?',order,uid).first()))return json({error:'订单不可访问'},404);
  if(['payment_pending','refund_request'].includes(d.kind)&&!order)return json({error:'请选择相关订单'},400);
  const id=crypto.randomUUID(),mid=crypto.randomUUID(),now=Date.now();
  const r=await db.batch([q(db,"INSERT INTO sf_support SELECT ?,?,?,?,'open',?,?,1 WHERE (SELECT COUNT(*) FROM sf_support WHERE uid=?)<30 AND (SELECT COUNT(*) FROM sf_support WHERE uid=? AND state<>'closed')<5 AND NOT EXISTS(SELECT 1 FROM sf_support WHERE uid=? AND order_id IS ? AND kind=? AND state<>'closed')",id,uid,order,d.kind,now,now,uid,uid,uid,order,d.kind),q(db,"INSERT INTO sf_support_messages SELECT ?,?,'customer',?,? WHERE EXISTS(SELECT 1 FROM sf_support WHERE id=? AND uid=?)",mid,id,d.message.trim(),now,id,uid)]);
  if(!r[0].meta.changes)return json({error:'已有同类未完成工单或已达到工单上限'},409);
  return json(await detail(db,id,uid),201);
 }
 if(!UUID.test(d?.id||''))return json({error:'工单编号无效'},400);
 const old=await detail(db,d.id,uid);if(!old)return json({error:'工单不可访问'},404);
 if(path==='support-detail')return json(old);
 if(!Number.isSafeInteger(d.version)||d.version!==old.version||old.state==='closed')return json({error:'工单状态已更新，请刷新'},409);
 const now=Date.now(),mid=crypto.randomUUID();
 if(path==='support-reply'){
  if(!clean(d.message,600)||d.confirm!==true)return json({error:'请填写问题说明，不包含敏感信息'},400);
  if(old.messages.length>=40)return json({error:'对话已达到上限'},409);
  const r=await db.batch([q(db,"INSERT INTO sf_support_messages SELECT ?,?,'customer',?,? WHERE EXISTS(SELECT 1 FROM sf_support WHERE id=? AND uid=? AND version=? AND state<>'closed') AND (SELECT COUNT(*) FROM sf_support_messages WHERE ticket=?)<40",mid,d.id,d.message.trim(),now,d.id,uid,d.version,d.id),q(db,"UPDATE sf_support SET state='open',updated=?,version=version+1 WHERE id=? AND uid=? AND version=? AND EXISTS(SELECT 1 FROM sf_support_messages WHERE id=?)",now,d.id,uid,d.version,mid)]);
  return r[1].meta.changes?json(await detail(db,d.id,uid)):json({error:'工单已更新'},409);
 }
 if(path==='support-close'&&d.confirm===true){
  const r=await q(db,"UPDATE sf_support SET state='closed',updated=?,version=version+1 WHERE id=? AND uid=? AND version=? AND state<>'closed'",now,d.id,uid,d.version).run();
  return r.meta.changes?json(await detail(db,d.id,uid)):json({error:'工单已更新'},409);
 }
 return json({error:'操作无效'},400);
}
export async function adminSupport(db,path,method,d,json){
 await initSupport(db);
 if(method==='GET'&&path==='/api/admin/support'){
  const rows=(await db.prepare("SELECT t.id,t.order_id,t.kind,t.state,t.created,t.updated,t.version,f.title FROM sf_support t LEFT JOIN sf_orders o ON o.id=t.order_id LEFT JOIN sf_offers f ON f.id=o.offer_id ORDER BY CASE t.state WHEN 'open' THEN 0 WHEN 'answered' THEN 1 ELSE 2 END,t.updated DESC LIMIT 100").all()).results;
  return json({items:rows});
 }
 if(method!=='POST'||!UUID.test(d?.id||''))return json({error:'操作无效'},400);
 const old=await detail(db,d.id);if(!old)return json({error:'工单不存在'},404);
 if(path==='/api/admin/support/detail')return json(old);
 if(d.version!==old.version||old.state==='closed')return json({error:'工单状态已更新'},409);
 const now=Date.now(),mid=crypto.randomUUID();
 if(path==='/api/admin/support/reply'){
  if(!clean(d.message,600)||d.confirm!==true||old.messages.length>=40)return json({error:'回复无效或已达到对话上限'},400);
  const r=await db.batch([q(db,"INSERT INTO sf_support_messages SELECT ?,?,'operator',?,? WHERE EXISTS(SELECT 1 FROM sf_support WHERE id=? AND version=? AND state<>'closed') AND (SELECT COUNT(*) FROM sf_support_messages WHERE ticket=?)<40",mid,d.id,d.message.trim(),now,d.id,d.version,d.id),q(db,"UPDATE sf_support SET state='answered',updated=?,version=version+1 WHERE id=? AND version=? AND EXISTS(SELECT 1 FROM sf_support_messages WHERE id=?)",now,d.id,d.version,mid)]);
  return r[1].meta.changes?json(await detail(db,d.id)):json({error:'工单已更新'},409);
 }
 if(path==='/api/admin/support/close'&&d.confirm===true){
  const r=await q(db,"UPDATE sf_support SET state='closed',updated=?,version=version+1 WHERE id=? AND version=? AND state<>'closed'",now,d.id,d.version).run();
  return r.meta.changes?json(await detail(db,d.id)):json({error:'工单已更新'},409);
 }
 return json({error:'操作无效'},400);
}
