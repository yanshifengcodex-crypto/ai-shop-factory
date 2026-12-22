import {initCustomers,currentCustomerSession,customerSessionCookie,limit,opaqueIP,profileNickname} from './customer.mjs';
import {personalBenefits} from './benefits.mjs';
import {json,sameOrigin,security} from './http.mjs';
import {validPhoneCode,verifyWechatPhone} from './wechat-phone.mjs';

const q=(db,s,...a)=>db.prepare(s).bind(...a);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const now=()=>Math.floor(Date.now()/1000);
const TOKEN=/^[a-f0-9]{64}$/;
const APPID=/^wx[a-fA-F0-9]{16}$/;
const SECRET=/^[a-zA-Z0-9]{32,128}$/;
const NATIVE_SESSION_SECONDS=86400;
const WEB_SESSION_SECONDS=7*86400;
const OAUTH_SECONDS=300;
const OAUTH_COOKIE='__Host-sf_wx_oauth';
const WEB_CALLBACK='/api/wechat/web-callback';
export const WECHAT_AUTH_REVISION=10;

const configured=env=>typeof env.SHOP_PASSWORD==='string'&&env.SHOP_PASSWORD.length>=16;
export const wechatReady=env=>configured(env)&&env.SHOP_WECHAT_ENABLED==='1'&&
 APPID.test(env.SHOP_WECHAT_APPID||'')&&SECRET.test(env.SHOP_WECHAT_SECRET||'');
const phoneReady=env=>env.SHOP_WECHAT_PHONE_ENABLED==='1'&&wechatReady(env);
function webConfig(env){
 const {SHOP_WECHAT_WEB_APPID:appid,SHOP_WECHAT_WEB_SECRET:secret,SHOP_WECHAT_WEB_ORIGIN:origin}=env;
 if(!configured(env)||!APPID.test(appid||'')||appid===env.SHOP_WECHAT_APPID||!SECRET.test(secret||''))return null;
 if(typeof origin!=='string'||!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(origin))return null;
 return {appid,secret,origin};
}

export async function initWechat(db){
 await initCustomers(db);
 await db.batch([
  // The prior mini-program mapping is read during login so it can keep its original UID.
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_identities(subject TEXT PRIMARY KEY,uid TEXT NOT NULL UNIQUE REFERENCES sf_users(id) ON DELETE CASCADE,created INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_provider_identities(subject TEXT PRIMARY KEY,appid TEXT NOT NULL,uid TEXT NOT NULL REFERENCES sf_wechat_accounts(uid) ON DELETE CASCADE,UNIQUE(appid,uid))'),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_wechat_provider_uid ON sf_wechat_provider_identities(uid)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_native_sessions(bearer_hash TEXT PRIMARY KEY,anchor_hash TEXT NOT NULL UNIQUE REFERENCES sf_sessions(token_hash) ON DELETE CASCADE,subject TEXT NOT NULL REFERENCES sf_wechat_provider_identities(subject) ON DELETE CASCADE)'),
  db.prepare("CREATE TABLE IF NOT EXISTS sf_wechat_oauth_states(state_hash TEXT PRIMARY KEY,browser_hash TEXT NOT NULL,expires INTEGER NOT NULL,next_url TEXT NOT NULL,delete_anchor TEXT REFERENCES sf_sessions(token_hash) ON DELETE CASCADE)"),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_wechat_oauth_expiry ON sf_wechat_oauth_states(expires)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_verified_phones(uid TEXT PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE, last4 TEXT NOT NULL, verified_at INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_phone_attempts(code_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)'),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_wechat_phone_attempt_expiry ON sf_wechat_phone_attempts(expires)')
 ]);
}
export async function pruneWechatState(db,env,t=now()){
 if(!webConfig(env)&&!wechatReady(env))return;
 await initWechat(db);
 await db.batch([
  q(db,'DELETE FROM sf_wechat_oauth_states WHERE expires<=?',t),
  q(db,'DELETE FROM sf_wechat_phone_attempts WHERE expires<=?',t)
 ]);
}

