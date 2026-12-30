import {body,json,sameOrigin} from './http.mjs';
const events=new Set(['started','completed','first_order']);
const cap=10000;
const day=t=>new Date(t*1000+8*3600000).toISOString().slice(0,10);
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
// One aggregate per China-calendar day/event. No cookie, IP, ID, user content,
// referrer or browser metadata stored. Counts are unverified opt-in submissions.
export async function initPracticeMetrics(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_practice_counts(day TEXT NOT NULL,event TEXT NOT NULL,count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,event))").run();
}
export async function practiceFeedback(req,env,t=Math.floor(Date.now()/1000)){
 if(req.method!=='POST')return json({error:'不支持此操作'},405);
 if(!sameOrigin(req))return json({error:'请求来源无效'},403);
 let d;try{d=await body(req)}catch{return json({error:'请求无效'},400)}
 if(Object.keys(d).length!==2||d.consent!==true||!events.has(d.event))return json({error:'只接受主动同意的实践反馈类型'},400);
 if(!env.DB)return json({error:'反馈暂不可用'},503);
 try{
  await initPracticeMetrics(env.DB);
  const [r]=await env.DB.batch([
   q(env.DB,"INSERT INTO sf_practice_counts(day,event,count) VALUES(?,?,1) ON CONFLICT(day,event) DO UPDATE SET count=count+1 WHERE count<?",day(t),d.event,cap),
   q(env.DB,"DELETE FROM sf_practice_counts WHERE day<?",day(t-89*86400))
  ]);
  return r.meta.changes?json({ok:true},201):json({error:'今日反馈统计已达上限'},429);
 }catch{return json({error:'反馈暂不可用'},503)}
}
export async function practiceSummary(db,t=Math.floor(Date.now()/1000)){
 await initPracticeMetrics(db);
 const rows=(await q(db,'SELECT day,event,count FROM sf_practice_counts WHERE day>=? AND day<=? ORDER BY day DESC,event',day(t-29*86400),day(t)).all()).results||[];
 const aggregate=n=>{
  const result={started:0,completed:0,first_order:0};
  for(const row of rows)if(row.day>=day(t-(n-1)*86400)&&events.has(row.event))result[row.event]+=row.count;
  return result;
 };
 return {state:rows.length?'voluntary-submissions':'no-submissions',today:aggregate(1),last7:aggregate(7),last30:aggregate(30),days:rows,unique_users:null,dau:null,wau:null,mau:null,retention:null,verified_orders:null,note:'自愿匿名反馈次数（北京时间），可重复或漏报，非独立用户、真实订单或留存；没有反馈不代表没有使用。'};
}
