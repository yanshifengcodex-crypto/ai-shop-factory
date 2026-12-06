// Bounded daily zero-cost evolution. Actual delivered-catalog/claim counts are not revenue.
import {initCustomers,PRODUCTS,TOPICS} from './customer.mjs';
import {produce,initGoods,validateKit} from './goods.mjs';
import {runAI} from './ai.mjs';
import {rememberVersions,versionMetrics,versionDecision} from './versions.mjs';
import {growthSummary,growthActions} from './growth.mjs';
import {scanMarket} from './market.mjs';
import {runCold,initCold} from './cold.mjs';
import {prepareOffers,commerceTotals} from './commerce.mjs';
import {adminSources} from './materials.mjs';
import {nextLoopPlan} from './loop-policy.mjs';
export {scanMarket};
const stmt=(db,s,...a)=>db.prepare(s).bind(...a);
export function decide(s){
 const actions=s.growth?growthActions(s.growth):[];
 if(s.commerce){if(s.commerce.paid_orders>0)actions.push({kind:'commerce',status:'needs-review',detail:'已有签名确认付款订单，核对实际结算及退款，不把支付金额直接算利润'});else actions.push({kind:'commerce',status:'recommendation',detail:'尚无签名确认付款；验证付费升级商品的价值与真实购买意愿'});}
 for(const m of s.versions||[])if(m.decision==='revise'||m.decision==='retain')actions.push({kind:'product-version',status:'recommendation',detail:m.title+' v'+m.version+'：'+(m.decision==='revise'?'负向反馈达到修订阈值，生成待审版本':'正向反馈达到保留阈值，继续观察')});
 const a=s.variants.find(x=>x.variant==='A')||{delivered:0,claimed:0};
 const b=s.variants.find(x=>x.variant==='B')||{delivered:0,claimed:0};
 let winner=null;
 if(!s.winner&&a.delivered>=30&&b.delivered>=30){
  const delta=a.claimed/a.delivered-b.claimed/b.delivered;
  if(Math.abs(delta)>=0.15)winner=delta>0?'A':'B';
 }
 if(winner)actions.push({kind:'copy-selection',status:'ready',detail:'达到预设阈值，可暂时采用'+winner+'文案；不是统计显著性或因果证明'});
 else actions.push({kind:'copy-selection',status:'collecting',detail:s.winner?'已采用'+s.winner+'文案，保留原实验数据':'两组各至少30个目录送达账号、领取率差至少15个百分点才调整'});
 const demand=[...s.votes].sort((a,b)=>b.count-a.count||a.topic.localeCompare(b.topic));
 let draft=null;
 const candidate=demand.find(x=>x.topic==='career'&&x.count>=3);
 if(candidate&&!s.drafts.some(d=>d.pid==='career')){
  draft='career';actions.push({kind:'draft',status:'ready',detail:'来自'+candidate.count+'位注册账号的求职需求投票，可创建预制原创面试复盘工具的待审草稿'});
 }
 for(const x of (s.requests||[]).filter(x=>x.count>=2))actions.push({kind:'new-demand',status:'needs-review',detail:'发现重复自定义需求：'+x.topic+'（'+x.count+'位注册账号），下一步验证市场替代与付费意愿'});
 for(const row of s.products){
  if(row.helpful_no>=3&&row.helpful_no>=row.helpful_yes)actions.push({kind:'improve',status:'needs-review',detail:'商品 '+row.pid+' 收到至少3条负面反馈，优先核验具体体验问题'});
 }
 if(!draft)actions.push({kind:'demand',status:demand.length?'collecting':'no-signal',detail:demand.length?'继续观察真实用户需求；不虚构市场证据':'尚无用户需求投票；冷启动循环主动研究公开线索、生产探索样品并准备推广'});
 for(const p of s.trials){
  const over=Number(p.over_budget)>0;
  actions.push({kind:'trial',status:'recommendation',detail:p.topic+'：'+(over?'超预算，暂停投入':p.orders&&p.net>0?'核对账单后小额复验':p.orders?'核查成本与退款':p.visits>=100?'检查购买理由，考虑暂停':'样本不足，继续低成本验证')});
 }
 return {winner,draft,actions};
}
export async function snapshot(db){
 await initCustomers(db);
 const [products,variants,votes,drafts,winner,trials,requests]=await db.batch([
  db.prepare('SELECT pid,COUNT(*) delivered,SUM(claimed IS NOT NULL) claimed,SUM(CASE WHEN helpful=1 THEN 1 ELSE 0 END) helpful_yes,SUM(CASE WHEN helpful=0 THEN 1 ELSE 0 END) helpful_no FROM sf_events GROUP BY pid'),
  db.prepare("SELECT variant,COUNT(*) delivered,SUM(claimed IS NOT NULL) claimed FROM sf_events WHERE pid='home' AND variant IN ('A','B') GROUP BY variant"),
  db.prepare('SELECT topic,COUNT(*) count FROM sf_votes GROUP BY topic'),
  db.prepare('SELECT pid,state,basis,created FROM sf_drafts'),
  db.prepare("SELECT winner FROM sf_experiment WHERE pid='home'"),
  db.prepare('SELECT p.topic,SUM(t.visits) visits,SUM(t.orders) orders,SUM(t.revenue-t.refund-t.spend) net,MAX(t.spend>t.budget) over_budget FROM trials t JOIN projects p ON p.id=t.project_id GROUP BY p.id ORDER BY p.created DESC LIMIT 50'),
  db.prepare('SELECT topic,COUNT(*) count FROM sf_requests GROUP BY topic HAVING COUNT(*)>=2 ORDER BY count DESC LIMIT 10')
 ]);
 await initGoods(db);const growth=await growthSummary(db);
 const commerce=await commerceTotals(db);
 const versions=(await versionMetrics(db)).map(({payload,topic,mode,...m})=>({...m,decision:versionDecision(m)}));
 return {commerce,versions,growth:{campaigns:growth.campaigns,totals:growth.totals},products:products.results,variants:variants.results,votes:votes.results,drafts:drafts.results,winner:winner.results[0]?.winner||null,trials:trials.results,requests:requests.results};
}
export async function runCycle(db,now=new Date()){
 const day=now.toISOString().slice(0,10);
 await initCustomers(db);
 const existing=await stmt(db,'SELECT snapshot FROM sf_cycles WHERE day=?',day).first();
 if(existing)return {...JSON.parse(existing.snapshot),duplicate:true};
 // Version metrics read sf_goods; initialize its schema before the first cycle.
 await initGoods(db);
 await rememberVersions(db,day);
 const s=await snapshot(db),d=decide(s),created=Math.floor(now.getTime()/1000);
 const prior=await stmt(db,'SELECT snapshot FROM sf_cycles WHERE day<? ORDER BY day DESC LIMIT 1',day).first();
 const loopPlan=nextLoopPlan(s,prior?JSON.parse(prior.snapshot):null);
 const record={day,mode:'base-operations',snapshot:s,loopPlan,actions:d.actions.map(a=>a.status==='ready'?{...a,status:'executed',detail:a.detail.replace('可暂时采用','已暂时采用').replace('可创建','已创建')}:a),spend:0,generated_sales:0,note:'只统计用户真实操作与经营者录入试销；不自动付款、不自动上架未审产品；spend仅为基础循环，模型费用以实际账单为准'};
 const tasks=[stmt(db,'INSERT INTO sf_cycles VALUES(?,?,?) ON CONFLICT(day) DO NOTHING',day,JSON.stringify(record),created)];
 if(d.winner)tasks.push(stmt(db,'INSERT INTO sf_experiment VALUES(?,?,?) ON CONFLICT(pid) DO NOTHING','home',d.winner,created));
 if(d.draft)tasks.push(stmt(db,'INSERT INTO sf_drafts VALUES(?,?,?,?) ON CONFLICT(pid) DO NOTHING',d.draft,'draft','达到3位独立注册账号需求投票阈值',created));
 // Bound storage; expired sessions and rate limits are no longer needed.
 tasks.push(stmt(db,'DELETE FROM sf_sessions WHERE expires<=?',created),stmt(db,'DELETE FROM sf_limits WHERE expires<?',created-172800),stmt(db,'DELETE FROM sf_cycles WHERE created<?',created-180*86400),stmt(db,'DELETE FROM sf_market WHERE created<?',created-180*86400));
 await db.batch(tasks);
 const saved=await stmt(db,'SELECT snapshot FROM sf_cycles WHERE day=?',day).first();
 return JSON.parse(saved.snapshot);
}
export async function adminEvolution(req,env,{json,body}){
 const db=env.DB,path=new URL(req.url).pathname;
 if(!db)return json({error:'数据库未配置'},503);
 try{
  if(path==='/api/admin/evolution/materials')return await adminSources(db,path,req.method,req.method==='POST'?await body(req):null,json);
  await initCustomers(db);
  if(req.method==='GET'&&path==='/api/admin/evolution'){
   const current=await snapshot(db),rows=(await db.prepare('SELECT snapshot FROM sf_cycles ORDER BY day DESC LIMIT 14').all()).results;
   const market=(await db.prepare('SELECT day,topic,state,sources FROM sf_market ORDER BY day DESC LIMIT 14').all()).results.map(x=>({...x,sources:JSON.parse(x.sources)}));
   const history=rows.map(x=>JSON.parse(x.snapshot));
   return json({current,market,history,loopPlan:nextLoopPlan(current,history[0]??null),plan:decide(current),catalog:PRODUCTS.map(({id,name,description})=>({id,name,description})),topics:TOPICS});
  }
  if(req.method==='POST'&&path==='/api/admin/evolution/run'){await body(req);const record=await runCycle(db);const factory=await produce(db,record.day,record.snapshot.requests);const ai=await runAI(db,env,record.day,validateKit);await scanMarket(db,env,record);const cold=await runCold(db,env,record.day,validateKit);await initCold(db);await prepareOffers(db,validateKit);return json({...record,factory,ai,cold})}
  if(req.method==='POST'&&path==='/api/admin/evolution/publish'){
   const d=await body(req);
   if(d.product!=='career'||d.original!==true||d.quality!==true||d.claims!==true||d.platform!==true)return json({error:'仅可发布已生成的原创草稿，须完成四项人工审核'},400);
   const r=await stmt(db,"UPDATE sf_drafts SET state='published' WHERE pid=? AND state='draft'",d.product).run();
   return r.meta.changes?json({ok:true}):json({error:'没有待审草稿'},409);
  }
  return json({error:'Not found'},404);
 }catch(e){return json({error:'经营循环执行失败，请检查数据库配置'},503)}
}