const fetchWechat=(url,options)=>globalThis.fetch(url,options);
const exchangeFailures={
 'credential-rejected':{status:401,error:'微信登录凭证已失效，请重试。'},
 'provider-rate-limited':{status:429,error:'微信登录请求过多，请稍后重试。'},
 'provider-configuration':{status:503,error:'微信登录服务配置异常，请稍后再试。'},
 'provider-unavailable':{status:503,error:'微信登录服务暂时不可用，请稍后重试。'},
 'provider-connection-failed':{status:503,error:'暂时无法连接微信登录服务，请稍后重试。'},
 'provider-response-error':{status:503,error:'微信登录服务响应异常，请稍后重试。'},
 'provider-redirect':{status:503,error:'微信登录服务响应异常，请稍后重试。'}
};
export async function exchangeWechatCode(env,code,fetcher=fetchWechat){
 if(!wechatReady(env))return {failure:'provider-configuration'};
 return exchangeCode({appid:env.SHOP_WECHAT_APPID,secret:env.SHOP_WECHAT_SECRET},code,false,fetcher);
}
async function exchangeCode(config,code,web,fetcher){
 if(typeof code!=='string'||!/^[A-Za-z0-9_-]{8,256}$/.test(code))return {failure:'credential-rejected'};
 const u=new URL(web?'https://api.weixin.qq.com/sns/oauth2/access_token':'https://api.weixin.qq.com/sns/jscode2session');
 u.searchParams.set('appid',config.appid);
 u.searchParams.set('secret',config.secret);
 u.searchParams.set(web?'code':'js_code',code);
 u.searchParams.set('grant_type','authorization_code');

 let response;
 try{
  response=await fetcher(u.href,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});
 }catch(error){
  // Exceptions may contain the complete upstream URL, including credentials.
  // Match a known condition without writing the exception or its URL to logs.
  const message=String(error?.message||'');
  if(/illegal invocation/i.test(message)){
   console.warn('wechat upstream connection: invalid runtime invocation');
   return {failure:'provider-configuration'};
  }
  if(error?.name==='TimeoutError'||error?.name==='AbortError'){
   console.warn('wechat upstream connection: timeout');
   return {failure:'provider-unavailable'};
  }
  const cause=/\b(dns|enotfound|eai_again|resolve hostname)\b/i.test(message)?'dns'
   :/\b(tls|ssl|certificate|handshake)\b/i.test(message)?'tls'
   :/\b(econnreset|connection reset|network connection lost|socket hang up)\b/i.test(message)?'reset'
   :/\b(econnrefused|connection refused)\b/i.test(message)?'refused'
   :/AbortSignal[.]timeout is not a function/i.test(message)?'runtime-timeout-api'
   :'other';
  console.warn('wechat upstream connection:',cause);
  return {failure:'provider-connection-failed',connection:cause};
 }
 if(response.status>=300&&response.status<400)return {failure:'provider-redirect'};
 if(response.status===429)return {failure:'provider-rate-limited'};
 if(!response.ok){
  console.warn('wechat upstream HTTP failure',response.status);
  return {failure:'provider-response-error'};
 }
 let d;
 try{
  const raw=await response.text();
  if(raw.length>8192)return {failure:'provider-response-error'};
  d=JSON.parse(raw);
 }catch{return {failure:'provider-response-error'}}
 if([40029,40163,42003].includes(d?.errcode))return {failure:'credential-rejected'};
 if(d?.errcode===45011)return {failure:'provider-rate-limited'};
 if([40013,40125,40164,41002,41004].includes(d?.errcode))return {failure:'provider-configuration'};
 if(d?.errcode===-1)return {failure:'provider-unavailable'};
 if(d?.errcode||typeof d?.openid!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(d.openid)){
  if(Number.isSafeInteger(d?.errcode))console.warn('wechat upstream rejection code',d.errcode);
  return {failure:'provider-response-error'};
 }
 const subject=await hash('waikuai-wechat-v1:'+config.appid+':'+d.openid);
 const union=typeof d.unionid==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(d.unionid)?d.unionid:null;
 // Only verified responses from the configured Open Platform apps supply this identifier.
 return {subject,unionSubject:union?await hash('waikuai-wechat-union-v1:'+union):null};
}
async function readBody(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||'')||Number(req.headers.get('Content-Length')||0)>2048)throw Error('invalid-body');
 const raw=await req.text();if(raw.length>2048)throw Error('invalid-body');const d=JSON.parse(raw);
 if(!d||typeof d!=='object'||Array.isArray(d))throw Error('invalid-body');return d;
}
const permitted=(d,keys)=>Object.keys(d).length===keys.length&&keys.every(k=>Object.hasOwn(d,k));

