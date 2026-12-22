// Customer identity is deliberately separate from the operator's SHOP_PASSWORD.
import {listGoods,userGoods,initGoods} from './goods.mjs';
import {attachExtraExperience} from './experience-enrichment.mjs';
import {attributionStatement} from './growth.mjs';
import {consentStatement} from './ai.mjs';
import {publicOffers,publicOfferPage,personalOrderCount,customerCommerce,commerceConfigured} from './commerce.mjs';
import {personalBenefits} from './benefits.mjs';
import {recordEditorialFeedback,editorialBookmarks} from './editorial.mjs';
const COOKIE='sf_user',SESSION_TTL=7*86400,enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const randomHex=(n=32)=>hex(crypto.getRandomValues(new Uint8Array(n)));
async function digest(s){return hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
export async function opaqueIP(req,secret){
  const ip=req.headers.get('CF-Connecting-IP')||'local';
  const k=await crypto.subtle.importKey('raw',enc.encode('rate-v1:'+secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',k,enc.encode(ip)));
}
export {cookie as customerSessionCookie};
function cookie(req,token,age){return COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(new URL(req.url).protocol==='https:'?'; Secure':'')}
function token(req){const a=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));return a.length===1&&/^[a-f0-9]{64}$/.test(a[0].slice(COOKIE.length+1))?a[0].slice(COOKIE.length+1):null}
function field(d,k,n,min=1){const v=d[k];if(typeof v!=='string'||v.trim().length<min||v.length>n)throw Error('字段无效：'+k);return v.trim()}
export function profileNickname(data){
 const nickname=field(data,'nickname',32).normalize('NFC');
 if(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(nickname))throw Error('昵称不能包含控制字符');
 return nickname;
}
const stmt=(db,s,...a)=>db.prepare(s).bind(...a);
export const PRODUCTS=[
 {id:'sidebudget',name:'副业成本预算表',category:'sidebudget',tag:'副业成本',description:'记录模型、服务器、软件等预算与实际支出，核对投入差额；不预测收益。',fields:['成本项目','费用说明'],kind:'money',free:true},
 {id:'sidecheck',name:'副业机会验证清单',category:'sidecheck',tag:'副业验证',description:'记录目标用户、需求证据、验证动作与实际结果，逐步判断机会是否值得继续。',fields:['验证事项','证据或结果'],statuses:['待验证','验证中','已有证据','暂停'],kind:'status',free:true},
 {id:'home',name:'收房整改清单',category:'home',tag:'新房交付',description:'按房间记录问题、整改状态和复验备注，生成可保存的个人清单。',fields:['房间或位置','问题描述','状态'],statuses:['待反馈','整改中','待复验','已关闭'],kind:'status',free:true},
 {id:'renovation',name:'装修预算差额表',category:'renovation',tag:'装修管理',description:'登记装修项目、约定金额与实际金额，计算预算差额，保留变更记录。',fields:['装修项目','备注','约定金额','实际金额'],kind:'money',free:true},
 {id:'career',name:'求职面试复盘表',category:'career',tag:'求职效率',description:'记录岗位、下一步与面试复盘，整理投递进度。',fields:['岗位','下一步或复盘','状态'],statuses:['待投递','已投递','面试中','已结束'],kind:'status',free:true,draft:true}
];
export const TOPICS=PRODUCTS.map(p=>({id:p.category,name:p.name}));
export async function initCustomers(db){
 const definitions=[
 'CREATE TABLE IF NOT EXISTS sf_users(id TEXT PRIMARY KEY, nickname TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_email_identities(subject TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE REFERENCES sf_users(id) ON DELETE CASCADE)',
 'CREATE TABLE IF NOT EXISTS sf_wechat_accounts(uid TEXT PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE, union_subject TEXT UNIQUE)',
 'CREATE TABLE IF NOT EXISTS sf_sessions(token_hash TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS sf_sessions_uid ON sf_sessions(uid)',
 'CREATE TABLE IF NOT EXISTS sf_email_epochs(k TEXT PRIMARY KEY, generation TEXT NOT NULL, blocked_until INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_email_deletions(subject_hash TEXT PRIMARY KEY, subject TEXT, uid TEXT, requested INTEGER NOT NULL, completed INTEGER)',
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
 const result=await db.batch([stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND expires<=?',uid,now),stmt(db,'INSERT INTO sf_sessions SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?) AND NOT EXISTS(SELECT 1 FROM sf_email_deletions WHERE uid=?)'+(epoch?epochGuard:''),...args,uid,...(epoch?[epoch.k,epoch.generation,now]:[]))]);
 return result[1].meta.changes===1?cookie(req,value,SESSION_TTL):null;
}
async function current(db,req,now=Math.floor(Date.now()/1000),sessionHash=null){
 const value=token(req);if(!value)return null;
 return stmt(db,`SELECT u.id,u.nickname,u.created,
  CASE WHEN e.uid IS NOT NULL THEN 'email' WHEN w.uid IS NOT NULL THEN 'wechat' ELSE 'legacy' END auth_method
  FROM sf_sessions s JOIN sf_users u ON u.id=s.uid LEFT JOIN sf_email_identities e ON e.uid=u.id
  LEFT JOIN sf_wechat_accounts w ON w.uid=u.id
  WHERE s.token_hash=? AND s.expires>? AND NOT EXISTS(SELECT 1 FROM sf_email_deletions d WHERE d.uid=u.id)`,
  sessionHash||await digest(value),now).first();
}
export async function currentCustomerSession(db,req,now){
 const value=token(req);if(!value)return null;
 const sessionHash=await digest(value);
 const user=await current(db,req,now,sessionHash);
 return user?{...user,sessionHash}:null;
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
 const [drafts,existing]=await Promise.all([
  db.prepare("SELECT pid FROM sf_drafts WHERE state='published'").all(),
  user?stmt(db,'SELECT pid,variant,claimed,helpful FROM sf_events WHERE uid=?',user.id).all():null
 ]);
 const published=new Set(drafts.results.map(r=>r.pid));
 const knownEvents=new Map((existing?.results||[]).map(row=>[row.pid,row]));
 return Promise.all(PRODUCTS.filter(p=>!p.draft||published.has(p.id)).map(async p=>{
  const e=user?knownEvents.get(p.id)||await event(db,user.id,p.id):null;
  return {...p,claimed:!!e?.claimed,helpful:e?.helpful??null,cta:p.id==='home'?(e?.variant?.endsWith('B')?'开始整理收房问题':'免费领取整改工具'):'免费使用'};
 }));
}
const response=(json,data,status=200,setCookie)=>{const r=json(data,status);if(setCookie)r.headers.set('Set-Cookie',setCookie);return r};

// V2 staged managed email authentication. Provider secrets stay server-side.
// The legacy mode remains the default for existing deployments until real SMTP and
// provider acceptance have passed. No credentials or provider access tokens are stored in D1.
export function emailAuthConfig(env){
 if(env.SHOP_AUTH_MODE!=='email'||env.SHOP_AUTH_SMTP_READY!=='1')return null;
 return emailProviderConfig(env);
}
function emailProviderConfig(env){
 const url=env.SHOP_AUTH_URL,key=env.SHOP_AUTH_PUBLIC_KEY;
 if(typeof url!=='string'||!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co\/?$/.test(url)||typeof key!=='string'||key.length<20||key.length>4096||/[\r\n]/.test(key))return null;
 return {origin:url.replace(/\/$/,''),key};
}
function authEmail(d){const email=field(d,'email',254).toLowerCase();if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))throw Error('字段无效：email');return email}
function authPassword(d,newPassword=false){const password=d.password;if(typeof password!=='string'||password.length>128||password.length<(newPassword?12:1))throw Error('字段无效：password');return password}
function authCode(d){const code=field(d,'code',10,6);if(!/^\d{6,10}$/.test(code))throw Error('字段无效：code');return code}
export async function providerAuth(config,operation,payload,fetcher=(...args)=>globalThis.fetch(...args),accessToken=null){
 const operations={signup:['POST','signup'],login:['POST','token?grant_type=password'],verify:['POST','verify'],recover:['POST','recover'],resend:['POST','resend'],user:['GET','user'],password:['PUT','user'],logout:['POST','logout?scope=global']};
 const spec=operations[operation];if(!spec||!config||!/^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(config.origin))throw Error('认证服务未配置');
 const headers={'apikey':config.key,'Accept':'application/json','Content-Type':'application/json'};
 if(accessToken){if(typeof accessToken!=='string'||accessToken.length>16384||/[\r\n]/.test(accessToken))throw Error('认证响应无效');headers.Authorization='Bearer '+accessToken}
 let result;
 try{result=await fetcher(config.origin+'/auth/v1/'+spec[1],{method:spec[0],headers,body:spec[0]==='GET'?undefined:JSON.stringify(payload||{}),redirect:'manual',signal:AbortSignal.timeout(12000)});
 }catch(e){return {ok:false,status:503,data:{error_code:e?.name==='TimeoutError'?'provider_timeout':'provider_unreachable'}}}
 if(result.status>=300&&result.status<400)return {ok:false,status:503,data:{error_code:'provider_redirect'}};
 let data={};if(result.status!==204){const raw=await result.text();if(raw.length>131072)return {ok:false,status:503,data:{error_code:'provider_invalid_response'}};try{data=JSON.parse(raw)}catch{return {ok:false,status:503,data:{error_code:'provider_invalid_response'}}}}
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
 const subjectHash=await digest(verified.subject);if(await stmt(db,'SELECT subject_hash FROM sf_email_deletions WHERE subject_hash=?',subjectHash).first())return null;
 const existing=await stmt(db,'SELECT u.id,u.nickname,u.key_hash FROM sf_email_identities e JOIN sf_users u ON u.id=e.uid WHERE e.subject=?',verified.subject).first();
 if(existing)return existing;
 const id=crypto.randomUUID(),now=Math.floor(Date.now()/1000),keyHash=await digest(randomHex()),nickname=verified.nickname||'外快用户';
 // Stable provider UUID only; never merge by unverified email or nickname.
 const attribution=await attributionStatement(db,id,ref,now);
 const tasks=[
  stmt(db,'INSERT INTO sf_users SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=?) AND NOT EXISTS(SELECT 1 FROM sf_email_deletions WHERE subject_hash=?)',id,nickname,keyHash,now,verified.subject,subjectHash),
  stmt(db,'INSERT INTO sf_email_identities SELECT ?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?) ON CONFLICT(subject) DO NOTHING',verified.subject,id,id,keyHash)
 ];
 // Attribution only for a newly created UID; keep the FK check inside the batch.
 if(attribution&&typeof ref==='string')tasks.push(stmt(db,'INSERT INTO sf_attribution SELECT ?,code,? FROM sf_campaigns WHERE code=? AND enabled=1 AND EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=? AND uid=?) ON CONFLICT(uid) DO NOTHING',id,now,ref,verified.subject,id));
 await db.batch(tasks);
 return stmt(db,'SELECT u.id,u.nickname,u.key_hash FROM sf_email_identities e JOIN sf_users u ON u.id=e.uid WHERE e.subject=?',verified.subject).first();
}
async function emailFlow(req,env,db,path,d,json,emailAcceptance=false){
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
  if(emailAcceptance&&!r.ok){const raw=r.data?.error_code||r.data?.code;const provider_code=typeof raw==='string'&&/^[a-z0-9_]{1,64}$/.test(raw)?raw:'provider_rejected';return json({error:'邮件请求未被认证服务接受，请核对邮件配置及限频。',provider_code},r.status===429?429:r.status>=500?503:400)}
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
 if(await stmt(db,'SELECT subject_hash FROM sf_email_deletions WHERE subject_hash=?',await digest(verified.subject)).first())return json({error:'此账号已申请注销，无法登录'},409);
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
 const uid=user.id,subject=verified.subject,subjectHash=await digest(verified.subject),oldHash=await digest(oldKey),newHash=await digest(randomHex()),currentHash=await digest(token(req)),value=randomHex(),nextHash=await digest(value),now=Math.floor(Date.now()/1000);
 const tasks=[
  stmt(db,'INSERT INTO sf_email_identities(subject,uid) SELECT ?,? WHERE EXISTS(SELECT 1 FROM sf_users WHERE id=? AND key_hash=?) AND EXISTS(SELECT 1 FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?) AND NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=? OR uid=?) AND NOT EXISTS(SELECT 1 FROM sf_email_deletions WHERE subject_hash=?)'+(epoch?epochGuard:'')+' ON CONFLICT DO NOTHING',subject,uid,uid,oldHash,uid,currentHash,now,subject,uid,subjectHash,...(epoch?[epoch.k,epoch.generation,now]:[])),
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
 if(!linked)return json({error:'无法关联：邮箱可能已有外快账号，或旧会话已失效。未合并任何账号，请核对后重试。'},409);
 return response(json,{user:linked.user},200,linked.cookie);
}


export function emailDeletionConfig(env){
 const config=emailProviderConfig(env),key=env.SHOP_AUTH_SERVICE_ROLE_KEY;
 if(!config||env.SHOP_AUTH_DELETE_READY!=='1'||typeof key!=='string'||key.length<40||key.length>4096||!/^[-_a-zA-Z0-9.]+$/.test(key))return null;
 // A dedicated server-only service-role JWT is required. The provider verifies its signature and scope.
 try{const role=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role;if(role!=='service_role')return null}catch{return null}
 return {...config,adminKey:key};
}
const subjectUUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function finishEmailDeletion(db,config,record,fetcher=fetch){
 if(!config||!subjectUUID.test(record.subject||'')||!subjectUUID.test(record.uid||'')||record.subject_hash!==await digest(record.subject))return false;
 // Only process a durable, password-confirmed request; retries must not accept an arbitrary subject.
 const pending=await stmt(db,'SELECT subject,uid FROM sf_email_deletions WHERE subject_hash=? AND completed IS NULL',record.subject_hash).first();
 if(!pending||pending.subject!==record.subject||pending.uid!==record.uid)return false;
 const r=await fetcher(config.origin+'/auth/v1/admin/users/'+encodeURIComponent(record.subject),{method:'DELETE',headers:{apikey:config.adminKey,Authorization:'Bearer '+config.adminKey,'Content-Type':'application/json'},body:JSON.stringify({should_soft_delete:false}),redirect:'manual',signal:AbortSignal.timeout(12000)});
 if(!r.ok){let e;try{e=await r.json()}catch{return false}if(r.status!==404||e?.error_code!=='user_not_found'&&e?.code!=='user_not_found')return false}
 const now=Math.floor(Date.now()/1000);
 await db.batch([
  stmt(db,'DELETE FROM sf_users WHERE id=? AND EXISTS(SELECT 1 FROM sf_email_identities WHERE uid=? AND subject=?) AND EXISTS(SELECT 1 FROM sf_email_deletions WHERE subject_hash=? AND uid=? AND completed IS NULL)',record.uid,record.uid,record.subject,record.subject_hash,record.uid),
  stmt(db,'UPDATE sf_email_deletions SET subject=NULL,uid=NULL,completed=? WHERE subject_hash=? AND NOT EXISTS(SELECT 1 FROM sf_users WHERE id=?)',now,record.subject_hash,record.uid)
 ]);
 const done=await stmt(db,'SELECT completed FROM sf_email_deletions WHERE subject_hash=?',record.subject_hash).first();return !!done?.completed;
}
export async function retryEmailDeletions(db,env,fetcher=fetch){
 const config=emailDeletionConfig(env);if(!config)return;
 await initCustomers(db);
 const rows=(await db.prepare('SELECT subject_hash,subject,uid FROM sf_email_deletions WHERE completed IS NULL ORDER BY requested LIMIT 5').all()).results;
 for(const record of rows)try{await finishEmailDeletion(db,config,record,fetcher)}catch{/* Keep the durable request for the next retry. No secrets in logs. */}
}
async function deleteEmailAccount(req,env,db,user,d,json){
 const config=emailDeletionConfig(env);if(!config)return json({error:'邮箱注销服务暂未配置，请联系平台处理'},503);
 if(d.confirm!=='DELETE')return json({error:'请明确确认注销'},400);
 if(!await limit(db,'email-delete:'+user.id,5,3600))return json({error:'尝试过多，请稍后重试'},429);
 const email=authEmail(d),password=authPassword(d),r=await providerAuth(config,'login',{email,password});
 if(!r.ok)return json({error:'邮箱或密码不正确，或认证服务暂不可用'},r.status>=500?503:403);
 const verified=await verifiedProviderUser(config,r.data,email);
 if(!verified)return json({error:'邮箱身份验证失败'},403);
 const uid=user.id,subject=verified.subject,subjectHash=await digest(subject),sessionHash=await digest(token(req)),now=Math.floor(Date.now()/1000);
 const result=await db.batch([
  stmt(db,'INSERT INTO sf_email_deletions SELECT ?,?,?,?,NULL WHERE EXISTS(SELECT 1 FROM sf_email_identities WHERE subject=? AND uid=?) AND EXISTS(SELECT 1 FROM sf_sessions WHERE uid=? AND token_hash=? AND expires>?) ON CONFLICT(subject_hash) DO NOTHING',subjectHash,subject,uid,now,subject,uid,uid,sessionHash,now),
  stmt(db,'DELETE FROM sf_sessions WHERE uid=? AND EXISTS(SELECT 1 FROM sf_email_deletions WHERE subject_hash=? AND uid=? AND completed IS NULL)',uid,subjectHash,uid)
 ]);
 if(result[0].meta.changes!==1)return json({error:'身份不匹配或注销已在处理'},403);
 // Revoke provider refresh sessions before hard deletion; local sessions are already revoked.
 await providerAuth(config,'logout',{},fetch,verified.token).catch(()=>{});
 let completed=false;try{completed=await finishEmailDeletion(db,config,{subject_hash:subjectHash,subject,uid})}catch{/* scheduled retry */}
 return response(json,{ok:true,completed,message:completed?'账号已注销':'注销申请已受理，账号已停用；认证服务与个人记录清理尚在处理。'},completed?200:202,cookie(req,'',0));
}

export async function customer(req,env,{json,body,emailAcceptanceOperation}){
 const emailAcceptance=!!emailAcceptanceOperation;
 const db=env.DB,path=emailAcceptanceOperation||new URL(req.url).pathname.replace('/api/customer/',''),method=req.method;
 let acceptanceStage='customer_database';
 if(!db)return json({error:'用户数据库未配置'},503);
 if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'用户服务尚未开放'},503);
 try{
  await initCustomers(db);
  const refreshed=env.SHOP_PUBLIC_REFRESH==='1';
  async function signedInUser(){
   const user=await current(db,req);
   return refreshed&&user?.auth_method==='legacy'?null:user;
  }
  if(method==='GET'&&path==='offers'){const u=await signedInUser();return publicOfferPage(db,u?.id,new URL(req.url).searchParams.get('offset'),json)}
  if(method==='GET'&&path==='catalog'){
   const u=await signedInUser(),includeIdentity=new URL(req.url).searchParams.get('identity')==='1';
   const hideCommerce=refreshed&&includeIdentity;
   const [products,goods,offers,order_count,voteRows]=await Promise.all([
    catalog(db,u),listGoods(db,u?.id),
    hideCommerce?[]:publicOffers(db,u?.id),hideCommerce?0:personalOrderCount(db,u?.id),
    includeIdentity&&u?stmt(db,'SELECT topic FROM sf_votes WHERE uid=?',u.id).all():null
   ]);
   return json({products,goods:await attachExtraExperience(db,goods,'material'),offers,order_count,topics:TOPICS,registered:!!u,registration_open:env.SHOP_CUSTOMER_REGISTRATION!=='off',auth_mode:env.SHOP_AUTH_MODE==='email'?'email':'legacy',email_auth_ready:!!emailAuthConfig(env),email_delete_ready:!!emailAuthConfig(env)&&!!emailDeletionConfig(env),checkout_configured:commerceConfigured(env),legacy_customer_disabled:refreshed,...(includeIdentity?{user:u,votes:voteRows?.results.map(x=>x.topic)||[]}:{})});
  }
  if(refreshed&&method==='POST'&&['register','login','rotate-key','email-link-start','email-link'].includes(path))return json({error:'请使用邮箱注册或登录'},403);
  if(method==='POST'&&['email-register','email-login','email-verify','email-resend','email-recover','email-reset'].includes(path)){
   acceptanceStage='request_body';
   const data=await body(req);
   acceptanceStage='email_flow';
   return await emailFlow(req,env,db,path,data,json,emailAcceptance);
  }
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
   const keyHash=await digest(key),u=await stmt(db,'SELECT id,nickname FROM sf_users WHERE key_hash=? AND NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE uid=sf_users.id) AND NOT EXISTS(SELECT 1 FROM sf_wechat_accounts WHERE uid=sf_users.id)',keyHash).first();
   if(!u)return json({error:'登录密钥无效'},401);
   const signed=await session(db,req,u.id,keyHash);if(!signed)return json({error:'密钥已变更，请重新登录'},409);
   return response(json,{user:u},200,signed);
  }
  const user=await signedInUser();
  if(!user)return json({error:'请先注册或登录'},401);
  const uid=user.id;
  if(method==='GET'&&path==='benefit-personal')return personalBenefits(db,uid,path,method,{include:new URL(req.url).searchParams.get('include')},json);
  if(method==='GET'&&path==='editorial-bookmarks')return editorialBookmarks(db,uid,path,method,null,json);
  if(method==='GET'&&path==='orders'){const p=new URL(req.url).searchParams;return customerCommerce(db,env,uid,path,method,{offset:p.get('offset'),id:p.get('id')},json)}
  if(method==='GET'&&path==='goods')return userGoods(db,uid,path,method,null,json,env);
  if(method==='GET'&&path==='library-history'){
   await initGoods(db);
   const rows=(await stmt(db,"SELECT g.id,g.title,c.claimed,g.version current_version,e.version,e.delivered FROM sf_goods_claims c JOIN sf_goods g ON g.id=c.gid LEFT JOIN sf_version_events e ON e.gid=c.gid AND e.uid=c.uid WHERE c.uid=? AND g.state IN ('published','withdrawn') ORDER BY COALESCE(e.delivered,c.claimed) DESC LIMIT 100",uid).all()).results;
   return json({items:rows,limit:100,note:'获取内容记录，不代表设备已保存文件'});
  }
  if(method==='GET'&&path==='account-security'){
   const now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   const counts=await stmt(db,'SELECT COUNT(*) total,COALESCE(SUM(CASE WHEN token_hash=? THEN 1 ELSE 0 END),0) current FROM sf_sessions WHERE uid=? AND expires>?',sessionHash,uid,now).first();
   if(!counts?.current)return json({error:'登录已失效'},401);
   return json({active_sessions:Number(counts.total),other_sessions:Math.max(0,Number(counts.total)-1),current:true});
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
  if(path==='email-link-start'||path==='email-link')return await linkEmailFlow(req,env,db,user,path,d,json);
  if(path==='logout'){
   await stmt(db,'DELETE FROM sf_sessions WHERE token_hash=?',await digest(token(req))).run();
   return response(json,{ok:true},200,cookie(req,'',0));
  }
  if(path==='update-profile'||path==='logout-other-sessions'){
   if(!await limit(db,'account-settings:'+uid,20,3600))return json({error:'操作过多，请稍后再试'},429);
   const now=Math.floor(Date.now()/1000),sessionHash=await digest(token(req));
   if(path==='update-profile'){
    const nickname=profileNickname(d);
    const changed=await stmt(db,'UPDATE sf_users SET nickname=? WHERE id=? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?)',nickname,uid,sessionHash,uid,now).run();
    if(changed.meta.changes!==1)return json({error:'登录已失效'},401);
    return json({user:{id:uid,nickname,created:user.created,auth_method:user.auth_method}});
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
   if(user.auth_method!=='legacy')return json({error:'此账号无需使用访问密钥'},403);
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
   if(emailAcceptance&&user.auth_method!=='email')return json({error:'请先登录邮箱测试账号'},403);
   if(user.auth_method==='wechat')return json({error:'请重新验证微信后注销账号'},403);
   if(user.auth_method==='email'){
    if(!emailAuthConfig(env))return json({error:'邮箱注销服务暂未配置，请联系平台处理'},503);
    return await deleteEmailAccount(req,env,db,user,d,json);
   }
   if(d.confirm!=='DELETE')return json({error:'需要明确确认删除'},400);
   const key=field(d,'access_key',67,67),u=await stmt(db,'SELECT id FROM sf_users WHERE id=? AND key_hash=?',uid,await digest(key)).first();
   if(!u)return json({error:'密钥不正确'},403);
   const removed=await stmt(db,'DELETE FROM sf_users WHERE id=? AND key_hash=?',uid,await digest(key)).run();if(!(removed.meta.changes>0))return json({error:'密钥已变更'},409);
   return response(json,{ok:true},200,cookie(req,'',0));
  }
  if(!await limit(db,'write:'+uid,100,3600))return json({error:'本小时操作次数达到上限'},429);
  if(path==='benefit-save'||path==='benefit-mark')return personalBenefits(db,uid,path,method,d,json);
  if(path==='editorial-bookmarks'||path==='editorial-bookmarks-import')return editorialBookmarks(db,uid,path,method,d,json);
  if(path==='editorial-feedback')return recordEditorialFeedback(db,uid,d,json);
  if(path.startsWith('order-'))return customerCommerce(db,env,uid,path,method,d,json);
  if(path.startsWith('goods-'))return userGoods(db,uid,path,method,d,json,env);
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
 }catch(e){
  const m=String(e.message||'');
  if(/^(字段无效|昵称不能包含控制字符|商品不存在|商品尚未开放|需求分类|反馈值|金额无效|状态无效|来源验证|JSON|请求过大)/.test(m))return json({error:m},400);
  if(emailAcceptance)return json({error:'邮箱验收请求暂时无法完成',provider_code:acceptanceStage},acceptanceStage==='request_body'?400:503);
  return json({error:'用户服务暂时不可用，请稍后重试'},400);
 }
}
