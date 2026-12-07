import {userContributions} from './contributions.mjs';
import {userSupport} from './support.mjs';
import {userDiscovery} from './personal-discovery.mjs';
import {userInbox,inboxSnapshot} from './inbox.mjs';
import {benefitBookmarks,userBenefitActivity} from './benefits.mjs';
// Customer identity is deliberately separate from the operator's SHOP_PASSWORD.
import {listGoods,userGoods,initGoods} from './goods.mjs';
import {attributionStatement} from './growth.mjs';
import {consentStatement} from './ai.mjs';
import {publicOffers,customerCommerce,commerceConfigured} from './commerce.mjs';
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
 'CREATE TABLE IF NOT EXISTS sf_email_identities(subject TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE REFERENCES sf_users(id) ON DELETE CASCADE)',
 'CREATE TABLE IF NOT EXISTS sf_sessions(token_hash TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sf_sessions_uid ON sf_sessions(uid)',
 'CREATE TABLE IF NOT EXISTS sf_profiles(uid TEXT PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE,avatar TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_email_epochs(k TEXT PRIMARY KEY, generation TEXT NOT NULL, blocked_until INTEGER NOT NULL)',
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
// Capture the email generation before contacting the provider. A password reset
// advances it so earlier in-flight authentication cannot mint an app session.
const epochGuard=' AND NOT EXISTS(SELECT 1 FROM sf_email_epochs WHERE k=? AND (generation<>? OR blocked_until>?))';
async function emailEpoch(db,k){
 const row=await stmt(db,'SELECT generation,blocked_until FROM sf_email_epochs WHERE k=?',k).first();
 return {k,generation:row?.generation||'',blocked:!!row&&row.blocked_until>Math.floor(Date.now()/1000)};
}
async function session(db,req,uid,keyHash,epoch=null){
 const value=randomHex(),now=Math.floor(Date.now()/1000);
 const args=[await digest(value),uid,now+SESSION_TTL,uid,keyHash];
 const result=await db.batch([stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND expires<=?',uid,now),stmt(db,'INSERT INTO sf_sessions SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?)'+(epoch?epochGuard:''),...args,...(epoch?[epoch.k,epoch.generation,now]:[]))]);
 return result[1].meta.changes===1?cookie(req,value,SESSION_TTL):null;
}
async function current(db,req,emailOnly=false){
 const t=token(req);if(!t)return null;
 return stmt(db,"SELECT u.id,u.nickname,u.created,CASE WHEN e.uid IS NULL THEN 'legacy' ELSE 'email' END auth_method FROM sf_sessions s JOIN sf_users u ON u.id=s.uid LEFT JOIN sf_email_identities e ON e.uid=u.id WHERE s.token_hash=? AND s.expires>?"+(emailOnly?' AND e.uid IS NOT NULL':''),await digest(t),Math.floor(Date.now()/1000)).first();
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

// V2 staged managed email authentication. Provider secrets stay server-side.
// The legacy mode remains the default for existing deployments until real SMTP and
// provider acceptance have passed. No credentials or provider access tokens are stored in D1.
export function emailAuthConfig(env){
 const url=env.SHOP_AUTH_URL,key=env.SHOP_AUTH_PUBLIC_KEY;
 if(!['email','email-only'].includes(env.SHOP_AUTH_MODE)||env.SHOP_AUTH_SMTP_READY!=='1'||typeof url!=='string'||!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co\/?$/.test(url)||typeof key!=='string'||key.length<20||key.length>4096||/[\r\n]/.test(key))return null;
 return {origin:url.replace(/\/$/,''),key};
}
function authEmail(d){const email=field(d,'email',254).toLowerCase();if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))throw Error('字段无效：email');return email}
function authPassword(d,newPassword=false){const password=d.password;if(typeof password!=='string'||password.length>128||password.length<(newPassword?12:1))throw Error('字段无效：password');return password}
function authCode(d){const code=field(d,'code',6,6);if(!/^\d{6}$/.test(code))throw Error('字段无效：code');return code}
export async function providerAuth(config,operation,payload,fetcher=fetch,accessToken=null){
 const operations={signup:['POST','signup'],login:['POST','token?grant_type=password'],verify:['POST','verify'],recover:['POST','recover'],resend:['POST','resend'],user:['GET','user'],password:['PUT','user'],logout:['POST','logout?scope=global']};
 const spec=operations[operation];if(!spec||!config||!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(config.origin))throw Error('认证服务未配置');
 const headers={'apikey':config.key,'Accept':'application/json','Content-Type':'application/json'};
 if(accessToken){if(typeof accessToken!=='string'||accessToken.length>16384||/[\r\n]/.test(accessToken))throw Error('认证响应无效');headers.Authorization='Bearer '+accessToken}
 const result=await fetcher(config.origin+'/auth/v1/'+spec[1],{method:spec[0],headers,body:spec[0]==='GET'?undefined:JSON.stringify(payload||{}),redirect:'error',signal:AbortSignal.timeout(12000)});
 let data={};if(result.status!==204){const raw=await result.text();if(raw.length>131072)throw Error('认证响应无效');try{data=JSON.parse(raw)}catch{throw Error('认证响应无效')}}
 return {ok:result.ok,status:result.status,data};
}
async function verifiedProviderUser(config,session,email,fetcher=fetch){
 const token=session?.access_token;
 if(typeof token!=='string'||!token)return null;
 const checked=await providerAuth(config,'user',null,fetcher,token);
 const u=checked.data;
 if(!checked.ok||typeof u?.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(u.id)||typeof u.email!=='string'||u.email.toLowerCase()!==email||!u.email_confirmed_at||!Number.isFinite(Date.parse(u.email_confirmed_at)))return null;
 return {subject:u.id,token,nickname:typeof u.user_metadata?.nickname==='string'?u.user_metadata.nickname.trim().slice(0,32):''};
}
export {verifiedProviderUser};
async function emailIdentity(db,verified,ref){
 const existing=await stmt(db,'SELECT u.id,u.nickname,u.key_hash FROM sf_email_identities e JOIN sf_users u ON u.id=e.uid WHERE e.subject=?',verified.subject).first();
 if(existing)return existing;
 const id=crypto.randomUUID(),now=Math.floor(Date.now()/1000),keyHash=await digest(randomHex()),nickname=verified.nickname||'拾用用户';
 // Stable provider UUID only; never merge by unverified email or nickname.
 const attribution=await attributionStatement(db,id,ref,now);
 const tasks=[
  stmt(db,'INSERT INTO sf_users SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=?)',id,nickname,keyHash,now,verified.subject),
  stmt(db,'INSERT INTO sf_email_identities SELECT ?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?) ON CONFLICT(subject) DO NOTHING',verified.subject,id,id,keyHash)
 ];
 // Attribution only for a newly created UID; keep the FK check inside the batch.
 if(attribution&&typeof ref==='string')tasks.push(stmt(db,'INSERT INTO sf_attribution SELECT ?,code,? FROM sf_campaigns WHERE code=? AND enabled=1 AND EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=? AND uid=?) ON CONFLICT(uid) DO NOTHING',id,now,ref,verified.subject,id));
 await db.batch(tasks);
 return stmt(db,'SELECT u.id,u.nickname,u.key_hash FROM sf_email_identities e JOIN sf_users u ON u.id=e.uid WHERE e.subject=?',verified.subject).first();
}
async function emailFlow(req,env,db,path,d,json){
 const config=emailAuthConfig(env);if(!config)return json({error:'邮箱账号服务暂未配置'},503);
 const ip=await opaqueIP(req,env.SHOP_PASSWORD);
 if(!await limit(db,'email-auth:'+ip,20,900))return json({error:'尝试过多，请稍后再试'},429);
 const email=authEmail(d);
 // Protect individual addresses without retaining plain emails in the rate-limit table.
 const rateKey=await digest('email-v2:'+env.SHOP_PASSWORD+':'+email);
 if(!await limit(db,'email-address:'+rateKey,10,900))return json({error:'尝试过多，请稍后再试'},429);
 const invalid=()=>json({error:'邮箱、密码或验证码无效，请检查后重试'},401);
 if(path==='email-register'||path==='email-recover'||path==='email-resend'){
  if(path!=='email-recover'&&env.SHOP_CUSTOMER_REGISTRATION==='off')return json({error:'注册暂未开放'},403);
  if(!await limit(db,'email-send:'+ip,5,3600)||!await limit(db,'email-send-address:'+rateKey,3,3600))return json({error:'发送请求过多，请稍后再试'},429);
  let r;
  if(path==='email-register'){
   const nickname=field(d,'nickname',32),password=authPassword(d,true);
   if(d.agree!==true)return json({error:'请先阅读并同意服务规则'},400);
   r=await providerAuth(config,'signup',{email,password,data:{nickname}});
   // A misconfigured provider that skips confirmation must never issue an app session.
   if(r.ok&&r.data?.access_token)return json({error:'邮箱确认配置异常，注册暂不可用'},503);
  }else if(path==='email-recover')r=await providerAuth(config,'recover',{email});
  else r=await providerAuth(config,'resend',{type:'signup',email});
  if(r.status===429)return json({error:'请求过多，请稍后再试'},429);
  if(!r.ok&&r.status>=500)return json({error:'邮件服务暂时不可用'},503);
  // Uniform response for existing/non-existing emails and provider 4xx errors.
  return json({accepted:true,message:'如果该地址符合条件，请查收验证邮件；未收到可稍后重试。'},202);
 }
 if(path==='email-reset'){
  const password=authPassword(d,true),code=authCode(d),r=await providerAuth(config,'verify',{email,token:code,type:'recovery'});
  if(!r.ok)return invalid();
  const verified=await verifiedProviderUser(config,r.data,email);if(!verified)return invalid();
  // Only verified recovery may advance the generation. A bounded lock
   // excludes concurrent login/link while the provider updates the password.
   const generation=randomHex(),now=Math.floor(Date.now()/1000);
   const acquired=await stmt(db,'INSERT INTO sf_email_epochs VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET generation=excluded.generation,blocked_until=excluded.blocked_until WHERE blocked_until<=?',rateKey,generation,now+120,now).run();
   if(acquired.meta.changes!==1)return json({error:'密码正在更新，请稍后重试'},409);
   const revoke=()=>stmt(db,'DELETE FROM sf_sessions WHERE uid IN (SELECT uid FROM sf_email_identities WHERE subject=?)',verified.subject);
   await revoke().run();
   const changed=await providerAuth(config,'password',{password},fetch,verified.token);
   if(!changed.ok)return json({error:'密码更新失败，请稍后重新申请验证码'},400);
   await providerAuth(config,'logout',{},fetch,verified.token).catch(()=>{});
   await db.batch([revoke(),stmt(db,'UPDATE sf_email_epochs SET blocked_until=0 WHERE k=? AND generation=?',rateKey,generation)]);
   return response(json,{ok:true,message:'密码已更新，请重新登录'},200,cookie(req,'',0));
 }
 if(path!=='email-login'&&path!=='email-verify')return json({error:'操作无效'},404);
 if(path==='email-verify'&&env.SHOP_CUSTOMER_REGISTRATION==='off')return json({error:'注册暂未开放'},403);
 const epoch=await emailEpoch(db,rateKey);
  if(epoch.blocked)return json({error:'密码正在更新，请稍后重试'},409);
  const r=path==='email-login'?await providerAuth(config,'login',{email,password:authPassword(d)}):await providerAuth(config,'verify',{email,token:authCode(d),type:'email'});
 if(!r.ok)return r.status>=500?json({error:'认证服务暂不可用'},503):invalid();
 const verified=await verifiedProviderUser(config,r.data,email);if(!verified)return invalid();
 let u=await stmt(db,'SELECT u.id,u.nickname,u.key_hash FROM sf_email_identities e JOIN sf_users u ON u.id=e.uid WHERE e.subject=?',verified.subject).first();
 if(!u&&env.SHOP_CUSTOMER_REGISTRATION==='off')return json({error:'注册暂未开放'},403);
 if(!u){
  if(!await limit(db,'email-register:'+ip,5,86400)||!await limit(db,'email-register:global',100,86400))return json({error:'今日注册额度已满'},429);
  u=await emailIdentity(db,verified,d.ref);
 }
 if(!u)return json({error:'账号服务暂不可用'},503);
 const signed=await session(db,req,u.id,u.key_hash,epoch);
 if(!signed)return json({error:'会话创建失败，请重试'},409);
 return response(json,{user:{id:u.id,nickname:u.nickname,auth_method:'email'}},200,signed);
}


