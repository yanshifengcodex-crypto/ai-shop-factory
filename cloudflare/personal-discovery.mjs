// Real aggregate interest and account-controlled discovery. No advertising scores,
// IP history, raw URLs, search terms, or inferred sensitive attributes.
import {publicBenefits,initBenefitActivity} from './benefits.mjs';
import {initInbox} from './inbox.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const ID=/^[a-z0-9][a-z0-9-]{2,39}$/;
const DAY=86400000;
export async function benefitRanking(db,now=Date.now()){
 if(!db)return [];
 await initInbox(db);await initBenefitActivity(db);
 const active=new Set((await publicBenefits(db,new Date(now))).items.map(x=>x.id));
 const rows=(await q(db,"SELECT benefit,COUNT(DISTINCT uid) n FROM (SELECT benefit,uid FROM sf_benefit_bookmarks WHERE created>=? UNION SELECT benefit,uid FROM sf_benefit_progress WHERE state IN ('applying','claimed') AND updated>=?) GROUP BY benefit HAVING COUNT(DISTINCT uid)>=3 ORDER BY n DESC,benefit",Math.floor((now-30*DAY)/1000),now-30*DAY).all()).results;
 return rows.filter(x=>active.has(x.benefit)).slice(0,20).map(x=>({id:x.benefit,accounts:Number(x.n)}));
}
export async function initDiscoveryPreferences(db){
 await initInbox(db);
 await db.batch([
 'CREATE TABLE IF NOT EXISTS sf_discovery_preferences(uid TEXT PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE,history INTEGER NOT NULL DEFAULT 0,recommend INTEGER NOT NULL DEFAULT 0)',
 'CREATE TABLE IF NOT EXISTS sf_discovery_history(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,benefit TEXT NOT NULL,viewed INTEGER NOT NULL,PRIMARY KEY(uid,benefit))'
 ].map(s=>db.prepare(s)));
}
export async function personalDiscovery(db,uid,now=Date.now()){
 await initDiscoveryPreferences(db);
 const p=await q(db,'SELECT history,recommend FROM sf_discovery_preferences WHERE uid=?',uid).first();
 const prefs={history:p?.history===1,recommend:p?.recommend===1};
 const all=(await publicBenefits(db,new Date(now))).items,byId=new Map(all.map(x=>[x.id,x]));
 const brief=x=>({id:x.id,title:x.title,provider:x.provider,summary:x.quota,href:'/benefits?id='+encodeURIComponent(x.id)});
 const history=prefs.history?(await q(db,'SELECT benefit,viewed FROM sf_discovery_history WHERE uid=? AND viewed>=? ORDER BY viewed DESC,benefit LIMIT 50',uid,now-30*DAY).all()).results.flatMap(x=>byId.has(x.benefit)?[{...brief(byId.get(x.benefit)),viewed:x.viewed}]:[]):[];
 const topics=(await q(db,'SELECT topic FROM sf_inbox_topics WHERE uid=?',uid).all()).results.map(x=>x.topic);
 const saved=new Set((await q(db,'SELECT benefit FROM sf_benefit_bookmarks WHERE uid=?',uid).all()).results.map(x=>x.benefit));
 const suggestions=prefs.recommend?all.filter(x=>topics.includes(x.category)&&!saved.has(x.id)).sort((a,b)=>b.reviewed.localeCompare(a.reviewed)||a.id.localeCompare(b.id)).slice(0,12).map(x=>({...brief(x),reason:'符合你主动订阅的资源类别'})):[];
 return {preferences:prefs,history,suggestions,topics,notice:'仅根据主动订阅的兴趣推荐，不使用浏览历史、推广佣金或跨站追踪。'};
}
export async function userDiscovery(db,uid,path,method,d,json){
 await initDiscoveryPreferences(db);
 if(method==='GET'&&path==='personal-discovery')return json(await personalDiscovery(db,uid));
 if(method!=='POST')return json({error:'操作无效'},405);
 const now=Date.now();
 if(path==='discovery-preferences'){
  if(typeof d?.history!=='boolean'||typeof d.recommend!=='boolean')return json({error:'偏好设置无效'},400);
  await db.batch([q(db,'INSERT INTO sf_discovery_preferences VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET history=excluded.history,recommend=excluded.recommend',uid,d.history?1:0,d.recommend?1:0),...(d.history?[]:[q(db,'DELETE FROM sf_discovery_history WHERE uid=?',uid)])]);
  return json(await personalDiscovery(db,uid,now));
 }
 if(path==='discovery-view'){
  if(typeof d?.id!=='string'||!ID.test(d.id))return json({error:'资源编号无效'},400);
  const pref=await q(db,'SELECT history FROM sf_discovery_preferences WHERE uid=?',uid).first();
  if(pref?.history!==1)return json({recorded:false});
  if(!(await publicBenefits(db,new Date(now))).items.some(x=>x.id===d.id))return json({error:'资源已下架'},409);
  await db.batch([q(db,'INSERT INTO sf_discovery_history SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_discovery_preferences WHERE uid=? AND history=1) ON CONFLICT(uid,benefit) DO UPDATE SET viewed=excluded.viewed',uid,d.id,now,uid),q(db,'DELETE FROM sf_discovery_history WHERE uid=? AND (viewed<? OR benefit NOT IN (SELECT benefit FROM sf_discovery_history WHERE uid=? ORDER BY viewed DESC,benefit LIMIT 50))',uid,now-30*DAY,uid)]);
  return json({recorded:true});
 }
 if(path==='discovery-clear'){
  if(d?.confirm!==true)return json({error:'请确认清空历史'},400);
  await q(db,'DELETE FROM sf_discovery_history WHERE uid=?',uid).run();
  return json(await personalDiscovery(db,uid,now));
 }
 return json({error:'操作无效'},404);
}
