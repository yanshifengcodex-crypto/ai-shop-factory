// Customer identity is deliberately separate from the operator's SHOP_PASSWORD.
import {listGoods,userGoods,initGoods} from './goods.mjs';
import {attributionStatement} from './growth.mjs';
import {consentStatement} from './ai.mjs';
import {publicOffers,customerCommerce} from './commerce.mjs';
import {recordEditorialFeedback,editorialBookmarks} from './editorial.mjs';
const COOKIE='sf_user',SESSION_TTL=7*86400,enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const randomHex=(n=32)=>hex(crypto.getRandomValues(new Uint8Array(n)));
async function digest(s){return hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
async function opaqueIP(req,secret){
  const ip=req.headers.get('CF-Connecting-IP')||'local';
  const k=await crypto.subtle.importKey('raw',enc.encode('rate-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',k,enc.encode(ip)));
}
function cookie(req,token,age){return COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(new URL(req.url).protocol==='https:'?'; Secure':'')}
function token(req){const a=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));return a.length===1&&/^[a-f0-9]{64}$/.test(a[0].slice(COOKIE.length+1))?a[0].slice(COOKIE.length+1):null}
function field(d,k,n,min=1){const v=d[k];if(typeof v!=='string'||v.trim().length<min||v.length>n)throw Error('字段无效：'+k);return v.trim()}
const stmt=(db,s,...a)=>db.prepare(s).bind(...a);
export const PRODUCTS=[
 {id:'home',name:'收房整改清单',category:'home',tag:'新房交付',description:'按房间记录问题、整改状态和复验备注，生成可保存的个人清单。',fields:['房间或位置','问题描述','状态'],statuses:['待反馈','整改中','待复验','已关闭'],kind:'status',free:true},
 {id:'renovation',name:'装修预算差额表',category:'renovation',tag:'装修管理',description:'登记装修项目、约定金额与实际金额，计算预算差额，保留变更记录。',fields:['装修项目','备注','约定金额','实际金额'],kind:'money',free:true},
 {id:'career',name:'求职面试复盘表',category:'career',tag:'求职效率',description:'记录岗位、下一步与面试复盘，整理投递进度。',fields:['岗位','下一步或复盘','状态'],statuses:['待投递','已投递','面试中','已结束'],kind:'status',free:true,draft:true}
];
export const TOPICS=PRODUCTS.map(p=>({id:p.category,name:p.name}));
export async function initCustomers(db){
 const definitions=[
 'CREATE TABLE IF NOT EXISTS sf_users(id TEXT PRIMARY KEY, nickname TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_sessions(token_hash TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sf_sessions_uid ON sf_sessions(uid)',
 'CREATE TABLE IF NOT EXISTS sf_limits(k TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_events(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, pid TEXT NOT NULL, variant TEXT NOT NULL, delivered INTEGER NOT NULL, claimed INTEGER, helpful INTEGER, PRIMARY KEY(uid,pid))',
 'CREATE TABLE IF NOT EXISTS sf_votes(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, topic TEXT NOT NULL, PRIMARY KEY(uid,topic))',
 'CREATE TABLE IF NOT EXISTS sf_requests(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, topic TEXT NOT NULL, PRIMARY KEY(uid,topic))',
 'CREATE TABLE IF NOT EXISTS sf_entries(id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, pid TEXT NOT NULL, label TEXT NOT NULL, note TEXT NOT NULL, status TEXT NOT NULL, planned INTEGER NOT NULL, actual INTEGER NOT NULL, created INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sf_entries_owner ON sf_entries(uid,pid,created)',
 'CREATE TABLE IF NOT EXISTS sf_drafts(pid TEXT PRIMARY KEY, state TEXT NOT NULL, basis TEXT NOT NULL, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_experiment(pid TEXT PRIMARY KEY, winner TEXT, selected INTEGER)',
 'CREATE TABLE IF NOT EXISTS sf_cycles(day TEXT PRIMARY KEY, snapshot TEXT NOT NULL, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_market(day TEXT PRIMARY KEY, topic TEXT NOT NULL, state TEXT NOT NULL, sources TEXT NOT NULL, created INTEGER NOT NULL)'
 ];
 await db.batch(definitions.map(s=>db.prepare(s)));
}
export async function limit(db,key,max,seconds,now=Math.floor(Date.now()/1000)){
 const bucket=Math.floor(now/seconds),k=key+':'+bucket;
 const r=await stmt(db,'INSERT INTO sf_limits(k,n,expires) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 WHERE n<?',k,(bucket+1)*seconds,max).run();
 return r.meta.changes===1;
}
async function session(db,req,uid,keyHash){
 const value=randomHex(),now=Math.floor(Date.now()/1000);
 const result=await db.batch([stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND expires<=?',uid,now),stmt(db,'INSERT INTO sf_sessions SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?)',await digest(value),uid,now+SESSION_TTL,uid,keyHash)]);
 return result[1].meta.changes===1?cookie(req,value,SESSION_TTL):null;
}
async function current(db,req){
 const t=token(req);if(!t)return null;
 return stmt(db,'SELECT u.id,u.nickname,u.created FROM sf_sessions s JOIN sf_users u ON u.id=s.uid WHERE s.token_hash=? AND s.expires>?',await digest(t),Math.floor(Date.now()/1000)).first();
}
function product(id){const p=PRODUCTS.find(x=>x.id===id);if(!p)throw Error('商品不存在');return p}
async function available(db,id){
 const p=product(id);if(!p.draft)return p;
 const d=await stmt(db,'SELECT state FROM sf_drafts WHERE pid=?',id).first();
 if(d?.state!=='published')throw Error('商品尚未开放');return p;
}
async function event(db,uid,pid){
 const existing=await stmt(db,'SELECT variant,claimed,helpful FROM sf_events WHERE uid=? AND pid=?',uid,pid).first();
 if(existing)return existing;
 const w=await stmt(db,'SELECT winner FROM sf_experiment WHERE pid=?',pid).first();
 const variant=pid==='home'?(w?.winner?'selected-'+w.winner:(parseInt(uid[0],16)%2?'A':'B')):'base';
 await stmt(db,'INSERT INTO sf_events(uid,pid,variant,delivered) VALUES(?,?,?,?) ON CONFLICT(uid,pid) DO NOTHING',uid,pid,variant,Math.floor(Date.now()/1000)).run();
 return stmt(db,'SELECT variant,claimed,helpful FROM sf_events WHERE uid=? AND pid=?',uid,pid).first();
}
async function catalog(db,user){
 const rows=(await db.prepare("SELECT pid FROM sf_drafts WHERE state='published'").all()).results;
 const published=new Set(rows.map(r=>r.pid)),out=[];
 for(const p of PRODUCTS.filter(p=>!p.draft||published.has(p.id))){
  const e=user?await event(db,user.id,p.id):null;
  out.push({...p,claimed:!!e?.claimed,helpful:e?.helpful??null,cta:p.id==='home'?(e?.variant?.endsWith('B')?'开始整理收房问题':'免费领取整改工具'):'免费使用'});
 }
 return out;
}
const response=(json,data,status=200,setCookie)=>{const r=json(data,status);if(setCookie)r.headers.set('Set-Cookie',setCookie);return r};
export async function customer(req,env,{json,body}){
 const db=env.DB,path=new URL(req.url).pathname.replace('/api/customer/',''),method=req.method;
 if(!db)return json({error:'用户数据库未配置'},503);
 if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'用户服务尚未开放'},503);
 try{
  await initCustomers(db);
  if(method==='GET'&&path==='catalog'){const u=await current(db,req);return json({products:await catalog(db,u),goods:await listGoods(db,u?.id),offers:await publicOffers(db,u?.id),topics:TOPICS,registered:!!u,registration_open:env.SHOP_CUSTOMER_REGISTRATION!=='off'})}
  if(method==='POST'&&['register','login'].includes(path)){
   const d=await body(req),ip=await opaqueIP(req,env.SHOP_PASSWORD);
   if(!await limit(db,'auth:'+ip,20,900))return json({error:'尝试过多，请15分钟后重试'},429);
   if(path==='register'){
    if(env.SHOP_CUSTOMER_REGISTRATION==='off')return json({error:'注册暂未开放'},403);
    const nickname=field(d,'nickname',32),id=crypto.randomUUID(),key='sf_'+randomHex();
    if(d.agree!==true)return json({error:'请确认体验规则和密钥保存提示'},400);
    if(!await limit(db,'register:'+ip,5,86400)||!await limit(db,'register:global',100,86400))return json({error:'今日注册额度已满，请明天再试'},429);
    const now=Math.floor(Date.now()/1000),attribution=await attributionStatement(db,id,d.ref,now);
    const tasks=[stmt(db,'INSERT INTO sf_users VALUES(?,?,?,?)',id,nickname,await digest(key),now)];if(attribution)tasks.push(attribution);await db.batch(tasks);
    return response(json,{user:{id,nickname},access_key:key},201,await session(db,req,id,await digest(key)));
   }
   const key=field(d,'access_key',67,67);
   if(!/^sf_[a-f0-9]{64}$/.test(key))return json({error:'登录密钥无效'},401);
   const keyHash=await digest(key),u=await stmt(db,'SELECT id,nickname FROM sf_users WHERE key_hash=?',keyHash).first();
   if(!u)return json({error:'登录密钥无效'},401);
   const signed=await session(db,req,u.id,keyHash);if(!signed)return json({error:'密钥已变更，请重新登录'},409);
   return response(json,{user:u},200,signed);
  }
  const user=await current(db,req);
  if(!user)return json({error:'请先注册或登录'},401);
  const uid=user.id;
  if(method==='GET'&&path==='editorial-bookmarks')return editorialBookmarks(db,uid,path,method,null,json);
  if(method==='GET'&&path==='orders')return customerCommerce(db,env,uid,path,method,null,json);
  if(method==='GET'&&path==='goods')return userGoods(db,uid,path,method,null,json);
  if(method==='GET'&&path==='library-history'){
   await initGoods(db);
   const rows=(await stmt(db,"SELECT g.id,g.title,c.claimed,g.version current_version,e.version,e.delivered FROM sf_goods_claims c JOIN sf_goods g ON g.id=c.gid LEFT JOIN sf_version_events e ON e.gid=c.gid AND e.uid=c.uid WHERE c.uid=? AND g.state='published' ORDER BY COALESCE(e.delivered,c.claimed) DESC LIMIT 100",uid).all()).results;
   return json({items:rows,limit:100,note:'获取内容记录，不代表设备已保存文件'});
  }
  if(method==='GET'&&path==='me'){
   const votes=(await stmt(db,'SELECT topic FROM sf_votes WHERE uid=?',uid).all()).results.map(x=>x.topic);
   return json({user,votes});
  }
  if(method==='GET'&&path==='entries'){
   const pid=new URL(req.url).searchParams.get('product');await available(db,pid);
   return json((await stmt(db,'SELECT id,pid,label,note,status,planned,actual,created FROM sf_entries WHERE uid=? AND pid=? ORDER BY created DESC LIMIT 200',uid,pid).all()).results);
  }
  if(method!=='POST')return json({error:'Not found'},404);
  const d=await body(req);
  if(path==='logout'){
   await stmt(db,'DELETE FROM sf_sessions WHERE token_hash=?',await digest(token(req))).run();
   return response(json,{ok:true},200,cookie(req,'',0));
  }
  if(path==='rotate-key'){
   if(d.confirm!=='ROTATE')return json({error:'请确认更新密钥'},400);
   if(!await limit(db,'rotate-key:'+uid,5,3600))return json({error:'更新尝试过多，请稍后重试'},429);
   const oldKey=field(d,'access_key',67,67);
   if(!/^sf_[a-f0-9]{64}$/.test(oldKey))return json({error:'原密钥不正确'},403);
   const oldHash=await digest(oldKey),newKey='sf_'+randomHex(),newHash=await digest(newKey),value=randomHex(),now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   const result=await db.batch([
    stmt(db,'UPDATE sf_users SET key_hash=? WHERE id=? AND key_hash=? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?)',newHash,uid,oldHash,sessionHash,uid,now),
    stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?)',uid,uid,newHash),
    stmt(db,'INSERT INTO sf_sessions SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?)',await digest(value),uid,now+SESSION_TTL,uid,newHash)
   ]);
   if(result[0].meta.changes!==1||result[2].meta.changes!==1)return json({error:'原密钥不正确或会话已失效'},403);
   return response(json,{access_key:newKey,user},200,cookie(req,value,SESSION_TTL));
  }
  if(path==='delete-account'){
   if(d.confirm!=='DELETE')return json({error:'需要明确确认删除'},400);
   const key=field(d,'access_key',67,67),u=await stmt(db,'SELECT id FROM sf_users WHERE id=? AND key_hash=?',uid,await digest(key)).first();
   if(!u)return json({error:'密钥不正确'},403);
   const removed=await stmt(db,'DELETE FROM sf_users WHERE id=? AND key_hash=?',uid,await digest(key)).run();if(!(removed.meta.changes>0))return json({error:'密钥已变更'},409);
   return response(json,{ok:true},200,cookie(req,'',0));
  }
  if(!await limit(db,'write:'+uid,100,3600))return json({error:'本小时操作次数达到上限'},429);
  if(path==='editorial-bookmarks'||path==='editorial-bookmarks-import')return editorialBookmarks(db,uid,path,method,d,json);
  if(path==='editorial-feedback')return recordEditorialFeedback(db,uid,d,json);
  if(path.startsWith('order-'))return customerCommerce(db,env,uid,path,method,d,json);
  if(path.startsWith('goods-'))return userGoods(db,uid,path,method,d,json);
  if(path==='request'){
   const topic=field(d,'topic',80,3).normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
   if(d.consent!==true||/[\r\n<>]/.test(topic))throw Error('需求分类无效，请勿填写个人信息');
   await stmt(db,'INSERT INTO sf_requests SELECT ?,? WHERE (SELECT COUNT(*) FROM sf_requests WHERE uid=?)<10 ON CONFLICT(uid,topic) DO NOTHING',uid,topic,uid).run();if(d.ai_consent===true){const c=await consentStatement(db,uid,topic);if(c)await c.run()}return json({ok:true});
  }
  if(path==='vote'){
   const topic=field(d,'topic',32);if(!TOPICS.some(x=>x.id===topic))throw Error('需求分类无效');
   await stmt(db,'INSERT INTO sf_votes VALUES(?,?) ON CONFLICT(uid,topic) DO NOTHING',uid,topic).run();return json({ok:true});
  }
  if(path==='claim'||path==='feedback'||path==='entry'||path==='remove-entry'){
   const p=await available(db,field(d,'product',32)),pid=p.id;
   if(path==='claim'){
    await event(db,uid,pid);await stmt(db,'UPDATE sf_events SET claimed=COALESCE(claimed,?) WHERE uid=? AND pid=?',Math.floor(Date.now()/1000),uid,pid).run();return json({ok:true});
   }
   const e=await stmt(db,'SELECT claimed FROM sf_events WHERE uid=? AND pid=?',uid,pid).first();
   if(!e?.claimed)return json({error:'请先领取该工具'},403);
   if(path==='feedback'){
    if(d.helpful!==true&&d.helpful!==false)throw Error('反馈值无效');
    await stmt(db,'UPDATE sf_events SET helpful=? WHERE uid=? AND pid=?',d.helpful?1:0,uid,pid).run();return json({ok:true});
   }
   if(path==='remove-entry'){
    const id=field(d,'id',36);const r=await stmt(db,'DELETE FROM sf_entries WHERE id=? AND uid=? AND pid=?',id,uid,pid).run();
    return r.meta.changes?json({ok:true}):json({error:'记录不存在'},404);
   }
   const label=field(d,'label',100),note=field(d,'note',500,0);
   let planned=0,actual=0,status='';
   if(p.kind==='money'){
    for(const k of ['planned','actual'])if(!Number.isSafeInteger(d[k])||d[k]<0||d[k]>100000000)throw Error('金额无效');
    planned=d.planned;actual=d.actual;
   }else{status=field(d,'status',32);if(!p.statuses.includes(status))throw Error('状态无效')}
   if(d.id){
    const r=await stmt(db,'UPDATE sf_entries SET label=?,note=?,status=?,planned=?,actual=? WHERE id=? AND uid=? AND pid=?',label,note,status,planned,actual,field(d,'id',36),uid,pid).run();
    return r.meta.changes?json({ok:true}):json({error:'记录不存在'},404);
   }
   const r=await stmt(db,'INSERT INTO sf_entries SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_entries WHERE uid=? AND pid=?)<200',crypto.randomUUID(),uid,pid,label,note,status,planned,actual,Math.floor(Date.now()/1000),uid,pid).run();
   return r.meta.changes?json({ok:true},201):json({error:'工具记录已满200条，请先清理'},409);
  }
  return json({error:'Not found'},404);
 }catch(e){const m=String(e.message||'');return json({error:/^(字段无效|商品不存在|商品尚未开放|需求分类|反馈值|金额无效|状态无效|来源验证|JSON|请求过大)/.test(m)?m:'用户服务暂时不可用，请稍后重试'},400)}
}
