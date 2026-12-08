// Commercial pilot: separate premium SKU, Stripe hosted checkout, signed fulfillment.
// No provider account creation, API charge, payout or automatic refund.
import {initGrowth} from './growth.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sid=x=>typeof x==='string'&&/^cs_(?:live|test)_[A-Za-z0-9_]{4,150}$/.test(x);
const intent=x=>typeof x==='string'&&/^pi_[A-Za-z0-9_]{4,150}$/.test(x);
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const enc=new TextEncoder();
export function checkoutLink(raw){
 if(typeof raw!=='string'||raw.length>300)throw Error('支付链接无效');
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.hostname!=='buy.stripe.com'||u.port||u.username||u.password||u.search||u.hash||!/^\/[A-Za-z0-9_]{5,160}$/.test(u.pathname)||u.pathname.startsWith('/test_'))throw Error('只允许正式 Stripe Payment Link');
 return u.toString();
}
export async function initCommerce(db){await db.batch([
 "CREATE TABLE IF NOT EXISTS sf_offers(id TEXT PRIMARY KEY,gid TEXT NOT NULL UNIQUE REFERENCES sf_goods(id),title TEXT NOT NULL,summary TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,price INTEGER NOT NULL,checkout TEXT,link_id TEXT,terms TEXT,created INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS sf_orders(id TEXT PRIMARY KEY,uid TEXT REFERENCES sf_users(id) ON DELETE SET NULL,offer_id TEXT NOT NULL REFERENCES sf_offers(id),price INTEGER NOT NULL,checkout TEXT NOT NULL,link_id TEXT NOT NULL,code TEXT,state TEXT NOT NULL,session_id TEXT UNIQUE,payment_intent TEXT UNIQUE,created INTEGER NOT NULL,paid INTEGER,UNIQUE(uid,offer_id))",
 "CREATE TABLE IF NOT EXISTS sf_pay_refunds(intent TEXT PRIMARY KEY,amount INTEGER NOT NULL,refunded INTEGER NOT NULL,currency TEXT NOT NULL,updated INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS sf_pay_alerts(event_id TEXT PRIMARY KEY,reason TEXT NOT NULL,order_id TEXT,session_id TEXT,created INTEGER NOT NULL)",
 "CREATE INDEX IF NOT EXISTS sf_orders_offer ON sf_orders(offer_id,state)"
 ].map(s=>db.prepare(s)))}