const liveUser='NOT EXISTS(SELECT 1 FROM sf_email_deletions d WHERE d.uid=u.id)';
const authMethod="CASE WHEN EXISTS(SELECT 1 FROM sf_email_identities e WHERE e.uid=u.id) THEN 'email' ELSE 'wechat' END AS auth_method";
const identityMatch=`
 WITH matches AS (
  SELECT (SELECT uid FROM sf_wechat_provider_identities WHERE subject=? AND appid=?) AS provider,
         (SELECT uid FROM sf_wechat_identities WHERE subject=?) AS legacy,
         (SELECT uid FROM sf_wechat_accounts WHERE union_subject=?) AS shared
 ), target AS (
  SELECT COALESCE(provider,legacy,shared,?) AS uid
  FROM matches
  WHERE (provider IS NULL OR legacy IS NULL OR provider=legacy)
    AND (provider IS NULL OR shared IS NULL OR provider=shared)
    AND (legacy IS NULL OR shared IS NULL OR legacy=shared)
 )
`;

async function resolveIdentity(db,appid,identity,web,t){
 const {subject,unionSubject}=identity;
 const newUid=crypto.randomUUID();
 const legacy=web?null:subject;
 const proposed=web&&!unionSubject?null:newUid;
 const match=[subject,appid,legacy,unionSubject,proposed];
 const [, , , found]=await db.batch([
  // All match reads and writes are in one D1 transaction, including simultaneous first logins.
  q(db,`INSERT INTO sf_users(id,nickname,key_hash,created)
   SELECT ?,'微信用户',?,? WHERE ? IS NOT NULL
     AND NOT EXISTS(SELECT 1 FROM sf_wechat_provider_identities WHERE subject=?)
     AND NOT EXISTS(SELECT 1 FROM sf_wechat_identities WHERE subject=?)
     AND NOT EXISTS(SELECT 1 FROM sf_wechat_accounts WHERE union_subject=?)`,
   newUid,await hash(random(32)),t,proposed,subject,legacy,unionSubject),
  q(db,`${identityMatch}
   INSERT INTO sf_wechat_accounts(uid,union_subject)
   SELECT u.id,? FROM target JOIN sf_users u ON u.id=target.uid WHERE ${liveUser}
   ON CONFLICT(uid) DO UPDATE SET union_subject=COALESCE(sf_wechat_accounts.union_subject,excluded.union_subject)
   WHERE sf_wechat_accounts.union_subject IS NULL`,...match,unionSubject),
  q(db,`${identityMatch}
   INSERT INTO sf_wechat_provider_identities(subject,appid,uid)
   SELECT ?,?,u.id FROM target JOIN sf_users u ON u.id=target.uid JOIN sf_wechat_accounts a ON a.uid=u.id
   WHERE ${liveUser} AND (? IS NULL OR a.union_subject=?) ON CONFLICT DO NOTHING`,
   ...match,subject,appid,unionSubject,unionSubject),
  q(db,`SELECT u.id,u.nickname,${authMethod} FROM sf_users u
   JOIN sf_wechat_provider_identities p ON p.uid=u.id JOIN sf_wechat_accounts a ON a.uid=u.id
   WHERE p.subject=? AND p.appid=? AND ${liveUser} AND (? IS NULL OR a.union_subject=?)
     AND u.id=(${identityMatch} SELECT uid FROM target)`,subject,appid,unionSubject,unionSubject,...match)
 ]);
 return found.results[0]||null;
}

