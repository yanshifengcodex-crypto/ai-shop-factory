// Exploration evidence and bounded pilot lifecycle. Never equate HTTP requests with people.
const q=(db,s,...a)=>db.prepare(s).bind(...a);
export async function initExperiments(db){await db.batch([
 "CREATE TABLE IF NOT EXISTS sf_pilot_views(gid TEXT NOT NULL REFERENCES sf_goods(id),day TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(gid,day))",
 "CREATE TABLE IF NOT EXISTS sf_pilot_placements(gid TEXT PRIMARY KEY REFERENCES sf_goods(id),url TEXT NOT NULL,day TEXT NOT NULL,visits INTEGER NOT NULL,asof TEXT NOT NULL,evidence TEXT NOT NULL,updated INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS sf_pilot_stops(gid TEXT PRIMARY KEY REFERENCES sf_goods(id),day TEXT NOT NULL,reason TEXT NOT NULL,snapshot TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS sf_pilot_learning(day TEXT NOT NULL,gid TEXT NOT NULL REFERENCES sf_goods(id),decision TEXT NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(day,gid))"
 ].map(s=>db.prepare(s)))}
export async function recordPage(db,gid,day=new Date().toISOString().slice(0,10)){
 // Only existing cold pilots; count requests, not unique people. Cap per day, no user identifiers.
 await q(db,"INSERT INTO sf_pilot_views SELECT ?,?,1 WHERE EXISTS(SELECT 1 FROM sf_cold_pilots WHERE gid=?) ON CONFLICT(gid,day) DO UPDATE SET n=n+1 WHERE n<10000",gid,day,gid).run();
}
export function pilotDecision(m,day){
 if(m.stopped)return 'paused';
 if(m.orders>0||m.money>0)return 'check-settlement';
 if(m.claims>0)return 'validate-value';
 if(!m.placement_day)return 'distribution-unverified';
 if(!m.asof||Math.floor((Date.parse(m.asof)-Date.parse(m.placement_day))/86400000)<7)return 'collect';
 if(m.asof>day||m.reported_visits<100)return 'collect';
 return 'pause-promotion';
}
export async function pilotMetrics(db){
 await initExperiments(db);
 return (await db.prepare("SELECT p.gid,p.seed,g.title,g.state,p.day,CASE WHEN s.gid IS NULL THEN 0 ELSE 1 END stopped,l.url placement_url,l.day placement_day,l.asof,l.visits reported_visits,l.evidence,COALESCE((SELECT SUM(v.n) FROM sf_pilot_views v WHERE v.gid=p.gid),0) page_requests,(SELECT COUNT(*) FROM sf_goods_claims c WHERE c.gid=p.gid) claims,(SELECT COUNT(*) FROM sf_orders r JOIN sf_offers o ON o.id=r.offer_id WHERE o.gid=p.gid) orders,(SELECT COUNT(*) FROM sf_money m JOIN sf_cold_tasks t ON t.code=m.code WHERE t.gid=p.gid AND m.kind IN ('sale','commission') AND m.status IN ('pending','settled')) money FROM sf_cold_pilots p JOIN sf_goods g ON g.id=p.gid LEFT JOIN sf_pilot_stops s ON s.gid=p.gid LEFT JOIN sf_pilot_placements l ON l.gid=p.gid ORDER BY p.created DESC").all()).results;
}
export async function reviewPilots(db,day){
 const metrics=await pilotMetrics(db),actions=[];
 for(const m of metrics){
  const decision=pilotDecision(m,day);
  if(decision==='paused'||m.state!=='published')continue;
  const snapshot=JSON.stringify({reported_visits:m.reported_visits??null,placement_day:m.placement_day,asof:m.asof,page_requests:m.page_requests,claims:m.claims,orders:m.orders,money:m.money});
  const tasks=[q(db,'INSERT INTO sf_pilot_learning VALUES(?,?,?,?) ON CONFLICT(day,gid) DO NOTHING',day,m.gid,decision,snapshot)];
  if(decision==='pause-promotion'){
   // Recheck value/transactions and unchanged evidence inside the atomic batch.
   tasks.push(q(db,"INSERT INTO sf_pilot_stops SELECT ?,?,'至少7天、人工核对至少100次落地访问且无领取或订单；仅暂停推广',? WHERE NOT EXISTS(SELECT 1 FROM sf_goods_claims WHERE gid=?) AND NOT EXISTS(SELECT 1 FROM sf_orders r JOIN sf_offers o ON o.id=r.offer_id WHERE o.gid=?) AND NOT EXISTS(SELECT 1 FROM sf_money m JOIN sf_cold_tasks t ON t.code=m.code WHERE t.gid=? AND m.kind IN ('sale','commission') AND m.status IN ('pending','settled')) AND EXISTS(SELECT 1 FROM sf_pilot_placements WHERE gid=? AND day=? AND asof=? AND visits=?) ON CONFLICT(gid) DO NOTHING",m.gid,day,snapshot,m.gid,m.gid,m.gid,m.gid,m.placement_day,m.asof,m.reported_visits));
   tasks.push(q(db,"UPDATE sf_campaigns SET enabled=0 WHERE code IN (SELECT code FROM sf_cold_tasks WHERE gid=?) AND EXISTS(SELECT 1 FROM sf_pilot_stops WHERE gid=?)",m.gid,m.gid));
   tasks.push(q(db,"UPDATE sf_cold_tasks SET state='paused' WHERE gid=? AND EXISTS(SELECT 1 FROM sf_pilot_stops WHERE gid=?)",m.gid,m.gid));
  }
  const result=await db.batch(tasks);
  actions.push({gid:m.gid,decision:decision==='pause-promotion'?(result[1].meta.changes?'promotion-paused':'review-conflict'):decision});
 }
 return actions;
}
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export async function recordPlacement(db,d,json){
 await initExperiments(db);
 if(d.confirm!==true||typeof d.gid!=='string'||! /^[a-f0-9-]{36}$/.test(d.gid)||!date(d.day)||!date(d.asof)||d.day>d.asof||d.asof>new Date().toISOString().slice(0,10)||!Number.isSafeInteger(d.visits)||d.visits<0||d.visits>1000000||typeof d.evidence!=='string'||!d.evidence.trim()||d.evidence.length>200||typeof d.url!=='string'||d.url.length>500)return json({error:'需要已授权真实传播及落地访问凭证'},400);
 let u;try{u=new URL(d.url);if(u.protocol!=='https:'||u.username||u.password)throw Error()}catch{return json({error:'请输入实际公开传播链接'},400)}
 const p=await q(db,"SELECT p.gid,g.published FROM sf_cold_pilots p JOIN sf_goods g ON g.id=p.gid WHERE p.gid=? AND g.state='published' AND NOT EXISTS(SELECT 1 FROM sf_pilot_stops WHERE gid=p.gid)",d.gid).first();
 if(!p||d.day<new Date(p.published*1000).toISOString().slice(0,10))return json({error:'仅允许已发布未暂停试验，日期不得早于发布'},400);
 const old=await q(db,'SELECT * FROM sf_pilot_placements WHERE gid=?',d.gid).first();
 if(old&&(old.url!==u.toString()||old.day!==d.day||d.asof<old.asof||d.visits<old.visits))return json({error:'同一试验只接受同一来源累计数据，不能回填或重复叠加'},409);
 const r=await q(db,"INSERT INTO sf_pilot_placements VALUES(?,?,?,?,?,?,?) ON CONFLICT(gid) DO UPDATE SET visits=excluded.visits,asof=excluded.asof,evidence=excluded.evidence,updated=excluded.updated WHERE url=excluded.url AND day=excluded.day AND asof<=excluded.asof AND visits<=excluded.visits",d.gid,u.toString(),d.day,d.visits,d.asof,d.evidence.trim(),Math.floor(Date.now()/1000)).run();
 return r.meta.changes?json({ok:true}):json({error:'记录冲突'},409);
}
export async function experimentStatus(db){
 const rows=await pilotMetrics(db),day=new Date().toISOString().slice(0,10);
 const learning=(await db.prepare('SELECT * FROM sf_pilot_learning ORDER BY day DESC LIMIT 60').all()).results;
 return {metrics:rows.map(m=>({...m,decision:pilotDecision(m,day)})),learning:learning.map(r=>({...r,snapshot:JSON.parse(r.snapshot)}))};
}
