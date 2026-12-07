import {adminContributions} from './contributions.mjs';
import {adminSupport} from './support.mjs';
import {benefitRanking} from './personal-discovery.mjs';
// Public customer platform plus isolated operator workspace. Preserve Python V1.0 RC1.
import {customer,initCustomers,emailAuthConfig} from './customer.mjs';
import {adminGoods,produce,initGoods,validateKit} from './goods.mjs';
import {adminAI,runAI} from './ai.mjs';
import {adminVersions} from './versions.mjs';
import {adminGrowth,initGrowth} from './growth.mjs';
import {runCold,adminCold,initCold,publicContent} from './cold.mjs';
import {adminCommerce,stripeWebhook,prepareOffers} from './commerce.mjs';
import {adminEvolution,runCycle,scanMarket} from './evolution.mjs';
import {publicEditorial,adminEditorial,editorialFeedbackSummary} from './editorial.mjs';
import {adminLibrary} from './library.mjs';
import {publicBenefits,adminBenefitCatalog,benefitActivitySummary,adminBenefitReports} from './benefits.mjs';
import {discovery,searchDiscovery} from './discovery.mjs';
import {runBenefitAgent,benefitDaily,benefitRedirect,adminBenefitAgent} from './benefit-agent.mjs';
import {researchAuth,researchBody,ingestResearch} from './research-ingest.mjs';
const security={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
// no-referrer on a form document can cause browsers to send Origin: null.
// Send same-origin only referrers. If Origin is unavailable, require browser-provided
// same-origin evidence; never accept an explicit foreign Origin or cross-site request.
export function sameOrigin(req){
  const expected=new URL(req.url).origin,origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site'),ref=req.headers.get('Referer');
  if(site==='cross-site'||site==='same-site')return false;
  if(origin&&origin!=='null')return origin===expected;
  if(ref){try{return new URL(ref).origin===expected}catch{return false}}
  return site==='same-origin';
}
function json(data,status=200){return Response.json(data,{status,headers:{...security,'Content-Type':'application/json; charset=utf-8'}})}
async function asset(req,env,path){if(!env.ASSETS)return json({error:'缺少静态资源 ASSETS 绑定'},503);const r=await env.ASSETS.fetch(new Request(new URL(path,req.url),req));const headers=new Headers(r.headers);for(const [k,v] of Object.entries(security))headers.set(k,v);return new Response(r.body,{status:r.status,headers})}
const SESSION='shop_session',TTL=8*60*60,enc=new TextEncoder();
function b64url(b){return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function sessionKey(password){return crypto.subtle.importKey('raw',enc.encode('shop-session-v1:'+password),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function sessionToken(password){const payload=(Math.floor(Date.now()/1000)+TTL)+'.'+crypto.randomUUID();return payload+'.'+b64url(await crypto.subtle.sign('HMAC',await sessionKey(password),enc.encode(payload)))}
async function validSession(req,password){
  const values=(req.headers.get('Cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(SESSION+'='));
  if(values.length!==1)return false;
  const m=values[0].slice(SESSION.length+1).match(/^(\d{10})\.([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/);
  if(!m)return false;
  const now=Math.floor(Date.now()/1000),expiry=Number(m[1]);if(expiry<=now||expiry>now+TTL)return false;
  try{const sig=Uint8Array.from(atob(m[3].replace(/-/g,'+').replace(/_/g,'/')+'='),x=>x.charCodeAt(0));return await crypto.subtle.verify('HMAC',await sessionKey(password),sig,enc.encode(m[1]+'.'+m[2]))}catch{return false}
}
async function equalPassword(a,b){const x=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(a))),y=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(b)));let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
function loginPage(error='',status=200){
  return new Response('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Shop Factory · 登录</title><link rel="stylesheet" href="/login.css"></head><body><header class="login-nav"><a class="login-brand" href="/"><span>拾</span><div><b>拾用</b><small>AI SHOP FACTORY</small></div></a><a class="login-back" href="/">返回用户首页 →</a></header><main class="login-layout"><section class="login-art"><div><small>OPERATING WORKSPACE</small><h2>从真实行动开始，<br>让经营持续进化。</h2><p>管理资料、AI 副业情报、交付与真实经营记录。</p></div><p class="art-note">经营工作台 · 独立管理员身份</p></section><section class="login-form"><small>OPERATOR SIGN IN</small><h1>登录商品工厂</h1><p>使用服务器中设置的访问密码。普通用户请前往个人空间。</p>'+(error?'<p role="alert" class="error">'+error+'</p>':'')+'<form action="/login" method="post"><label>账号<input name="username" value="shop" autocomplete="username" required></label><label>密码<input type="password" name="password" autocomplete="current-password" maxlength="512" required></label><button>登录</button></form><p class="note">登录有效期 8 小时。请勿将管理员密码提供给他人。</p><a class="customer-link" href="/account">普通用户登录 / 注册 →</a></section></main><footer>拾用 · AI Shop Factory　｜　运营权限与用户账号相互独立</footer></body></html>',{status,headers:{...security,'Content-Type':'text/html; charset=utf-8'}});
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
  if(await validSession(req,env.SHOP_PASSWORD))return true;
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
function text(d,k,max){const v=d[k];if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('字段无效：'+k);return v.trim()}
function int(d,k,max=1000000){const v=d[k];if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('数值无效：'+k);return v}
async function body(req){if(!sameOrigin(req))throw Error('来源验证失败');if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw Error('JSON required');if(Number(req.headers.get('Content-Length')||0)>32768)throw Error('请求过大');const raw=await req.text();if(raw.length>32768)throw Error('请求过大');const d=JSON.parse(raw);if(!d||typeof d!=='object'||Array.isArray(d))throw Error('JSON对象必填');return d}
async function init(db){await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, topic TEXT NOT NULL, audience TEXT NOT NULL, problem TEXT NOT NULL, price INTEGER NOT NULL, created TEXT NOT NULL)'),db.prepare('CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), url TEXT NOT NULL, note TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, UNIQUE(project_id,url))'),db.prepare('CREATE TABLE IF NOT EXISTS trials(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), day TEXT NOT NULL, channel TEXT NOT NULL, variant TEXT NOT NULL, visits INTEGER NOT NULL, orders INTEGER NOT NULL, revenue INTEGER NOT NULL, refund INTEGER NOT NULL, spend INTEGER NOT NULL, budget INTEGER NOT NULL, UNIQUE(project_id,day,channel,variant))')])}
export default {async fetch(req,env){
  const u=new URL(req.url),path=u.pathname;
  if(req.method==='GET'&&['/benefits','/benefits.js','/benefits.css'].includes(path))return asset(req,env,path==='/benefits'?'/benefits.html':path);
  if(req.method==='GET'&&['/my-discovery','/personal-discovery.js'].includes(path))return asset(req,env,path==='/my-discovery'?'/personal-discovery.html':path);
  if(req.method==='GET'&&['/contribute','/contribute.js'].includes(path))return asset(req,env,path==='/contribute'?'/contribute.html':path);
  if(req.method==='GET'&&['/support','/support.js'].includes(path))return asset(req,env,path==='/support'?'/support.html':path);
  if(req.method==='GET'&&['/inbox','/inbox.js','/inbox.css'].includes(path))return asset(req,env,path==='/inbox'?'/inbox.html':path);
  if(req.method==='GET'&&['/search','/discovery.js','/discovery.css'].includes(path))return asset(req,env,path==='/search'?'/search.html':path);
  if(path==='/api/discovery'&&req.method==='GET'){if(!env.DB)return json({error:'搜索服务暂不可用'},503);const p=new URL(req.url).searchParams,q=p.get('q')||'',kind=p.get('kind')||'';if(q.length>100||!['','benefit','insight','resource','tool'].includes(kind))return json({error:'搜索条件无效'},400);try{return json(searchDiscovery(await discovery(env.DB),q,kind))}catch{return json({error:'搜索暂不可用'},503)}}
  if(path==='/api/benefits'&&req.method==='GET'){try{return json({...await publicBenefits(env.DB),...await benefitDaily(env.DB),feedback:await benefitActivitySummary(env.DB),ranking:await benefitRanking(env.DB)})}catch{return json({error:'寻宝目录暂不可用'},503)}}
  if(path.startsWith('/go/benefit/')&&req.method==='GET'){try{const id=path.slice('/go/benefit/'.length),href=await benefitRedirect(env.DB,id);return href?new Response(null,{status:302,headers:{...security,Location:href,'Cache-Control':'no-store'}}):json({error:'推广链接未开放或需重新核对'},404)}catch{return json({error:'推广链接暂不可用'},503)}}
  if(path==='/health'&&req.method==='GET')return json({ok:true,edition:env.SHOP_RUNTIME||'cloud-preview',configured:!!env.SHOP_PASSWORD&&env.SHOP_PASSWORD.length>=16,revision:'dual-v8',ui_release:'v2-xiaoshi-platform-r1',db_bound:!!env.DB,assets_bound:!!env.ASSETS,auth_mode:env.SHOP_AUTH_MODE==='email-only'?'email-only':env.SHOP_AUTH_MODE==='email'?'email':'legacy',email_auth_configured:!!emailAuthConfig(env),registration_enabled:env.SHOP_CUSTOMER_REGISTRATION!=='off'&&(env.SHOP_AUTH_MODE!=='email-only'||!!emailAuthConfig(env))});
  if(req.method==='GET'&&['/','/account','/resources','/tools','/orders','/request','/insights','/insights.css','/insights.js','/editorial-public.js','/design-v1.css','/desk-illustration.svg','/approved-hero.webp','/approved-ops-hero.webp','/approved-thumbs.webp','/store.css','/store.js','/navigation.js','/goods-store.js','/commerce-store.js'].includes(path))return asset(req,env,['/','/account','/resources','/tools','/orders','/request'].includes(path)?'/store.html':path==='/insights'?'/insights.html':path);
  if(req.method==='GET'&&(path==='/robots.txt'||path==='/sitemap.xml'||path.startsWith('/p/'))){if(!env.DB||!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'服务暂未配置'},503);try{await initCustomers(env.DB);await initGoods(env.DB);await initGrowth(env.DB);await initCold(env.DB);return await publicContent(env.DB,req,security)}catch{return json({error:'商品页暂不可用'},503)}}
  if(path==='/api/payments/stripe'){if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16||!env.DB)return json({error:'服务未配置'},503);try{return await stripeWebhook(req,env,json,async db=>{await initCustomers(db);await initGoods(db)})}catch{return json({error:'付款通知暂时无法处理'},503)}}
  if(path==='/api/editorial'&&req.method==='GET'){if(!env.DB)return json({error:'资讯暂不可用'},503);try{return await publicEditorial(env.DB,json)}catch{return json({error:'资讯暂不可用'},503)}}
  if(path.startsWith('/api/research/')){
   if(!env.DB||!await researchAuth(req,env))return json({error:'未授权研究同步'},401);
   const file=path.match(/^\/api\/research\/file\/([a-f0-9]{64})$/);
   try{
    if(file&&req.method==='PUT'){const target=new URL('/api/admin/library/file/'+file[1],req.url);return await adminLibrary(new Request(target,req),env,json,researchBody)}
    if(req.method!=='POST')return json({error:'仅支持研究入库'},405);
    return await ingestResearch(env.DB,path,await researchBody(req),json);
   }catch{return json({error:'研究同步失败'},400)}
  }
  if(path.startsWith('/api/customer/'))return customer(req,env,{json,body});
  if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'请先在 Workers Settings 中配置至少16位的 SHOP_PASSWORD Secret'},503);
  if(path==='/login.css'&&req.method==='GET'){
    if(!env.ASSETS)return new Response('',{status:404,headers:security});
    const r=await env.ASSETS.fetch(req);return new Response(r.body,{status:r.status,headers:{...security,'Content-Type':'text/css; charset=utf-8'}});
  }
  if(path==='/login'&&req.method==='POST')return login(req,env);
  if(path==='/logout'&&req.method==='POST'){
    if(!sameOrigin(req))return json({error:'来源验证失败'},403);
    return redirectWithCookie(req,'',0);
  }
  if(!await auth(req,env)){
    if((path==='/admin'||path==='/admin/evolution'||path==='/login')&&req.method==='GET')return loginPage();
    return json({error:'请先登录'},401);
  }
  if(path==='/login'&&req.method==='GET')return new Response(null,{status:303,headers:{...security,Location:'/admin/evolution'}});
  if(path==='/api/admin/library'||path.startsWith('/api/admin/library/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);if(req.method==='PUT'&&!sameOrigin(req))return json({error:'来源验证失败'},403);try{return await adminLibrary(req,env,json,body)}catch{return json({error:'资料文件操作失败'},400)}}
  if(path==='/api/admin/editorial/feedback'&&req.method==='GET'){if(!env.DB)return json({error:'缺少数据库'},503);try{await initCustomers(env.DB);return json(await editorialFeedbackSummary(env.DB))}catch{return json({error:'反馈读取失败'},503)}}
  if(path==='/api/admin/editorial'||path.startsWith('/api/admin/editorial/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{return await adminEditorial(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'资讯操作失败'},400)}}
  if(req.method==='GET'&&path==='/admin/support')return asset(req,env,'/support-admin.html');
  if(path==='/api/admin/support'||path.startsWith('/api/admin/support/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{await initCustomers(env.DB);return await adminSupport(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'服务工单操作失败'},400)}}
  if(path==='/api/admin/commerce'||path.startsWith('/api/admin/commerce/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);await initGrowth(env.DB);await initCold(env.DB);return await adminCommerce(env.DB,env,path,req.method,req.method==='POST'?await body(req):null,json,validateKit)}catch{return json({error:'商业订单操作失败'},400)}}
  if(path==='/api/admin/cold'||path.startsWith('/api/admin/cold/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);await initGrowth(env.DB);return await adminCold(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'冷启动操作失败'},400)}}
  if(path==='/api/admin/versions'||path.startsWith('/api/admin/versions/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);return await adminVersions(env.DB,path,req.method,req.method==='POST'?await body(req):null,json,validateKit)}catch{return json({error:'版本管理操作失败'},400)}}
  if(path==='/api/admin/benefits/leads'||path.startsWith('/api/admin/benefits/leads/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{await initCustomers(env.DB);return await adminContributions(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'线索操作失败'},400)}}
  if(path==='/api/admin/benefits/reports'||path.startsWith('/api/admin/benefits/reports/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{return await adminBenefitReports(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'反馈处理失败'},400)}}
  if(path==='/api/admin/benefits/catalog'||path.startsWith('/api/admin/benefits/catalog/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{return await adminBenefitCatalog(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'目录维护失败'},400)}}
  if(path==='/api/admin/benefits'||path.startsWith('/api/admin/benefits/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{return await adminBenefitAgent(env.DB,env,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'寻宝运营操作失败'},400)}}
  if(req.method==='GET'&&path==='/admin/benefits')return asset(req,env,'/benefit-admin.html');
  if(path==='/api/admin/ai'||path.startsWith('/api/admin/ai/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);return await adminAI(env.DB,env,path,req.method,req.method==='POST'?await body(req):null,json,validateKit)}catch{return json({error:'AI 生产操作失败'},400)}}
  if(path==='/api/admin/growth'||path.startsWith('/api/admin/growth/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);return await adminGrowth(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'经营账本操作失败'},400)}}
  if(path==='/api/admin/goods'||path.startsWith('/api/admin/goods/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);return await adminGoods(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'商品操作失败，请检查输入和数据库'},400)}}
  if(path.startsWith('/api/admin/evolution')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);await init(env.DB);return adminEvolution(req,env,{json,body});}
  if(req.method==='GET'&&path==='/admin')return asset(req,env,'/index.html');
  if(req.method==='GET'&&path==='/admin/evolution')return asset(req,env,'/evolution.html');
  if(!env.ASSETS&&!path.startsWith('/api/'))return json({error:'缺少静态资源 ASSETS 绑定'},503);
  if(!path.startsWith('/api/')){
    if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Method not allowed'},405);
    const r=await env.ASSETS.fetch(req);const headers=new Headers(r.headers);
    for(const [k,v] of Object.entries(security))headers.set(k,v);
    return new Response(r.body,{status:r.status,headers});
  }
  if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);
  try{
    await init(env.DB);
    const db=env.DB;
    if(path==='/api/projects'&&req.method==='GET'){
      const r=await db.prepare('SELECT * FROM projects ORDER BY created DESC LIMIT 100').all();return json(r.results);
    }
    if(path==='/api/projects'&&req.method==='POST'){
      const d=await body(req),id=crypto.randomUUID(),topic=text(d,'topic',100),audience=text(d,'audience',200),problem=text(d,'problem',500),price=int(d,'price',1000000);
      await db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?)').bind(id,topic,audience,problem,price,new Date().toISOString()).run();
      return json({id},201);
    }
    const m=path.match(/^\/api\/projects\/([a-f0-9-]{36})\/(evidence|trials|detail)$/);
    if(!m)return json({error:'Not found'},404);
    const [,id,action]=m;
    const p=await db.prepare('SELECT * FROM projects WHERE id=?').bind(id).first();
    if(!p)return json({error:'项目不存在'},404);
    if(action==='detail'&&req.method==='GET'){
      const e=await db.prepare('SELECT * FROM evidence WHERE project_id=? LIMIT 200').bind(id).all(),t=await db.prepare('SELECT * FROM trials WHERE project_id=? ORDER BY day DESC LIMIT 200').bind(id).all();
      const totals=await db.prepare('SELECT COALESCE(SUM(visits),0) visits,COALESCE(SUM(orders),0) orders,COALESCE(SUM(revenue-refund-spend),0) net,COALESCE(MAX(spend>budget),0) over_budget FROM trials WHERE project_id=?').bind(id).first();
      return json({project:p,evidence:e.results,trials:t.results,totals});
    }
    if(req.method!=='POST')return json({error:'Method not allowed'},405);
    const d=await body(req);
    if(action==='evidence'){
      const raw=text(d,'url',1000),url=new URL(raw);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('仅接受公开来源链接');url.hash='';
      const note=text(d,'note',1500);
      // Only manual observations; user verification is never an automated market claim.
      await db.prepare('INSERT INTO evidence VALUES(?,?,?,?,?) ON CONFLICT(project_id,url) DO NOTHING').bind(crypto.randomUUID(),id,url.href,note,d.verified===true?1:0).run();
      return json({ok:true},201);
    }
    if(action==='trials'){
      const day=text(d,'day',10),channel=text(d,'channel',50),variant=text(d,'variant',100);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>new Date().toISOString().slice(0,10))throw Error('日期无效');
      const v=int(d,'visits'),o=int(d,'orders'),r=int(d,'revenue',100000000),f=int(d,'refund',100000000),s=int(d,'spend',100000000),b=int(d,'budget',100000000);
      if(o>v||f>r||(o===0&&r!==0)||(o>0&&r===0))throw Error('访问、订单、收入或退款不一致');
      const result=await db.prepare('INSERT INTO trials VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(project_id,day,channel,variant) DO NOTHING').bind(crypto.randomUUID(),id,day,channel,variant,v,o,r,f,s,b).run();
      if(result.meta.changes===0)return json({error:'同日同渠道同方案已记录'},409);
      return json({ok:true},201);
    }
    return json({error:'Not found'},404);
  }catch(e){
    // SQL/provider internals must not leak.
    const msg=String(e.message||'');return json({error:/^(字段无效|数值无效|来源验证|JSON|请求过大|仅接受|日期无效|访问、订单)/.test(msg)?msg:'请求失败，请检查格式或数据库额度'},400);
  }
},async scheduled(event,env){if(!env.DB||!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return;const day=new Date(event.scheduledTime).toISOString().slice(0,10);if(event.cron==='0 2 * * *'||!event.cron){try{await runBenefitAgent(env.DB,env,day)}catch{console.warn('Benefit agent unavailable')}if(event.cron==='0 2 * * *')return;}await init(env.DB);const record=await runCycle(env.DB,new Date(event.scheduledTime));await produce(env.DB,record.day,record.snapshot.requests);await runAI(env.DB,env,record.day,validateKit);await scanMarket(env.DB,env,record);await runCold(env.DB,env,record.day,validateKit);await initCold(env.DB);await prepareOffers(env.DB,validateKit);}};