async function issueNative(db,user,subject,t){
 const bearer=random(32),anchor=await hash(random(32));
 const [,issued]=await db.batch([
  q(db,`INSERT INTO sf_sessions(token_hash,uid,expires)
   SELECT ?,u.id,? FROM sf_users u JOIN sf_wechat_provider_identities p ON p.uid=u.id
   WHERE u.id=? AND p.subject=? AND ${liveUser}`,anchor,t+NATIVE_SESSION_SECONDS,user.id,subject),
  q(db,`INSERT INTO sf_wechat_native_sessions(bearer_hash,anchor_hash,subject)
   SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=?)`,await hash(bearer),anchor,subject,anchor)
 ]);
 return issued.meta.changes===1?bearer:null;
}
async function nativeUser(db,req,t){
 const m=(req.headers.get('Authorization')||'').match(/^Bearer ([a-f0-9]{64})$/);
 if(!m)return null;
 return q(db,`SELECT u.id,u.nickname,${authMethod},s.token_hash AS anchor,sn.subject
  FROM sf_wechat_native_sessions sn JOIN sf_sessions s ON sn.anchor_hash=s.token_hash
  JOIN sf_wechat_provider_identities p ON p.subject=sn.subject AND p.uid=s.uid JOIN sf_users u ON u.id=p.uid
  WHERE sn.bearer_hash=? AND s.expires>? AND ${liveUser}`,await hash(m[1]),t).first();
}
async function deleteStandaloneAccount(db,subject,anchor,t){
 const r=await q(db,`DELETE FROM sf_users WHERE id=(
  SELECT s.uid FROM sf_sessions s JOIN sf_wechat_provider_identities p ON p.uid=s.uid
  WHERE s.token_hash=? AND s.expires>? AND p.subject=?
 ) AND NOT EXISTS(SELECT 1 FROM sf_email_identities WHERE uid=sf_users.id)`,anchor,t,subject).run();
 return r.meta.changes===1;
}
const failureReply=({failure,connection})=>{
 const {error,status}=exchangeFailures[failure];
 return json({error,state:failure,...(connection?{connection}:{})},status);
};