// Link only a provider identity already checked by verifiedProviderUser.
// The original uid remains unchanged. A single transactional batch invalidates
// the old credential and all old sessions, without merging unrelated accounts.
export async function linkLegacyIdentity(db,req,user,oldKey,verified,epoch=null){
 if(user?.auth_method!=='legacy'||!token(req)||typeof oldKey!=='string'||!/^sf_[a-f0-9]{64}$/.test(oldKey)||!verified||typeof verified.subject!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(verified.subject))return null;
 const uid=user.id,subject=verified.subject,oldHash=await digest(oldKey),newHash=await digest(randomHex()),currentHash=await digest(token(req)),value=randomHex(),nextHash=await digest(value),now=Math.floor(Date.now()/1000);
 const tasks=[
  stmt(db,'INSERT INTO sf_email_identities(subject,uid) SELECT ?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?) AND EXISTS(SELECT 1 FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?) AND NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=? OR uid=?)'+(epoch?epochGuard:'')+' ON CONFLICT DO NOTHING',subject,uid,uid,oldHash,uid,currentHash,now,subject,uid,...(epoch?[epoch.k,epoch.generation,now]:[])),
  stmt(db,'UPDATE sf_users SET key_hash=? WHERE id=? AND key_hash=? AND EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=? AND uid=?) AND EXISTS(SELECT 1 FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?)',newHash,uid,oldHash,subject,uid,uid,currentHash,now),
  stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?)',uid,uid,newHash),
  stmt(db,'INSERT INTO sf_sessions SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?)',nextHash,uid,now+SESSION_TTL,uid,newHash)
 ];
 const result=await db.batch(tasks);
 if(result[0].meta.changes!==1||result[1].meta.changes!==1||result[3].meta.changes!==1)return null;
 return {user:{id:uid,nickname:user.nickname,created:user.created,auth_method:'email'},cookie:cookie(req,value,SESSION_TTL)};
}
async function linkEmailFlow(req,env,db,user,path,d,json){
 const config=emailAuthConfig(env);
 if(!config||env.SHOP_CUSTOMER_REGISTRATION==='off')return json({error:'邮箱迁移服务暂未开放'},503);
 if(user.auth_method!=='legacy')return json({error:'此账号已使用邮箱登录'},409);
 const uid=user.id,ip=await opaqueIP(req,env.SHOP_PASSWORD),email=authEmail(d),oldKey=field(d,'access_key',67,67);
 if(!await limit(db,'email-link:'+uid,10,900)||!await limit(db,'email-link-ip:'+ip,20,900))return json({error:'尝试过多，请稍后再试'},429);
 const owner=await stmt(db,'SELECT id FROM sf_users WHERE id=? AND key_hash=? AND NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE uid=?)',uid,await digest(oldKey),uid).first();
 if(!owner||!/^sf_[a-f0-9]{64}$/.test(oldKey))return json({error:'原密钥不正确'},403);
 const rateKey=await digest('email-v2:'+env.SHOP_PASSWORD+':'+email);
 if(!await limit(db,'email-address:'+rateKey,10,900))return json({error:'尝试过多，请稍后再试'},429);
 if(path==='email-link-start'){
  if(d.agree!==true)return json({error:'请确认迁移说明'},400);
  const password=authPassword(d,true);
  if(!await limit(db,'email-send:'+ip,5,3600)||!await limit(db,'email-send-address:'+rateKey,3,3600))return json({error:'发送请求过多，请稍后再试'},429);
  const r=await providerAuth(config,'signup',{email,password,data:{nickname:user.nickname}});
  if(r.ok&&r.data?.access_token)return json({error:'邮箱确认配置异常，迁移暂不可用'},503);
  if(r.status===429)return json({error:'请求过多，请稍后再试'},429);
  if(!r.ok&&r.status>=500)return json({error:'邮件服务暂时不可用'},503);
  return json({accepted:true,message:'如果邮箱符合条件，请查收验证码；已验证的邮箱可使用密码继续迁移。'},202);
 }
 if(d.confirm!==true)return json({error:'请确认迁移并退出旧会话'},400);
 const epoch=await emailEpoch(db,rateKey);
  if(epoch.blocked)return json({error:'密码正在更新，请稍后重试'},409);
  const r=d.method==='password'?await providerAuth(config,'login',{email,password:authPassword(d)}):d.method==='code'?await providerAuth(config,'verify',{email,token:authCode(d),type:'email'}):null;
 if(!r||!r.ok)return json({error:'邮箱、密码或验证码无效，请检查后重试'},403);
 const verified=await verifiedProviderUser(config,r.data,email);
 if(!verified)return json({error:'邮箱尚未验证或认证失败'},403);
 const linked=await linkLegacyIdentity(db,req,user,oldKey,verified,epoch);
 if(!linked)return json({error:'无法关联：邮箱可能已有拾用账号，或旧会话已失效。未合并任何账号，请核对后重试。'},409);
 return response(json,{user:linked.user},200,linked.cookie);
}

