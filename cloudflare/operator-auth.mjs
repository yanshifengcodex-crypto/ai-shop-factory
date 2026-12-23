import {security,json,sameOrigin} from './http.mjs';
const SESSION='shop_session',TTL=8*60*60,enc=new TextEncoder();
function b64url(b){return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function sessionKey(password){return crypto.subtle.importKey('raw',enc.encode('shop-session-v1:'+password),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sessionToken(password){const payload=(Math.floor(Date.now()/1000)+TTL)+'.'+crypto.randomUUID();return payload+'.'+b64url(await crypto.subtle.sign('HMAC',await sessionKey(password),enc.encode(payload)))}
async function verifiedOperatorSession(req,password){
  const values=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(SESSION+'='));
  if(values.length!==1)return null;
  const m=values[0].slice(SESSION.length+1).match(/^(\d{10})\.([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/);
  if(!m)return null;
  const now=Math.floor(Date.now()/1000),expires=Number(m[1]);
  if(expires<=now||expires>now+TTL)return null;
  try{
    const sig=Uint8Array.from(atob(m[3].replace(/-/g,'+').replace(/_/g,'/')+'='),x=>x.charCodeAt(0));
    const valid=await crypto.subtle.verify('HMAC',await sessionKey(password),sig,enc.encode(m[1]+'.'+m[2]));
    return valid?{id:m[2],expires}:null;
  }catch{return null}
}
const operatorRevocations='CREATE TABLE IF NOT EXISTS sf_operator_revocations(id TEXT PRIMARY KEY, expires INTEGER NOT NULL)';
async function isOperatorSessionActive(db,session){
  if(!db||!session)return false;
  try{
    const [,revoked]=await db.batch([db.prepare(operatorRevocations),db.prepare('SELECT id FROM sf_operator_revocations WHERE id=?').bind(session.id)]);
    return revoked.results?.length===0;
  }catch{return false}
}
async function revokeOperatorSession(db,session){
  await db.batch([
    db.prepare(operatorRevocations),
    db.prepare('DELETE FROM sf_operator_revocations WHERE expires<=?').bind(Math.floor(Date.now()/1000)),
    db.prepare('INSERT INTO sf_operator_revocations(id,expires) VALUES(?,?) ON CONFLICT(id) DO NOTHING').bind(session.id,session.expires)
  ]);
}
async function equalPassword(a,b){const x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
function loginPage(error='',status=200){
  return new Response('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>外快 · 运营登录</title><meta property="og:site_name" content="外快 WAIKUAI"><link rel="icon" type="image/svg+xml" href="/waikuai-icon.svg?v=7"><link rel="stylesheet" href="/login.css?v=8.6"></head><body><header class="login-nav"><a class="login-brand" href="/"><span aria-hidden="true"><img src="/waikuai-ribbon.svg?v=7" width="30" height="30" alt=""></span><div><b>外快</b><small>经营工作台</small></div></a><a class="login-back" href="/">返回用户首页 →</a></header><main class="login-layout"><section class="login-art"><div><small>OPERATING WORKSPACE</small><h2>从真实行动开始，<br>让经营持续进化。</h2><p>管理资料、AI 副业情报、交付与真实经营记录。</p></div><p class="art-note">经营工作台 · 独立管理员身份</p></section><section class="login-form"><small>OPERATOR SIGN IN</small><h1>登录经营工作台</h1><p>使用服务器中设置的访问密码。普通用户请前往个人空间。</p>'+(error?'<p role="alert" class="error">'+error+'</p>':'')+'<form action="/login" method="post"><label>账号<input name="username" value="shop" autocomplete="username" required></label><label>密码<input type="password" name="password" autocomplete="current-password" maxlength="512" required></label><button>登录</button></form><p class="note">登录有效期 8 小时。请勿将管理员密码提供给他人。</p><a class="customer-link" href="/account">普通用户登录 / 注册 →</a></section></main><footer>外快 · AI 副业平台　｜　运营权限与用户账号相互独立</footer></body></html>',{status,headers:{...security,'Content-Type':'text/html; charset=utf-8'}});
}
function redirectWithCookie(req,value,maxAge){
  const secure=new URL(req.url).protocol==='https:'?'; Secure':'';
  return new Response(null,{status:303,headers:{...security,Location:maxAge>0?'/admin/evolution':'/admin', 'Set-Cookie':SESSION+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+secure}});
}
async function login(req,env){
  if(!sameOrigin(req))return loginPage('请求来源异常，请重新打开登录页。',403);
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('Content-Type')||''))return loginPage('请使用登录表单。',415);
  if(Number(req.headers.get('Content-Length')||0)>4096)return loginPage('请求过大。',400);
  const raw=await req.text();if(raw.length>4096)return loginPage('请求过大。',400);
  const f=new URLSearchParams(raw),pw=f.get('password')||'';
  if(f.get('username')!=='shop'||pw.length>512||!await equalPassword(pw,env.SHOP_PASSWORD))return loginPage('账号或密码错误，请核对服务器访问密码。',401);
  return redirectWithCookie(req,await sessionToken(env.SHOP_PASSWORD),TTL);
}
export async function auth(req,env){
  if(typeof env.SHOP_PASSWORD!=='string'||env.SHOP_PASSWORD.length<16)return false;
  const session=await verifiedOperatorSession(req,env.SHOP_PASSWORD);
  if(await isOperatorSessionActive(env.DB,session))return true;
  const h=req.headers.get('Authorization')||'';
  if(!h.startsWith('Basic '))return false;
  try {
    const bytes=Uint8Array.from(atob(h.slice(6)),c=>c.charCodeAt(0));
    const expected=new TextEncoder().encode('shop:'+env.SHOP_PASSWORD);
    const a=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    const b=new Uint8Array(await crypto.subtle.digest('SHA-256',expected));
    let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
    return diff===0;
  } catch{return false}
}

// Return a response only when login or access checks terminate routing.
export async function operatorGate(req,env,path){
  if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'请先在 Workers Settings 中配置至少16位的 SHOP_PASSWORD Secret'},503);
  if(path==='/login.css'&&req.method==='GET'){
    if(!env.ASSETS)return new Response('',{status:404,headers:security});
    const r=await env.ASSETS.fetch(req);return new Response(r.body,{status:r.status,headers:{...security,'Content-Type':'text/css; charset=utf-8'}});
  }
  if(path==='/login'&&req.method==='POST')return login(req,env);
  if(path==='/logout'&&req.method==='POST'){
    if(!sameOrigin(req))return json({error:'来源验证失败'},403);
    const session=await verifiedOperatorSession(req,env.SHOP_PASSWORD);
    if(session){
      try{await revokeOperatorSession(env.DB,session)}catch{return json({error:'暂时无法退出，请稍后重试'},503)}
    }
    return redirectWithCookie(req,'',0);
  }
  if(!await auth(req,env)){
    if((path==='/admin'||path==='/admin/evolution'||path==='/admin/benefits'||path==='/admin/email-check'||path==='/admin/experience'||path==='/admin/agent-credentials'||path==='/admin/pilot'||path==='/login')&&req.method==='GET')return loginPage();
    return json({error:'请先登录'},401);
  }
  if(path.startsWith('/api/admin/')&&!['GET','HEAD','OPTIONS'].includes(req.method)&&!sameOrigin(req))return json({error:'来源验证失败'},403);
  if(path==='/login'&&req.method==='GET')return new Response(null,{status:303,headers:{...security,Location:'/admin/evolution'}});
  return null;
}
