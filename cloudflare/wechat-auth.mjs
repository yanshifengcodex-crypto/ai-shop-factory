// Staged native account channel. No automatic registration or email/nickname matching.
import {initCustomers,currentEmailCustomer,customerSessionCookie,limit,opaqueIP} from './customer.mjs';
import {personalBenefits} from './benefits.mjs';
import {json,sameOrigin} from './http.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const now=()=>Math.floor(Date.now()/1000);
const TOKEN=/^[a-f0-9]{64}$/;
const PAIR=/^[a-f0-9]{32}$/;
const SESSION_SECONDS=86400;
const PAIR_SECONDS=300;
const BROWSER_COOKIE='sf_wx_browser';
const WEB_CODE=/^[a-f0-9]{12}$/;
const browserCookie=(req,value,age)=>BROWSER_COOKIE+'='+value+'; Path=/api/wechat/; HttpOnly; SameSite=Strict; Max-Age='+age+(new URL(req.url).protocol==='https:'?'; Secure':'');
export function wechatReady(env){
 return env.SHOP_WECHAT_ENABLED==='1'&&/^wx[a-fA-F0-9]{16}$/.test(env.SHOP_WECHAT_APPID||'')&&/^[a-zA-Z0-9]{32,128}$/.test(env.SHOP_WECHAT_SECRET||'')&&typeof env.SHOP_PASSWORD==='string'&&env.SHOP_PASSWORD.length>=16;
}
export async function initWechat(db){
 await initCustomers(db);
 await db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_identities(subject TEXT PRIMARY KEY,uid TEXT NOT NULL UNIQUE REFERENCES sf_users(id) ON DELETE CASCADE,created INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_pairs(code_hash TEXT PRIMARY KEY,subject TEXT NOT NULL,expires INTEGER NOT NULL)'),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_wechat_pairs_expiry ON sf_wechat_pairs(expires)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_sessions(bearer_hash TEXT PRIMARY KEY,anchor_hash TEXT NOT NULL UNIQUE REFERENCES sf_sessions(token_hash) ON DELETE CASCADE,subject TEXT NOT NULL REFERENCES sf_wechat_identities(subject) ON DELETE CASCADE)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_web_challenges(code_hash TEXT PRIMARY KEY,browser_hash TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL,approval_anchor TEXT REFERENCES sf_sessions(token_hash) ON DELETE CASCADE)'),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_wechat_web_challenges_expiry ON sf_wechat_web_challenges(expires)'),
  db.prepare('CREATE TABLE IF NOT EXISTS sf_wechat_web_sessions(anchor_hash TEXT PRIMARY KEY REFERENCES sf_sessions(token_hash) ON DELETE CASCADE,subject TEXT NOT NULL REFERENCES sf_wechat_identities(subject) ON DELETE CASCADE)'),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_wechat_web_sessions_subject ON sf_wechat_web_sessions(subject)')
 ]);
}
export async function pruneWechatPairs(db,env,t=now()){
 if(!wechatReady(env))return;
 await initWechat(db);
 await db.batch([q(db,'DELETE FROM sf_wechat_pairs WHERE expires<=?',t),q(db,'DELETE FROM sf_wechat_web_challenges WHERE expires<=?',t)]);
}
// Return only an identity digest or a fixed failure category. Never return the raw provider response.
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
 if(typeof code!=='string'||!/^[A-Za-z0-9_-]{8,256}$/.test(code))return {failure:'credential-rejected'};
 const u=new URL('https://api.weixin.qq.com/sns/jscode2session');
 u.searchParams.set('appid',env.SHOP_WECHAT_APPID);u.searchParams.set('secret',env.SHOP_WECHAT_SECRET);
 u.searchParams.set('js_code',code);u.searchParams.set('grant_type','authorization_code');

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
 if(d?.errcode===40029||d?.errcode===40163)return {failure:'credential-rejected'};
 if(d?.errcode===45011)return {failure:'provider-rate-limited'};
 if([40013,40125,40164,41002,41004].includes(d?.errcode))return {failure:'provider-configuration'};
 if(d?.errcode===-1)return {failure:'provider-unavailable'};
 if(d?.errcode||typeof d?.openid!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(d.openid)){
  if(Number.isSafeInteger(d?.errcode))console.warn('wechat upstream rejection code',d.errcode);
  return {failure:'provider-response-error'};
 }
 return {subject:await hash('waikuai-wechat-v1:'+env.SHOP_WECHAT_APPID+':'+d.openid)};
}
async function readBody(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||'')||Number(req.headers.get('Content-Length')||0)>2048)throw Error('invalid-body');
 const raw=await req.text();if(raw.length>2048)throw Error('invalid-body');const d=JSON.parse(raw);
 if(!d||typeof d!=='object'||Array.isArray(d))throw Error('invalid-body');return d;
}
const permitted=(d,keys)=>Object.keys(d).length===keys.length&&keys.every(k=>Object.hasOwn(d,k));
const liveEmail="EXISTS(SELECT 1 FROM sf_email_identities e WHERE e.uid=u.id) AND NOT EXISTS(SELECT 1 FROM sf_email_deletions d WHERE d.uid=u.id)";
async function identity(db,subject){
 return q(db,'SELECT u.id,u.nickname FROM sf_wechat_identities w JOIN sf_users u ON u.id=w.uid WHERE w.subject=? AND '+liveEmail,subject).first();
}
async function issue(db,subject,expectedUid,t){
 const bearer=random(32),anchor=await hash(random(32)),bh=await hash(bearer);
 // Anchor is a separate opaque hash. The native bearer can never be used as a website cookie.
 const results=await db.batch([
  q(db,'INSERT INTO sf_sessions(token_hash,uid,expires) SELECT ?,u.id,? FROM sf_wechat_identities w JOIN sf_users u ON u.id=w.uid WHERE w.subject=? AND u.id=? AND '+liveEmail,anchor,t+SESSION_SECONDS,subject,expectedUid),
  q(db,'INSERT INTO sf_wechat_sessions(bearer_hash,anchor_hash,subject) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=?)',bh,anchor,subject,anchor)
 ]);
 return results[1].meta.changes===1?bearer:null;
}
async function nativeUser(db,req,t){
 const m=(req.headers.get('Authorization')||'').match(/^Bearer ([a-f0-9]{64})$/);if(!m||!TOKEN.test(m[1]))return null;
 const bh=await hash(m[1]);
 return q(db,'SELECT u.id,u.nickname,s.token_hash anchor_hash FROM sf_wechat_sessions n JOIN sf_sessions s ON s.token_hash=n.anchor_hash JOIN sf_wechat_identities w ON w.subject=n.subject AND w.uid=s.uid JOIN sf_users u ON u.id=s.uid WHERE n.bearer_hash=? AND s.expires>? AND '+liveEmail,bh,t).first();
}
function browserToken(req){
 const part=(req.headers.get('Cookie')||'').split(';').map(value=>value.trim()).find(value=>value.startsWith(BROWSER_COOKIE+'='));
 const value=part?.slice(BROWSER_COOKIE.length+1);
 return TOKEN.test(value||'')?value:null;
}

