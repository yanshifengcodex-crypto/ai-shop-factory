// Account-private in-app inbox. Computed on visit; no paid push, email or global user fan-out.
import {publicBenefits,initBenefitActivity} from './benefits.mjs';
import {initEditorial} from './editorial.mjs';
const CATEGORIES=new Set(['cloud','ai','data','dev','learn','insight']);
const DAY=86400000;
const q=(db,s,...args)=>db.prepare(s).bind(...args);
export async function initInbox(db){
 await db.batch([
 'CREATE TABLE IF NOT EXISTS sf_inbox_preferences(uid TEXT PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE,expiry INTEGER NOT NULL DEFAULT 0)',
 'CREATE TABLE IF NOT EXISTS sf_inbox_topics(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,topic TEXT NOT NULL,since INTEGER NOT NULL,PRIMARY KEY(uid,topic))',
 'CREATE TABLE IF NOT EXISTS sf_inbox_read(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,event TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(uid,event))',
 'CREATE TABLE IF NOT EXISTS sf_benefit_bookmarks(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,benefit TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(uid,benefit))'
 ].map(s=>db.prepare(s)));
}
async function preferences(db,uid){
 const topics=(await q(db,'SELECT topic,since FROM sf_inbox_topics WHERE uid=? ORDER BY topic',uid).all()).results;
 const pref=await q(db,'SELECT expiry FROM sf_inbox_preferences WHERE uid=?',uid).first();
 return {topics,expiry:pref?.expiry===1};
}
export async function inboxSnapshot(db,uid,now=Date.now()){
 await initInbox(db);await initBenefitActivity(db);await initEditorial(db);
 const pref=await preferences(db,uid),today=new Date(now).toISOString().slice(0,10),after=now-30*DAY;
 const topics=new Map(pref.topics.map(x=>[x.topic,x.since])),events=[];
 const benefits=(await publicBenefits(db,new Date(now))).items;
 const event=(id,kind,title,summary,href,at)=>events.push({id,kind,title,summary,href,at});
 const bookmarks=(await q(db,'SELECT benefit FROM sf_benefit_bookmarks WHERE uid=?',uid).all()).results;
 const progress=(await q(db,"SELECT benefit FROM sf_benefit_progress WHERE uid=? AND state IN ('applying','blocked')",uid).all()).results;
 const watched=new Set([...bookmarks,...progress].map(x=>x.benefit));
 for(const x of benefits){
  const at=Number(x.published_at||0);
  if(topics.has(x.category)&&at>=Math.max(after,topics.get(x.category))&&at<=now&&at>0)
   event('benefit:'+x.id+':'+at,'benefit','小拾更新了宝藏：'+x.title,x.provider+' · '+x.quota,'/benefits?id='+encodeURIComponent(x.id),at);
  if(pref.expiry&&watched.has(x.id)&&x.expires){
   const days=Math.round((Date.parse(x.expires)-Date.parse(today))/DAY);
   if(days>=0&&days<=7){const stage=days===0?'today':days<=3?'soon':'week';
    event('expiry:'+x.id+':'+x.expires+':'+stage,'expiry',x.title+(days===0?' · 今天截至':' · 即将到期'),'官方活动截止日期 '+x.expires+'；请核对实际账户资格和费用。','/benefits?id='+encodeURIComponent(x.id),Date.parse(x.expires));}
  }
 }
 if(topics.has('insight')){
  const rows=(await q(db,"SELECT id,title,summary,published FROM sf_editorial WHERE state='published' AND published>=? ORDER BY published DESC LIMIT 60",Math.ceil(Math.max(after,topics.get('insight'))/1000)).all()).results;
  for(const x of rows){if(x.published*1000<=now)event('insight:'+x.id+':'+x.published,'insight','小拾早报：'+x.title,x.summary,'/insights?article=edition-'+x.id+'#edition-'+x.id,x.published*1000)}
 }
 // Review results are transactional service messages, not marketing subscriptions.
 const reports=(await q(db,'SELECT benefit,reason,updated FROM sf_benefit_reports WHERE uid=? AND reviewed=1 AND updated>=? ORDER BY updated DESC LIMIT 50',uid,after).all()).results;
 for(const r of reports){const x=benefits.find(b=>b.id===r.benefit);event('report:'+r.benefit+':'+r.updated,'report','你的福利反馈已核对',x?x.title:'相关资源已下架或过期',x?'/benefits?id='+encodeURIComponent(x.id):'/benefits?view=progress',r.updated)}
 const seen=new Set((await q(db,'SELECT event FROM sf_inbox_read WHERE uid=? AND created>=?',uid,now-90*DAY).all()).results.map(x=>x.event));
 const messages=events.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,100).map(x=>({...x,read:seen.has(x.id)}));
 return {preferences:{topics:pref.topics.map(x=>x.topic),expiry:pref.expiry},messages,unread:messages.filter(x=>!x.read).length,limit:100,delivery:'in-app-on-visit'};
}
export async function userInbox(db,uid,path,method,d,json){
 if(method==='GET'&&path==='inbox')return json(await inboxSnapshot(db,uid));
 if(method!=='POST')return json({error:'操作无效'},405);
 await initInbox(db);
 const now=Date.now();
 if(path==='inbox-preferences'){
  if(!Array.isArray(d?.topics)||d.topics.length>6||d.topics.some(x=>!CATEGORIES.has(x))||typeof d.expiry!=='boolean')return json({error:'订阅设置无效'},400);
  const topics=[...new Set(d.topics)],old=await preferences(db,uid);
  const changes=[q(db,'INSERT INTO sf_inbox_preferences VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET expiry=excluded.expiry',uid,d.expiry?1:0),...old.topics.filter(x=>!topics.includes(x.topic)).map(x=>q(db,'DELETE FROM sf_inbox_topics WHERE uid=? AND topic=?',uid,x.topic)),...topics.map(x=>q(db,'INSERT INTO sf_inbox_topics VALUES(?,?,?) ON CONFLICT(uid,topic) DO NOTHING',uid,x,now))];
  await db.batch(changes);return json(await inboxSnapshot(db,uid,now));
 }
 if(path==='inbox-read'){
  if(!Array.isArray(d?.ids)||d.ids.length>100||d.ids.length<1||d.ids.some(x=>typeof x!=='string'||x.length>150))return json({error:'消息编号无效'},400);
  const snapshot=await inboxSnapshot(db,uid,now),allowed=new Set(snapshot.messages.map(x=>x.id)),ids=[...new Set(d.ids)];
  if(ids.some(x=>!allowed.has(x)))return json({error:'消息已更新，请刷新'},409);
  await q(db,'DELETE FROM sf_inbox_read WHERE uid=? AND created<?',uid,now-90*DAY).run();
  for(let i=0;i<ids.length;i+=40)await db.batch(ids.slice(i,i+40).map(x=>q(db,'INSERT INTO sf_inbox_read VALUES(?,?,?) ON CONFLICT(uid,event) DO NOTHING',uid,x,now)));
  return json(await inboxSnapshot(db,uid,now));
 }
 return json({error:'操作无效'},404);
}