function oauthCookie(value,age){
 return OAUTH_COOKIE+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;
}
function readOAuthCookie(req){
 const values=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(OAUTH_COOKIE+'='));
 const value=values.length===1?values[0].slice(OAUTH_COOKIE.length+1):'';
 return TOKEN.test(value)?value:null;
}
function redirect(location,status=303){
 return new Response(null,{status,headers:{...security,Location:location,'Referrer-Policy':'no-referrer'}});
}
function safeNext(raw,origin){
 if(raw?.length>1024||!/^\/(?![\/\\])/.test(raw||'')||/[\\\u0000-\u0020\u007f]/.test(raw))return '/account#my';
 const next=new URL(raw,origin);
 if(next.origin!==origin||next.pathname.startsWith('//')||/^\/(?:api(?:\/|$)|wechat-connect(?:\/|$))/.test(next.pathname))return '/account#my';
 next.searchParams.delete('wechat_error');
 return next.pathname+next.search+next.hash;
}
function finishOAuth(next,origin,error){
 const dest=new URL(next,origin);
 if(error)dest.searchParams.set('wechat_error',error);
 const result=redirect(dest.pathname+dest.search+dest.hash);
 result.headers.append('Set-Cookie',oauthCookie('',0));
 return result;
}
async function startOAuth(db,req,url,config,t){
 const intent=url.searchParams.get('intent');
 if(intent!==null&&intent!=='delete')return json({error:'不支持的微信授权操作'},400);
 if(!sameOrigin(req))return json({error:'请从外快网站发起微信授权'},403);
 const current=await currentCustomerSession(db,req,t);
 if(intent==='delete'&&current?.auth_method!=='wechat')return json({error:'请先登录微信账号，再确认注销'},403);
 if(intent===null&&current)return redirect('/account#my');
 const state=random(32),browser=random(32);
 await db.batch([
  q(db,'DELETE FROM sf_wechat_oauth_states WHERE expires<=?',t),
  q(db,'INSERT INTO sf_wechat_oauth_states(state_hash,browser_hash,expires,next_url,delete_anchor) VALUES(?,?,?,?,?)',
   await hash(state),await hash(browser),t+OAUTH_SECONDS,safeNext(url.searchParams.get('next'),config.origin),intent==='delete'?current.sessionHash:null)
 ]);
 const target=new URL('https://open.weixin.qq.com/connect/qrconnect');
 target.search=new URLSearchParams({
  appid:config.appid,redirect_uri:config.origin+WEB_CALLBACK,response_type:'code',scope:'snsapi_login',state
 });
 target.hash='wechat_redirect';
 const result=redirect(target.href,302);
 result.headers.set('Set-Cookie',oauthCookie(browser,OAUTH_SECONDS));
 return result;
}
async function completeOAuth(db,req,url,config,fetcher,t){
 const state=url.searchParams.get('state'),browser=readOAuthCookie(req);
 if(!TOKEN.test(state||'')||!browser)return json({error:'微信授权已失效，请回到外快网站重新发起'},400);
 const stateHash=await hash(state),browserHash=await hash(browser);
 const match='WHERE state_hash=? AND browser_hash=? AND expires>?';
 const [pending,removed]=await db.batch([
  q(db,'SELECT next_url,delete_anchor FROM sf_wechat_oauth_states '+match,stateHash,browserHash,t),
  q(db,'DELETE FROM sf_wechat_oauth_states '+match,stateHash,browserHash,t)
 ]);
 const attempt=removed.meta.changes===1?pending.results[0]:null;
 if(!attempt)return json({error:'微信授权已失效，请回到外快网站重新发起'},400);
 const finish=error=>finishOAuth(attempt.next_url,config.origin,error);
 const code=url.searchParams.get('code');
 if(!code)return finish('cancelled');
 const identity=await exchangeCode(config,code,true,fetcher);
 if(identity.failure)return finish(identity.failure==='credential-rejected'?'session':'unavailable');
 if(attempt.delete_anchor){
  const deleted=await deleteStandaloneAccount(db,identity.subject,attempt.delete_anchor,t);
  const result=finish(deleted?null:'session');
  if(deleted)result.headers.append('Set-Cookie',customerSessionCookie(req,'',0));
  return result;
 }
 const user=await resolveIdentity(db,config.appid,identity,true,t);
 if(!user)return finish('identity');
 // The browser receives a first-party session cookie. The provider token is never retained.
 const value=random(32);
 const issued=await q(db,`INSERT INTO sf_sessions(token_hash,uid,expires)
  SELECT ?,u.id,? FROM sf_users u JOIN sf_wechat_provider_identities p ON p.uid=u.id
  WHERE u.id=? AND p.subject=? AND ${liveUser}`,await hash(value),t+WEB_SESSION_SECONDS,user.id,identity.subject).run();
 if(issued.meta.changes!==1)return finish('session');
 const result=finish(null);
 result.headers.append('Set-Cookie',customerSessionCookie(req,value,WEB_SESSION_SECONDS));
 return result;
}