async function browserLogin(db,req,env,op,t){
 if(!sameOrigin(req))return json({error:'来源验证失败'},403);
 if(await currentEmailCustomer(db,req))return json({error:'浏览器已登录，请先退出当前账户'},409);
 const previous=browserToken(req);
 if(op==='web-start'){
  const ip=await opaqueIP(req,env.SHOP_PASSWORD);
  if(!await limit(db,'wechat-web:'+ip,12,900,t)||!await limit(db,'wechat-web:global',500,900,t))return json({error:'尝试过多'},429);
  const code=random(6),browser=random(32);
  await db.batch([
   q(db,'DELETE FROM sf_wechat_web_challenges WHERE expires<=? OR browser_hash=?',t,previous?await hash(previous):''),
   q(db,'INSERT INTO sf_wechat_web_challenges(code_hash,browser_hash,expires) VALUES(?,?,?)',await hash(code),await hash(browser),t+PAIR_SECONDS)
  ]);
  const response=json({state:'pending',code,expires:t+PAIR_SECONDS});
  response.headers.set('Set-Cookie',browserCookie(req,browser,PAIR_SECONDS));
  return response;
 }
 if(!previous)return json({error:'请在发起请求的浏览器重新生成登录码'},401);
 const browserHash=await hash(previous);
 if(!await limit(db,'wechat-web-complete:'+browserHash,30,300,t))return json({error:'尝试过多'},429);
 const value=random(32),sessionHash=await hash(value);
 // Consume only after a live, still-bound native session approves this browser.
 const results=await db.batch([
  q(db,'INSERT INTO sf_sessions(token_hash,uid,expires) SELECT ?,u.id,? FROM sf_wechat_web_challenges c JOIN sf_sessions s ON c.approval_anchor=s.token_hash JOIN sf_wechat_sessions n ON n.anchor_hash=s.token_hash JOIN sf_wechat_identities w ON w.subject=n.subject AND w.uid=s.uid JOIN sf_users u ON u.id=w.uid WHERE c.browser_hash=? AND c.expires>? AND s.expires>? AND '+liveEmail,sessionHash,t+SESSION_SECONDS,browserHash,t,t),
  q(db,'INSERT INTO sf_wechat_web_sessions(anchor_hash,subject) SELECT ?,n.subject FROM sf_wechat_web_challenges c JOIN sf_wechat_sessions n ON n.anchor_hash=c.approval_anchor WHERE c.browser_hash=? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=?)',sessionHash,browserHash,sessionHash),
  q(db,'DELETE FROM sf_wechat_web_challenges WHERE browser_hash=? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=?)',browserHash,sessionHash)
 ]);
 if(results[0].meta.changes!==1)return json({error:'尚未确认、确认已失效或登录码已过期'},409);
 const response=json({state:'signed-in'});
 response.headers.append('Set-Cookie',customerSessionCookie(req,value,SESSION_SECONDS));
 response.headers.append('Set-Cookie',browserCookie(req,'',0));
 return response;
}