export function premiumDraft(g,validate){
 const original=validate(JSON.parse(g.payload));
 const extra=[{heading:'执行证据与完成标准',body:'每次完成行动后填写完成日期、可核对的产物、遗漏事项和下一步；不能完成的项目记录具体阻塞原因及下一次检查日期。'},{heading:'阶段复盘与改进',body:'按周对照计划和实际结果，列出最有价值的行动、未完成原因、需要调整的步骤和下周唯一优先目标。'}];
 const names=new Set(original.sections.map(s=>s.heading));
 const sections=[...original.sections.slice(0,8),...extra.filter(s=>!names.has(s.heading))];
 const rows=[...original.rows.slice(0,24),['证据核对','为每项任务记录实际产物和完成日期','待完成',''],['阻塞管理','标记未完成原因及下一次检查时间','待完成',''],['周期复盘','比较计划与实际并列出下周优先项','待完成','']];
 return validate({title:original.title.slice(0,65)+' · 执行复盘版',summary:'在免费样品基础上加入完成证据、阻塞管理与周期复盘，适合希望进一步追踪执行结果的人。付费价值仍须经营者审核。',sections,rows,limitations:original.limitations});
}
export async function prepareOffers(db,validate,now=Math.floor(Date.now()/1000)){
 await initCommerce(db);
 const rows=(await db.prepare("SELECT g.* FROM sf_goods g JOIN sf_cold_pilots p ON p.gid=g.id WHERE g.state='published' AND NOT EXISTS(SELECT 1 FROM sf_offers o WHERE o.gid=g.id) ORDER BY g.published LIMIT 3").all()).results;
 for(const g of rows){
  const k=premiumDraft(g,validate);
  await q(db,"INSERT INTO sf_offers SELECT ?,?,?,?,?,'draft',990,NULL,NULL,NULL,? WHERE (SELECT COUNT(*) FROM sf_offers WHERE state='draft')<50 ON CONFLICT(gid) DO NOTHING",crypto.randomUUID(),g.id,k.title,k.summary,JSON.stringify(k),now).run();
 }
}
export async function publicOffers(db,uid){
 await initCommerce(db);
 return (await q(db,"SELECT o.id,o.gid,o.title,o.summary,o.price,o.state,o.terms,r.id order_id,r.state order_state FROM sf_offers o LEFT JOIN sf_orders r ON r.offer_id=o.id AND r.uid=? WHERE o.state='active' OR r.id IS NOT NULL ORDER BY o.created DESC LIMIT 50",uid||'').all()).results;
}
export async function publicOfferPage(db,uid,offset,json){
 offset=Number(offset??0);if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return json({error:'分页参数无效'},400);
 await initCommerce(db);const rows=(await q(db,"SELECT o.id,o.gid,o.title,o.summary,o.price,o.state,o.terms,r.id order_id,r.state order_state FROM sf_offers o LEFT JOIN sf_orders r ON r.offer_id=o.id AND r.uid=? WHERE o.state='active' AND r.id IS NULL ORDER BY o.created DESC,o.id LIMIT 51 OFFSET ?",uid||'',offset).all()).results;
 return json({items:rows.slice(0,50),next_offset:rows.length>50?offset+50:null});
}
export async function personalOrderCount(db,uid){if(!uid)return 0;await initCommerce(db);return Number((await q(db,'SELECT COUNT(*) n FROM sf_orders WHERE uid=?',uid).first()).n)}
export async function customerCommerce(db,env,uid,path,method,d,json){
 await initCommerce(db);
 if(path==='orders'&&method==='GET'){
  const select='SELECT r.id,r.offer_id,r.state,r.price,r.created,r.paid,o.title,o.summary,o.terms,o.state offer_state FROM sf_orders r JOIN sf_offers o ON o.id=r.offer_id WHERE r.uid=?';
  if(d?.id){if(!UUID.test(d.id))return json({error:'订单编号无效'},400);const row=await q(db,select+' AND r.id=?',uid,d.id).first();return json(row?[row]:[])}
  const offset=Number(d?.offset??0);if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return json({error:'分页参数无效'},400);
  const rows=(await q(db,select+' ORDER BY r.created DESC,r.id LIMIT 51 OFFSET ?',uid,offset).all()).results;
  const r=json(rows.slice(0,50));if(rows.length>50)r.headers.set('X-Next-Offset',String(offset+50));return r;
 }
 if(method!=='POST'||!UUID.test(d?.id||''))return json({error:'请求无效'},400);
 if(path==='order-create'){
  const o=await q(db,"SELECT * FROM sf_offers WHERE id=? AND state='active'",d.id).first();
  if(!o||!commerceConfigured(env))return json({error:'收款暂未开放'},503);
  const existing=await q(db,'SELECT * FROM sf_orders WHERE uid=? AND offer_id=?',uid,o.id).first();
  if(existing&&existing.state!=='pending')return json({error:'此商品已有已付款或退款订单，请勿重复购买'},409);
  await initGrowth(db);
  const now=Math.floor(Date.now()/1000),id=crypto.randomUUID(),attribution=await q(db,'SELECT code FROM sf_attribution WHERE uid=?',uid).first();
  await q(db,"INSERT INTO sf_orders SELECT ?,?,?,?,?,?,?,'pending',NULL,NULL,?,NULL WHERE (SELECT COUNT(*) FROM sf_orders WHERE uid=? AND state='pending')<50 AND EXISTS(SELECT 1 FROM sf_offers WHERE id=? AND state='active') ON CONFLICT(uid,offer_id) DO NOTHING",id,uid,o.id,o.price,o.checkout,o.link_id,attribution?.code||null,now,uid,o.id).run();
  const r=await q(db,'SELECT * FROM sf_orders WHERE uid=? AND offer_id=?',uid,o.id).first();
  if(!r||r.state!=='pending')return json({error:'待付款订单已达50条或商品状态变化，请先核对已有订单'},409);
  const url=new URL(checkoutLink(r.checkout));url.searchParams.set('client_reference_id',r.id);
  return json({id:r.id,checkout:url.toString(),price:r.price,state:r.state});
 }
 if(path==='order-download'){
  const r=await q(db,"SELECT r.id,r.state,o.payload FROM sf_orders r JOIN sf_offers o ON o.id=r.offer_id WHERE r.id=? AND r.uid=?",d.id,uid).first();
  if(!r||r.state!=='paid')return json({error:'订单尚未确认付款或已全额退款'},403);
  return json({id:r.id,kit:JSON.parse(r.payload)});
 }
 return json({error:'请求无效'},404);
}
export async function commerceTotals(db){await initCommerce(db);return db.prepare("SELECT COUNT(CASE WHEN state='paid' THEN 1 END) paid_orders,COUNT(CASE WHEN state='pending' THEN 1 END) pending_orders,COUNT(CASE WHEN state='refunded' THEN 1 END) refunded_orders,COALESCE(SUM(CASE WHEN state='paid' THEN price ELSE 0 END),0) paid_gross FROM sf_orders").first()}
export function commerceConfigured(env){return typeof env.STRIPE_WEBHOOK_SECRET==='string'&&env.STRIPE_WEBHOOK_SECRET.startsWith('whsec_')&&env.STRIPE_WEBHOOK_SECRET.length>=24}
export async function commerceStatus(db,env,offsets={}){
 const offset=k=>{const n=Number(offsets?.[k]??0);if(!Number.isSafeInteger(n)||n<0||n>100000)throw Error('分页参数无效');return n};
 const op=offset('offers'),rp=offset('orders'),ap=offset('alerts');
 await initCommerce(db);
 const [offers,orders,alerts,totals]=await Promise.all([
 q(db,"SELECT o.*, (SELECT COUNT(*) FROM sf_orders r WHERE r.offer_id=o.id AND r.state='pending') pending,(SELECT COUNT(*) FROM sf_orders r WHERE r.offer_id=o.id AND r.state='paid') paid FROM sf_offers o ORDER BY created DESC,id LIMIT 51 OFFSET ?",op).all(),
 q(db,'SELECT r.id,r.offer_id,r.price,r.state,r.session_id,r.payment_intent,r.code,r.created,r.paid,o.title FROM sf_orders r JOIN sf_offers o ON o.id=r.offer_id ORDER BY r.created DESC,r.id LIMIT 101 OFFSET ?',rp).all(),
 q(db,'SELECT * FROM sf_pay_alerts ORDER BY created DESC,event_id LIMIT 101 OFFSET ?',ap).all(),
 db.prepare("SELECT COUNT(CASE WHEN state='paid' THEN 1 END) paid_orders,COUNT(CASE WHEN state='pending' THEN 1 END) pending_orders,COUNT(CASE WHEN state='refunded' THEN 1 END) refunded_orders,COALESCE(SUM(CASE WHEN state='paid' THEN price ELSE 0 END),0) paid_gross FROM sf_orders").first()
 ]);
 return {configured:commerceConfigured(env),offers:offers.results.slice(0,50).map(({payload,...r})=>({...r,kit:JSON.parse(payload)})),orders:orders.results.slice(0,100),alerts:alerts.results.slice(0,100),next:{offers:offers.results.length>50?op+50:null,orders:orders.results.length>100?rp+100:null,alerts:alerts.results.length>100?ap+100:null},totals};
}
export async function adminCommerce(db,env,path,method,d,json,validate){
 await initCommerce(db);
 if(method==='GET'&&path==='/api/admin/commerce'){try{return json(await commerceStatus(db,env,d))}catch{return json({error:'订单管理读取失败或分页参数无效'},400)}}
 if(method!=='POST')return json({error:'请求无效'},405);
 if(path==='/api/admin/commerce/prepare'){await prepareOffers(db,validate);return json({ok:true})}
 if(!UUID.test(d?.id||''))return json({error:'商品编号无效'},400);
 const o=await q(db,'SELECT * FROM sf_offers WHERE id=?',d.id).first();if(!o)return json({error:'商品不存在'},404);
 if(path==='/api/admin/commerce/activate'){
  if(o.state!=='draft'||!['original','quality','price_confirmed','terms_confirmed','merchant_authorized'].every(k=>d[k]===true)||!Number.isSafeInteger(d.price)||d.price<100||d.price>100000||!text(d.terms,800)||typeof d.link_id!=='string'||!/^plink_[A-Za-z0-9_]{4,150}$/.test(d.link_id)||!commerceConfigured(env))return json({error:'审核、收款配置或价格无效'},400);
  let link;try{link=checkoutLink(d.checkout)}catch{return json({error:'支付链接无效'},400)}
  const kit=validate(d.kit);
  const r=await q(db,"UPDATE sf_offers SET title=?,summary=?,payload=?,price=?,checkout=?,link_id=?,terms=?,state='active' WHERE id=? AND state='draft' AND NOT EXISTS(SELECT 1 FROM sf_offers WHERE link_id=? AND id<>?)",kit.title,kit.summary,JSON.stringify(kit),d.price,link,d.link_id,d.terms.trim(),o.id,d.link_id,o.id).run();
  return r.meta.changes?json({ok:true}):json({error:'状态或支付链接冲突'},409);
 }
 if(path==='/api/admin/commerce/pause'){
  const r=await q(db,"UPDATE sf_offers SET state='paused' WHERE id=? AND state='active'",o.id).run();return r.meta.changes?json({ok:true}):json({error:'商品未开放'},409);
 }
 return json({error:'请求无效'},404);
}
export async function verifyStripe(raw,signature,secret,now=Math.floor(Date.now()/1000)){
 if(typeof signature!=='string'||signature.length>2048||typeof secret!=='string'||!secret.startsWith('whsec_')||secret.length<24)return false;
 const parts=signature.split(','),times=parts.filter(p=>p.startsWith('t=')).map(p=>p.slice(2));
 if(times.length!==1||!/^\d{1,12}$/.test(times[0])||Math.abs(now-Number(times[0]))>300)return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const prefix=enc.encode(times[0]+'.'),data=new Uint8Array(prefix.length+raw.length);data.set(prefix);data.set(raw,prefix.length);
 for(const p of parts.filter(x=>/^v1=[0-9a-f]{64}$/i.test(x)).slice(0,8)){
  const bytes=Uint8Array.from(p.slice(3).match(/../g),x=>parseInt(x,16));
  if(await crypto.subtle.verify('HMAC',key,bytes,data))return true;
 }return false;
}
async function readBounded(req){
 const reader=req.body?.getReader();if(!reader)throw Error('empty');
 let chunks=[],n=0;while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>131072){await reader.cancel();throw Error('too large')}chunks.push(value)}
 const out=new Uint8Array(n);let i=0;for(const c of chunks){out.set(c,i);i+=c.length}return out;
}
async function alert(db,e,reason,order=null,session=null){
 await q(db,'INSERT INTO sf_pay_alerts VALUES(?,?,?,?,?) ON CONFLICT(event_id) DO NOTHING',e.id,reason,UUID.test(order||'')?order:null,sid(session)?session:null,Math.floor(Date.now()/1000)).run();
}
export async function stripeWebhook(req,env,json,initialize=async()=>{}){
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 if(!env.DB||!env.STRIPE_WEBHOOK_SECRET)return json({error:'收款未配置'},503);
 let raw;try{raw=await readBounded(req)}catch{return json({error:'请求体无效'},400)}
 if(!await verifyStripe(raw,req.headers.get('Stripe-Signature'),env.STRIPE_WEBHOOK_SECRET))return json({error:'签名无效'},400);
 let e;try{e=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:'请求体无效'},400)}
 if(e?.livemode!==true||typeof e.id!=='string'||!/^evt_[A-Za-z0-9_]{4,150}$/.test(e.id))return json({error:'仅接受正式模式事件'},400);
 const db=env.DB,s=e.data?.object,now=Math.floor(Date.now()/1000);
 await initialize(db);await initCommerce(db);
 if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type)){
  if(s?.payment_status!=='paid')return json({ok:true,ignored:true});
  const order=UUID.test(s.client_reference_id||'')?await q(db,'SELECT * FROM sf_orders WHERE id=?',s.client_reference_id).first():null;
  if(!order||s.mode!=='payment'||!sid(s.id)||!s.id.startsWith('cs_live_')||!intent(s.payment_intent)||s.currency!=='cny'||s.amount_total!==order.price||s.payment_link!==order.link_id){await alert(db,e,'付款与订单、金额、币种或链接不匹配',s?.client_reference_id,s?.id);return json({ok:true,review:true})}
  if(order.session_id===s.id&&order.payment_intent===s.payment_intent)return json({ok:true,duplicate:true});
  if(order.state!=='pending'||await q(db,'SELECT id FROM sf_orders WHERE session_id=? OR payment_intent=?',s.id,s.payment_intent).first()){await alert(db,e,'重复支付或已处理订单，需人工核对退款',order.id,s.id);return json({ok:true,review:true})}
  const r=await q(db,"UPDATE sf_orders SET session_id=?,payment_intent=?,paid=?,state=CASE WHEN EXISTS(SELECT 1 FROM sf_pay_refunds f WHERE f.intent=? AND f.currency='cny' AND f.amount=? AND f.refunded>=?) THEN 'refunded' ELSE 'paid' END WHERE id=? AND state='pending' AND NOT EXISTS(SELECT 1 FROM sf_orders WHERE session_id=? OR payment_intent=?)",s.id,s.payment_intent,now,s.payment_intent,order.price,order.price,order.id,s.id,s.payment_intent).run();
  if(!r.meta.changes){const fresh=await q(db,'SELECT session_id FROM sf_orders WHERE id=?',order.id).first();if(fresh?.session_id!==s.id)await alert(db,e,'并发或重复支付，需核对',order.id,s.id)}
  return json({ok:true});
 }
 if(e.type==='charge.refunded'){
  if(!intent(s?.payment_intent)||s.currency!=='cny'||!Number.isSafeInteger(s.amount)||!Number.isSafeInteger(s.amount_refunded)||s.amount<=0||s.amount_refunded<0||s.amount_refunded>s.amount)return json({error:'退款事件无效'},400);
  await db.batch([q(db,'INSERT INTO sf_pay_refunds VALUES(?,?,?,?,?) ON CONFLICT(intent) DO UPDATE SET refunded=MAX(refunded,excluded.refunded),updated=excluded.updated WHERE amount=excluded.amount AND currency=excluded.currency',s.payment_intent,s.amount,s.amount_refunded,s.currency,now),q(db,"UPDATE sf_orders SET state='refunded' WHERE payment_intent=? AND price=? AND state='paid' AND EXISTS(SELECT 1 FROM sf_pay_refunds WHERE intent=? AND amount=? AND refunded>=?)",s.payment_intent,s.amount,s.payment_intent,s.amount,s.amount)]);
  await alert(db,e,s.amount_refunded===s.amount?'全额退款事件：已匹配订单停止后续下载，核对账本':'部分退款事件：人工核对账本');
  return json({ok:true});
 }
 if(e.type==='charge.dispute.created'){await alert(db,e,'争议通知：需人工核对及处理');return json({ok:true})}
 return json({ok:true,ignored:true});
}
