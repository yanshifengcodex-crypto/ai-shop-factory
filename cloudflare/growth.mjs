import {practiceSummary} from './practice-metrics.mjs';
// Manual statement reconciliation and registration attribution; no money movement.
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const CODE=/^[a-z0-9][a-z0-9-]{2,31}$/;
function str(v,n){return typeof v==='string'&&v.trim().length>0&&v.length<=n}
export async function initGrowth(db){await db.batch([
 "CREATE TABLE IF NOT EXISTS sf_campaigns(code TEXT PRIMARY KEY, name TEXT NOT NULL, channel TEXT NOT NULL, product TEXT NOT NULL, created INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1)",
 "CREATE TABLE IF NOT EXISTS sf_attribution(uid TEXT PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE, code TEXT NOT NULL REFERENCES sf_campaigns(code), created INTEGER NOT NULL)",
 "CREATE INDEX IF NOT EXISTS sf_attribution_code ON sf_attribution(code)",
 "CREATE TABLE IF NOT EXISTS sf_money(platform TEXT NOT NULL, ref TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, amount INTEGER NOT NULL, code TEXT, day TEXT NOT NULL, evidence TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(platform,ref,kind))"
 ].map(s=>db.prepare(s)))}
export async function attributionStatement(db,uid,code,now){
 if(typeof code!=='string'||!CODE.test(code))return null;
 await initGrowth(db);
 return q(db,'INSERT INTO sf_attribution SELECT ?,code,? FROM sf_campaigns WHERE code=? AND enabled=1 ON CONFLICT(uid) DO NOTHING',uid,now,code);
}
export function validateMoney(d){
 if(!str(d.platform,40)||!str(d.ref,80)||! /^[a-zA-Z0-9_.:-]+$/.test(d.ref)||!['sale','commission','refund','fee','cost'].includes(d.kind)||!['pending','settled','cancelled'].includes(d.status)||!Number.isSafeInteger(d.amount)||d.amount<=0||d.amount>100000000||!str(d.evidence,200)||typeof d.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!Number.isFinite(Date.parse(d.day))||new Date(d.day).toISOString().slice(0,10)!==d.day||d.day>new Date().toISOString().slice(0,10)||!(d.code===''||d.code==null||typeof d.code==='string'&&CODE.test(d.code)))throw Error('账单字段无效');
 return {platform:d.platform.trim().toLowerCase(),ref:d.ref,kind:d.kind,status:d.status,amount:d.amount,code:d.code||null,day:d.day,evidence:d.evidence.trim()};
}
export async function growthSummary(db){
 await initGrowth(db);
 const [campaigns,money,totalRows]=await db.batch([
 db.prepare("SELECT c.*, (SELECT COUNT(*) FROM sf_attribution a WHERE a.code=c.code) registrations,(SELECT COUNT(*) FROM sf_attribution a WHERE a.code=c.code AND (EXISTS(SELECT 1 FROM sf_events e WHERE e.uid=a.uid AND e.claimed IS NOT NULL) OR EXISTS(SELECT 1 FROM sf_goods_claims g WHERE g.uid=a.uid))) activated, COALESCE((SELECT SUM(CASE WHEN kind IN ('sale','commission') THEN amount ELSE -amount END) FROM sf_money m WHERE m.code=c.code AND m.status='settled'),0) net FROM sf_campaigns c ORDER BY c.created DESC LIMIT 100"),
 db.prepare('SELECT platform,ref,kind,status,amount,code,day,evidence FROM sf_money ORDER BY day DESC,created DESC LIMIT 100'),
 db.prepare("SELECT COALESCE(SUM(CASE WHEN status='settled' AND kind IN ('sale','commission') THEN amount ELSE 0 END),0) inflow,COALESCE(SUM(CASE WHEN status='settled' AND kind IN ('refund','fee','cost') THEN amount ELSE 0 END),0) outflow,COALESCE(SUM(CASE WHEN status='pending' AND kind IN ('sale','commission') THEN amount ELSE 0 END),0) pending,COUNT(CASE WHEN status='settled' THEN 1 END) settled_count FROM sf_money")
 ]);
 const totals=totalRows.results[0];
 return {campaigns:campaigns.results,money:money.results,totals:{...totals,net:totals.inflow-totals.outflow}};
}
export function growthActions(s){
 const a=[];
 if(!s.campaigns.length)a.push({kind:'growth',status:'needs-review',detail:'尚无推广渠道；先创建一个真实分享链接并开展免费试用'});
 for(const c of s.campaigns){
  if(!c.enabled)continue;
  const detail=c.name+'：'+(c.net<0?'账本净额为负，暂停新增投入并核对费用':c.net>0?'账本净额为正，复核平台账单及未记成本后小额复验':c.registrations>=10&&c.activated/c.registrations<.2?'领取比例偏低，优先优化用户体验':c.registrations>=10?'有注册及领取数据，下一步验证真实付款意愿':'样本不足，继续免费引流');
  a.push({kind:'growth',status:'recommendation',detail});
 }
 if(s.totals.pending>0)a.push({kind:'settlement',status:'needs-review',detail:'有待结算收入，核对平台到账，不计入净额'});
 return a.slice(0,30);
}
export async function adminGrowth(db,path,method,d,json){
 await initGrowth(db);
 if(method==='GET'&&path==='/api/admin/growth')return json({...await growthSummary(db),practice:await practiceSummary(db)});
 if(method!=='POST')return json({error:'请求无效'},405);
 if(path==='/api/admin/growth/campaign'){
  if(typeof d.code!=='string'||!CODE.test(d.code)||!str(d.name,60)||!str(d.channel,40)||!str(d.product,100))return json({error:'推广链接字段无效'},400);
  const r=await q(db,'INSERT INTO sf_campaigns SELECT ?,?,?,?,?,1 WHERE (SELECT COUNT(*) FROM sf_campaigns)<100 ON CONFLICT(code) DO NOTHING',d.code,d.name.trim(),d.channel.trim(),d.product.trim(),Math.floor(Date.now()/1000)).run();
  return r.meta.changes?json({ok:true},201):json({error:'推广代码已存在或达到上限'},409);
 }
 if(path==='/api/admin/growth/toggle'){
  if(typeof d.code!=='string'||!CODE.test(d.code)||typeof d.enabled!=='boolean')return json({error:'请求无效'},400);
  const r=await q(db,'UPDATE sf_campaigns SET enabled=? WHERE code=?',d.enabled?1:0,d.code).run();return r.meta.changes?json({ok:true}):json({error:'渠道不存在'},404);
 }
 if(path==='/api/admin/growth/money'){
  let m;try{m=validateMoney(d)}catch{return json({error:'账单字段无效'},400)}
  if(d.confirm!==true)return json({error:'请确认已依据实际平台账单或成本凭证录入'},400);
  if(m.code&&!await q(db,'SELECT code FROM sf_campaigns WHERE code=?',m.code).first())return json({error:'渠道不存在'},400);
  const old=await q(db,'SELECT * FROM sf_money WHERE platform=? AND ref=? AND kind=?',m.platform,m.ref,m.kind).first();
  if(old){
   if(old.amount!==m.amount||old.code!==m.code)return json({error:'相同账单编号金额或归因冲突'},409);
   if(old.status===m.status)return json({ok:true,duplicate:true});
   if(old.status!=='pending'||m.status==='pending')return json({error:'已终结账单不可覆盖；退款或费用使用独立流水'},409);
   const r=await q(db,"UPDATE sf_money SET status=?,day=?,evidence=? WHERE platform=? AND ref=? AND kind=? AND status='pending'",m.status,m.day,m.evidence,m.platform,m.ref,m.kind).run();return r.meta.changes?json({ok:true}):json({error:'账单状态已变化'},409);
  }
  const r=await q(db,'INSERT INTO sf_money SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_money)<10000 ON CONFLICT(platform,ref,kind) DO NOTHING',m.platform,m.ref,m.kind,m.status,m.amount,m.code,m.day,m.evidence,Math.floor(Date.now()/1000)).run();
  return r.meta.changes?json({ok:true},201):json({error:'账单重复或已达上限'},409);
 }
 return json({error:'操作无效'},404);
}