async function nativeProfile(db,user,env){
 const {id,nickname,auth_method}=user;
 const phone_enabled=phoneReady(env);
 if(!phone_enabled)return {id,nickname,auth_method,phone_enabled:false,phone_last4:null};
 const phone=await q(db,'SELECT last4 FROM sf_wechat_verified_phones WHERE uid=?',id).first();
 return {id,nickname,auth_method,phone_enabled:true,phone_last4:phone?.last4||null};
}
const phoneSessionGuard=`EXISTS(SELECT 1 FROM sf_sessions s WHERE s.token_hash=? AND s.uid=? AND s.expires>?)
 AND NOT EXISTS(SELECT 1 FROM sf_email_deletions WHERE uid=?)`;
async function verifyPhone(req,env,user,fetcher,t){
 if(!phoneReady(env))return json({error:'微信手机号验证暂未开放'},503);
 const db=env.DB,d=await readBody(req);
 if(!permitted(d,['code'])||!validPhoneCode(d.code))return json({error:'请重新授权微信手机号'},400);
 if(!await limit(db,'wechat-phone:'+user.id,5,900,t)||!await limit(db,'wechat-phone:daily',100,86400,t))
  return json({error:'申请次数过多，请稍后重试'},429);

 const started=performance.now();
 const codeHash=await hash('waikuai-wechat-phone-v1:'+env.SHOP_WECHAT_APPID+':'+d.code);
 const [,reserved]=await db.batch([
  q(db,'DELETE FROM sf_wechat_phone_attempts WHERE expires<=?',t),
  q(db,`INSERT INTO sf_wechat_phone_attempts(code_hash,expires)
   SELECT ?,? WHERE ${phoneSessionGuard} ON CONFLICT(code_hash) DO NOTHING`,codeHash,t+600,user.anchor,user.id,t,user.id)
 ]);
 if(reserved.meta.changes!==1)return json({error:'授权凭证已处理，请重新授权'},409);
 const result=await verifyWechatPhone(fetcher,{appid:env.SHOP_WECHAT_APPID,secret:env.SHOP_WECHAT_SECRET},d.code);
 if(result.failure==='credential')return json({error:'微信手机号凭证已失效，请重新授权'},422);
 if(result.failure==='rate')return json({error:'微信手机号验证次数受限，请稍后重试'},429);
 if(result.failure)return json({error:'微信手机号验证暂不可用，请稍后重试'},503);

 const verifiedAt=t+Math.floor((performance.now()-started)/1000);
 const saved=await q(db,`INSERT INTO sf_wechat_verified_phones(uid,last4,verified_at)
  SELECT ?,?,? WHERE ${phoneSessionGuard} ON CONFLICT(uid) DO UPDATE SET last4=excluded.last4,verified_at=excluded.verified_at`,
  user.id,result.last4,verifiedAt,user.anchor,user.id,verifiedAt,user.id).run();
 if(saved.meta.changes!==1)return json({error:'微信会话已失效'},401);
 return json({phone_last4:result.last4});
}

const operations={status:'GET',login:'POST',me:'GET',logout:'POST',delete:'POST','update-profile':'POST','verify-phone':'POST',
 'benefit-personal':'GET','benefit-save':'POST','web-start':'GET','web-callback':'GET'};