export async function customer(req,env,{json,body}){
 const db=env.DB,path=new URL(req.url).pathname.replace('/api/customer/',''),method=req.method,emailOnly=env.SHOP_AUTH_MODE==='email-only';
 if(!db)return json({error:'用户数据库未配置'},503);
 if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'用户服务尚未开放'},503);
 try{
  await initCustomers(db);
  if(method==='GET'&&path==='catalog'){const u=await current(db,req,emailOnly);return json({products:await catalog(db,u),goods:await listGoods(db,u?.id),offers:await publicOffers(db,u?.id),topics:TOPICS,registered:!!u,registration_open:env.SHOP_CUSTOMER_REGISTRATION!=='off',auth_mode:emailOnly?'email-only':env.SHOP_AUTH_MODE==='email'?'email':'legacy',email_auth_ready:!!emailAuthConfig(env),checkout_configured:commerceConfigured(env)})}
  if(method==='POST'&&['email-register','email-login','email-verify','email-resend','email-recover','email-reset'].includes(path))return await emailFlow(req,env,db,path,await body(req),json);
  if(emailOnly&&method==='POST'&&['register','login','email-link-start','email-link','rotate-key','delete-account'].includes(path))return json({error:'请使用新版邮箱账号服务'},403);
   if(method==='POST'&&['register','login'].includes(path)){
   const d=await body(req),ip=await opaqueIP(req,env.SHOP_PASSWORD);
   if(!await limit(db,'auth:'+ip,20,900))return json({error:'尝试过多，请15分钟后重试'},429);
   if(path==='register'){
    if(env.SHOP_AUTH_MODE==='email')return json({error:'新账号请使用邮箱注册'},403);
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
   const keyHash=await digest(key),u=await stmt(db,'SELECT id,nickname FROM sf_users WHERE key_hash=? AND NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE uid=sf_users.id)',keyHash).first();
   if(!u)return json({error:'登录密钥无效'},401);
   const signed=await session(db,req,u.id,keyHash);if(!signed)return json({error:'密钥已变更，请重新登录'},409);
   return response(json,{user:u},200,signed);
  }
  const user=await current(db,req,emailOnly);
  if(!user)return json({error:'请先注册或登录'},401);
  const uid=user.id;
  if(method==='GET'&&path==='editorial-bookmarks')return editorialBookmarks(db,uid,path,method,null,json);
  if(method==='GET'&&path==='benefit-leads')return userContributions(db,uid,path,method,null,json);
  if(method==='GET'&&path==='support')return userSupport(db,uid,path,method,null,json);
  if(method==='GET'&&path==='personal-discovery')return userDiscovery(db,uid,path,method,null,json);
  if(method==='GET'&&path==='navigation'){const profile=await stmt(db,'SELECT avatar FROM sf_profiles WHERE uid=?',uid).first();let unread=null;try{unread=(await inboxSnapshot(db,uid)).unread}catch{}return json({nickname:user.nickname,avatar:profile?.avatar||'initial',unread})}
  if(method==='GET'&&path==='inbox')return userInbox(db,uid,path,method,null,json);
  if(method==='GET'&&path==='benefit-activity')return userBenefitActivity(db,uid,path,method,null,json);
  if(method==='GET'&&path==='benefit-bookmarks')return benefitBookmarks(db,uid,path,method,null,json);
  if(method==='GET'&&path==='orders')return customerCommerce(db,env,uid,path,method,null,json);
  if(method==='GET'&&path==='goods')return userGoods(db,uid,path,method,null,json);
  if(method==='GET'&&path==='library-history'){
   await initGoods(db);
   const rows=(await stmt(db,"SELECT g.id,g.title,c.claimed,g.version current_version,e.version,e.delivered FROM sf_goods_claims c JOIN sf_goods g ON g.id=c.gid LEFT JOIN sf_version_events e ON e.gid=c.gid AND e.uid=c.uid WHERE c.uid=? AND g.state='published' ORDER BY COALESCE(e.delivered,c.claimed) DESC LIMIT 100",uid).all()).results;
   return json({items:rows,limit:100,note:'获取内容记录，不代表设备已保存文件'});
  }
  if(method==='GET'&&path==='account-sessions'){
   const now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   const rows=(await stmt(db,'SELECT token_hash,expires FROM sf_sessions WHERE uid=? AND expires>? ORDER BY (token_hash=?) DESC,expires DESC,token_hash LIMIT 50',uid,now,sessionHash).all()).results;
   if(!rows.some(x=>x.token_hash===sessionHash))return json({error:'登录已失效'},401);
   const items=await Promise.all(rows.map(async x=>({id:await digest('sf-session-view-v1:'+x.token_hash),current:x.token_hash===sessionHash,expires:x.expires})));
   return json({items,limit:50});
  }
  if(method==='GET'&&path==='account-security'){
   const now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   const counts=await stmt(db,'SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN token_hash=? THEN 1 ELSE 0 END),0) current FROM sf_sessions WHERE uid=? AND expires>?',sessionHash,uid,now).first();
   if(!counts?.current)return json({error:'登录已失效'},401);
   return json({active_sessions:Number(counts.total),other_sessions:Math.max(0,Number(counts.total)-1),current:true});
  }
  if(method==='GET'&&path==='me'){
   const votes=(await stmt(db,'SELECT topic FROM sf_votes WHERE uid=?',uid).all()).results.map(x=>x.topic);
   const profile=await stmt(db,'SELECT avatar FROM sf_profiles WHERE uid=?',uid).first();
   return json({user:{...user,avatar:profile?.avatar||'initial'},votes});
  }
  if(method==='GET'&&path==='entries'){
   const pid=new URL(req.url).searchParams.get('product');await available(db,pid);
   return json((await stmt(db,'SELECT id,pid,label,note,status,planned,actual,created FROM sf_entries WHERE uid=? AND pid=? ORDER BY created DESC LIMIT 200',uid,pid).all()).results);
  }
  if(method!=='POST')return json({error:'Not found'},404);
  const d=await body(req);
  if(path==='email-link-start'||path==='email-link')return await linkEmailFlow(req,env,db,user,path,d,json);
  if(path==='logout'){
   await stmt(db,'DELETE FROM sf_sessions WHERE token_hash=?',await digest(token(req))).run();
   return response(json,{ok:true},200,cookie(req,'',0));
  }
  if(path==='logout-session'){
   if(d?.confirm!==true||typeof d.id!=='string'||!/^[a-f0-9]{64}$/.test(d.id))return json({error:'请确认要退出的会话'},400);
   if(!await limit(db,'account-settings:'+uid,20,3600))return json({error:'操作过多，请稍后再试'},429);
   const now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   const rows=(await stmt(db,'SELECT token_hash FROM sf_sessions WHERE uid=? AND expires>? ORDER BY (token_hash=?) DESC,expires DESC,token_hash LIMIT 50',uid,now,sessionHash).all()).results;
   if(!rows.some(x=>x.token_hash===sessionHash))return json({error:'登录已失效'},401);
   let target=null;for(const row of rows)if(await digest('sf-session-view-v1:'+row.token_hash)===d.id){target=row.token_hash;break}
   if(!target||target===sessionHash)return json({error:'该会话不可单独退出，请刷新列表'},409);
   const result=await db.batch([
    stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND token_hash=? AND token_hash<>? AND expires>? AND EXISTS(SELECT 1 FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?)',uid,target,sessionHash,now,uid,sessionHash,now),
    stmt(db,'SELECT COUNT(*) n FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?',uid,sessionHash,now)
   ]);
   if(Number(result[1].results?.[0]?.n)!==1)return json({error:'登录已失效'},401);
   if(!result[0].meta.changes)return json({error:'会话已变化，请刷新列表'},409);
   return json({ok:true});
  }
  if(path==='update-profile'||path==='logout-other-sessions'){
   if(!await limit(db,'account-settings:'+uid,20,3600))return json({error:'操作过多，请稍后再试'},429);
   const now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   if(path==='update-profile'){
    const nickname=field(d,'nickname',32).normalize('NFC');
    if(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(nickname))return json({error:'昵称不能包含控制字符'},400);
    const allowed=new Set(['initial','sky','leaf','sun','moon','spark','wave']);
    if(d.avatar!==undefined&&!allowed.has(d.avatar))return json({error:'头像样式无效'},400);
    const changes=[stmt(db,'UPDATE sf_users SET nickname=? WHERE id=? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?)',nickname,uid,sessionHash,uid,now)];
    if(d.avatar!==undefined)changes.push(stmt(db,'INSERT INTO sf_profiles SELECT ?,? WHERE EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?) ON CONFLICT(uid) DO UPDATE SET avatar=excluded.avatar',uid,d.avatar,sessionHash,uid,now));
    const result=await db.batch(changes);if(result[0].meta.changes!==1)return json({error:'登录已失效'},401);
    const profile=await stmt(db,'SELECT avatar FROM sf_profiles WHERE uid=?',uid).first();
    return json({user:{id:uid,nickname,created:user.created,auth_method:user.auth_method,avatar:profile?.avatar||'initial'}});
   }
   if(d.confirm!==true)return json({error:'请确认退出其他会话'},400);
   const results=await db.batch([
    stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND token_hash<>? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?)',uid,sessionHash,sessionHash,uid,now),
    stmt(db,'SELECT COUNT(*) n FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?',uid,sessionHash,now)
   ]);
   if(Number(results[1].results?.[0]?.n)!==1)return json({error:'登录已失效'},401);
   return json({ok:true,revoked:Number(results[0].meta.changes),current:true});
  }
  if(path==='rotate-key'){
   if(user.auth_method==='email')return json({error:'邮箱账号请通过密码找回流程修改密码'},403);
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
   if(user.auth_method==='email')return json({error:'邮箱账号注销流程尚未开放'},503);
   if(d.confirm!=='DELETE')return json({error:'需要明确确认删除'},400);
   const key=field(d,'access_key',67,67),u=await stmt(db,'SELECT id FROM sf_users WHERE id=? AND key_hash=?',uid,await digest(key)).first();
   if(!u)return json({error:'密钥不正确'},403);
   const removed=await stmt(db,'DELETE FROM sf_users WHERE id=? AND key_hash=?',uid,await digest(key)).run();if(!(removed.meta.changes>0))return json({error:'密钥已变更'},409);
   return response(json,{ok:true},200,cookie(req,'',0));
  }
  if(!await limit(db,'write:'+uid,100,3600))return json({error:'本小时操作次数达到上限'},429);
  if(path==='editorial-bookmarks'||path==='editorial-bookmarks-import')return editorialBookmarks(db,uid,path,method,d,json);
  if(['discovery-preferences','discovery-view','discovery-clear'].includes(path))return userDiscovery(db,uid,path,method,d,json);
  if(path==='inbox-preferences'||path==='inbox-read')return userInbox(db,uid,path,method,d,json);
  if(path==='benefit-progress'||path==='benefit-report')return userBenefitActivity(db,uid,path,method,d,json);
  if(['benefit-bookmarks','benefit-bookmarks-import','benefit-bookmarks-remove'].includes(path))return benefitBookmarks(db,uid,path,method,d,json);
  if(path==='editorial-feedback')return recordEditorialFeedback(db,uid,d,json);
  if(['benefit-lead-create','benefit-lead-withdraw'].includes(path))return userContributions(db,uid,path,method,d,json);
  if(['support-create','support-detail','support-reply','support-close'].includes(path))return userSupport(db,uid,path,method,d,json);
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