export async function wechatRoute(req,env,path,fetcher=fetchWechat,t=now()){
 if(!path.startsWith('/api/wechat/'))return null;
 const op=path.slice('/api/wechat/'.length),method=req.method;
 const operations={status:'GET',pair:'POST',login:'POST',binding:'GET',approve:'POST',unlink:'POST',me:'GET',logout:'POST','benefit-personal':'GET','benefit-save':'POST','web-start':'POST','web-complete':'POST','web-approve':'POST'};
 if(!Object.hasOwn(operations,op))return json({error:'操作不存在'},404);
 if(method!==operations[op])return json({error:'操作不支持'},405);
 if(op==='status'){const enabled=wechatReady(env)&&!!env.DB;return json({enabled,binding_required:true,registration:false,web_login:enabled,revision:7});}
 if(!wechatReady(env)||!env.DB)return json({error:'微信账户服务暂未开放'},503);
 const db=env.DB;
 try{
  await initWechat(db);
  if(op==='web-start'||op==='web-complete')return await browserLogin(db,req,env,op,t);
  if(['binding','approve','unlink'].includes(op)){
   if(method==='POST'&&!sameOrigin(req))return json({error:'来源验证失败'},403);
   const user=await currentEmailCustomer(db,req);if(!user)return json({error:'请先登录已有邮箱账户'},401);
   if(op==='binding')return json({linked:!!await q(db,'SELECT subject FROM sf_wechat_identities WHERE uid=?',user.id).first()});
   if(await q(db,'SELECT 1 FROM sf_wechat_web_sessions WHERE anchor_hash=?',user.sessionHash).first())return json({error:'请使用邮箱登录后管理微信绑定'},403);
   if(!await limit(db,'wechat-binding:'+user.id,10,900,t))return json({error:'操作过多'},429);
   const d=await readBody(req);
   if(op==='unlink'){
    if(!permitted(d,['confirm'])||d.confirm!==true)return json({error:'请明确确认解除绑定'},400);
    const guard='EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=? AND expires>?)';
    await db.batch([
     q(db,'DELETE FROM sf_sessions WHERE token_hash IN (SELECT n.anchor_hash FROM sf_wechat_web_sessions n JOIN sf_wechat_identities w ON w.subject=n.subject WHERE w.uid=?) AND '+guard,user.id,user.sessionHash,user.id,t),
     q(db,'DELETE FROM sf_sessions WHERE token_hash IN (SELECT n.anchor_hash FROM sf_wechat_sessions n JOIN sf_wechat_identities w ON w.subject=n.subject WHERE w.uid=?) AND '+guard,user.id,user.sessionHash,user.id,t),
     q(db,'DELETE FROM sf_wechat_identities WHERE uid=? AND '+guard,user.id,user.sessionHash,user.id,t)
    ]);return json({ok:true,linked:false});
   }
   if(!permitted(d,['code','confirm'])||d.confirm!==true||typeof d.code!=='string'||!PAIR.test(d.code))return json({error:'请输入本人小程序显示的一次性绑定码'},400);
   const codeHash=await hash(d.code);
   // Only a live website email session can bind an unexpired code. Conflicts never merge accounts.
   const results=await db.batch([
    q(db,'INSERT INTO sf_wechat_identities(subject,uid,created) SELECT p.subject,?,? FROM sf_wechat_pairs p JOIN sf_users u ON u.id=? WHERE p.code_hash=? AND p.expires>? AND EXISTS(SELECT 1 FROM sf_sessions WHERE token_hash=? AND uid=u.id AND expires>?) AND '+liveEmail+' ON CONFLICT DO NOTHING',user.id,t,user.id,codeHash,t,user.sessionHash,t),
    q(db,'DELETE FROM sf_wechat_pairs WHERE code_hash=? AND EXISTS(SELECT 1 FROM sf_wechat_identities w WHERE w.subject=sf_wechat_pairs.subject AND w.uid=?)',codeHash,user.id)
   ]);
   return results[0].meta.changes===1?json({ok:true,linked:true}):json({error:'绑定码过期、已使用或任一账户已绑定，不能合并账户'},409);
  }
  if(op==='pair'||op==='login'){
   const ip=await opaqueIP(req,env.SHOP_PASSWORD);
   if(!await limit(db,'wechat-auth:'+ip,20,900,t)||!await limit(db,'wechat-auth:global',500,900,t))return json({error:'尝试过多'},429);
   const d=await readBody(req);if(!permitted(d,['code','consent'])||d.consent!==true)return json({error:'请先确认微信身份处理说明'},400);
   const {subject,failure,connection}=await exchangeWechatCode(env,d.code,fetcher);
   if(!subject){
    const {error,status}=exchangeFailures[failure];
    return json({error,state:failure,...(connection?{connection}:{})},status);
   }
   await q(db,'DELETE FROM sf_wechat_pairs WHERE expires<=?',t).run();
   const u=await identity(db,subject);
   if(op==='login'){
    if(!u)return json({state:'binding-required'},409);
    const bearer=await issue(db,subject,u.id,t);
    return bearer?json({state:'signed-in',token:bearer,expires:t+SESSION_SECONDS,user:u}):json({error:'账户暂不可用'},403);
   }
   if(u)return json({state:'already-linked'},409);
   const code=random(16);
   await db.batch([q(db,'DELETE FROM sf_wechat_pairs WHERE subject=?',subject),q(db,'INSERT INTO sf_wechat_pairs VALUES(?,?,?)',await hash(code),subject,t+PAIR_SECONDS)]);
   return json({state:'pending-binding',code,expires:t+PAIR_SECONDS});
  }
  const user=await nativeUser(db,req,t);if(!user)return json({error:'微信会话无效'},401);
  if(op==='web-approve'){
   if(!await limit(db,'wechat-web-approve:'+user.id,15,900,t)||!await limit(db,'wechat-web-approve:global',500,900,t))return json({error:'尝试过多'},429);
   const d=await readBody(req);
   if(!permitted(d,['code','confirm'])||d.confirm!==true||typeof d.code!=='string'||!WEB_CODE.test(d.code))return json({error:'请输入自己浏览器的登录码并确认'},400);
   const change=await q(db,'UPDATE sf_wechat_web_challenges SET approval_anchor=? WHERE code_hash=? AND expires>? AND approval_anchor IS NULL AND EXISTS(SELECT 1 FROM sf_sessions s JOIN sf_wechat_sessions n ON n.anchor_hash=s.token_hash JOIN sf_wechat_identities w ON w.subject=n.subject AND w.uid=s.uid JOIN sf_users u ON u.id=w.uid WHERE s.token_hash=? AND s.expires>? AND '+liveEmail+')',user.anchor_hash,await hash(d.code),t,user.anchor_hash,t).run();
   return change.meta.changes===1?json({ok:true}):json({error:'登录码无效、已确认或已过期'},409);
  }
  if(op==='me')return json({user:{id:user.id,nickname:user.nickname}});
  if(op==='logout'){await q(db,'DELETE FROM sf_sessions WHERE token_hash=?',user.anchor_hash).run();return json({ok:true})}
  if(op==='benefit-personal')return await personalBenefits(db,user.id,'benefit-personal','GET',{include:'1'},json,t);
  if(op==='benefit-save'){
   if(!await limit(db,'wechat-save:'+user.id,100,3600,t))return json({error:'操作过多'},429);
   const d=await readBody(req);if(!permitted(d,['id','enabled']))return json({error:'请求无效'},400);
   return await personalBenefits(db,user.id,'benefit-save','POST',d,json,t);
  }
  return json({error:'操作不存在'},404);
 }catch{return json({error:'微信账户请求失败'},400)}
}