export async function wechatRoute(req,env,path,fetcher=fetchWechat,t=now()){
 if(!path.startsWith('/api/wechat/'))return null;
 const op=path.slice('/api/wechat/'.length),method=req.method;
 if(!Object.hasOwn(operations,op))return json({error:'操作不存在'},404);
 if(method!==operations[op])return json({error:'操作不支持'},405);
 const url=new URL(req.url),config=webConfig(env),db=env.DB;
 const native=!!db&&wechatReady(env);
 const web=!!db&&config?.origin===url.origin;
 if(op==='status')return json({enabled:native,registration:native,web_login:web,phone_enabled:native&&phoneReady(env),revision:WECHAT_AUTH_REVISION});
 const browser=op==='web-start'||op==='web-callback';
 if(browser?!web:!native)return json({error:'微信账户服务暂未开放'},503);
 try{
  await initWechat(db);
  if(op==='web-callback')return await completeOAuth(db,req,url,config,fetcher,t);
  if(op==='web-start'||op==='login'||op==='delete'){
   const ip=await opaqueIP(req,env.SHOP_PASSWORD);
   if(!await limit(db,'wechat-'+op+':'+ip,20,900,t)||!await limit(db,'wechat-'+op+':global',500,900,t))return json({error:'尝试过多'},429);
  }
  if(op==='web-start')return await startOAuth(db,req,url,config,t);
  if(op==='login'){
   const d=await readBody(req);
   if(!permitted(d,['code','consent'])||d.consent!==true)return json({error:'请先确认微信身份处理说明'},400);
   const identity=await exchangeWechatCode(env,d.code,fetcher);
   if(identity.failure)return failureReply(identity);
   const user=await resolveIdentity(db,env.SHOP_WECHAT_APPID,identity,false,t);
   if(!user)return json({error:'微信身份无法关联，请联系外快处理',state:'identity-conflict'},409);
   const bearer=await issueNative(db,user,identity.subject,t);
   return bearer?json({state:'signed-in',token:bearer,expires:t+NATIVE_SESSION_SECONDS,user:await nativeProfile(db,user,env)}):json({error:'账户暂不可用'},403);
  }
  const user=await nativeUser(db,req,t);
  if(!user)return json({error:'微信会话无效'},401);
  if(op==='me')return json({user:await nativeProfile(db,user,env)});
  if(op==='verify-phone')return await verifyPhone(req,env,user,fetcher,t);
  if(op==='update-profile'){
   const d=await readBody(req);
   if(!permitted(d,['nickname']))return json({error:'请填写昵称'},400);
   let nickname;
   try{nickname=profileNickname(d)}catch(error){return json({error:error.message},400)}
   if(!await limit(db,'account-settings:'+user.id,20,3600,t))return json({error:'操作过多，请稍后再试'},429);
   const changed=await q(db,`UPDATE sf_users SET nickname=? WHERE id=? AND EXISTS(
    SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?
   ) AND NOT EXISTS(SELECT 1 FROM sf_email_deletions WHERE uid=sf_users.id)`,nickname,user.id,user.anchor,user.id,t).run();
   if(changed.meta.changes!==1)return json({error:'微信会话无效'},401);
   return json({user:await nativeProfile(db,{...user,nickname},env)});
  }
  if(op==='logout'){
   await q(db,'DELETE FROM sf_sessions WHERE token_hash=?',user.anchor).run();
   return json({ok:true});
  }
  if(op==='delete'){
   if(user.auth_method==='email')return json({error:'请在外快网站通过邮箱账号注销'},403);
   const d=await readBody(req);
   if(!permitted(d,['code','confirm'])||d.confirm!==true)return json({error:'请明确确认注销账号'},400);
   const identity=await exchangeWechatCode(env,d.code,fetcher);
   if(identity.failure)return failureReply(identity);
   if(identity.subject!==user.subject||!await deleteStandaloneAccount(db,user.subject,user.anchor,t))return json({error:'微信账号与当前会话不匹配'},403);
   return json({ok:true});
  }
  if(op==='benefit-personal')return await personalBenefits(db,user.id,op,method,{include:'1'},json,t);
  if(!await limit(db,'wechat-save:'+user.id,100,3600,t))return json({error:'操作过多'},429);
  const d=await readBody(req);
  if(!permitted(d,['id','enabled']))return json({error:'请求无效'},400);
  return await personalBenefits(db,user.id,op,method,d,json,t);
 }catch(error){
  if(error?.message==='invalid-body'||error instanceof SyntaxError)return json({error:'微信账户请求无效'},400);
  console.error('wechat account operation failed',op);
  return json({error:'微信账户服务暂时不可用，请稍后重试'},503);
 }
}
