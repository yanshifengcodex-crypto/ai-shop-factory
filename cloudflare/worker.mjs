import {learnStatus,publicLearn} from './learn-sources.mjs';
import {awesomeStatus,publicAwesome} from './awesome.mjs';
import {handbookStatus,publicHandbook} from './handbook.mjs';
import {submitExperience,experienceReviewQueue,decideExperience,experienceSource,publicExperienceImage,recordExperienceReceipt,experienceReceiptStatus,attachBenefitExperience,attachExtraExperience,publicExtraExperience,experienceAdminInventory,experienceAdminDetail,autoPublishExperience,registerOpportunitySource,publicOpportunityList,recordOpportunityFeedback,opportunityFeedbackSummary} from './experience-enrichment.mjs';
import {experienceSchema,uploadExperienceImage,experienceImageResponse} from './experience-presentation.mjs';
import {RADAR_ORIGIN,RADAR_HOURLY_CRON,radarStatus} from './freebie-radar.mjs';
import {collectionStatus,pullCollectionRequest} from './chatgpt-collection.mjs';
import {catalogStatus,requestCatalogs,CATALOG_REVISION} from './chatgpt-catalogs.mjs';
const catalogFlags=env=>({radar:env.SHOP_RADAR_BENEFITS==='1',handbook:env.SHOP_HANDBOOK==='1',learn:env.SHOP_AWESOME==='1'});
// Public customer platform plus isolated operator workspace. Preserve Python V1.0 RC1.
import {publicBenefits,adminBenefits,recordBenefitClick,benefitDestination} from './benefits.mjs';
import {customer,initCustomers,retryEmailDeletions} from './customer.mjs';
import {adminGoods,produce,initGoods,validateKit,publicKitDetail} from './goods.mjs';
import {adminAI,runAI} from './ai.mjs';
import {adminVersions} from './versions.mjs';
import {adminGrowth,initGrowth} from './growth.mjs';
import {runCold,adminCold,initCold,publicContent} from './cold.mjs';
import {pageMetadata} from './site-domain.mjs';
import {adminCommerce,stripeWebhook,prepareOffers} from './commerce.mjs';
import {adminEvolution,runCycle,scanMarket} from './evolution.mjs';
import {publicEditorial,publicEditorialDetail,adminEditorial,editorialFeedbackSummary} from './editorial.mjs';
import {applyEditorialRevision} from './editorial-revisions.mjs';
import {adminLibrary} from './library.mjs';
import {researchAuth,researchBody,ingestResearch,ingestResearchManifest,readResearchRaw} from './research-ingest.mjs';
import {contentQueue,reviewContentBatch,independentReviewAuth,independentReviewReady,independentReviewBatch} from './content-ops.mjs';
import {contentOIDC,autonomousPublicationOIDC} from './content-oidc.mjs';
import {DAILY_INTEL_CRON,dailyIntel,dailyIntelStatus} from './daily-intel.mjs';
import {SKILL_INBOX_CRON,pullSkillInbox,skillInboxStatus} from './skill-inbox.mjs';
import {MATERIAL_INBOX_CRON,pullMaterialInbox,materialInboxStatus,materialRecoveryDays} from './material-inbox.mjs';
import {collectPublisherPdf,publisherPdfStatus} from './publisher-pdf-pull.mjs';
import {RELEASE as REVIEWED_SKILL_RELEASE,applyReviewedRelease,reviewedReleaseStatus,MATERIAL_RELEASE,applyReviewedMaterialRelease,reviewedMaterialReleaseStatus,CONTENT_EXPANSION,applyContentExpansion,applyReviewedDailyExpansion,reviewedDailyExpansionStatus} from './reviewed-skill-release.mjs';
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
async function asset(req,env,path){if(!env.ASSETS)return json({error:'缺少静态资源 ASSETS 绑定'},503);const r=await env.ASSETS.fetch(new Request(new URL(path,req.url),req));const headers=new Headers(r.headers);for(const [k,v] of Object.entries(security))headers.set(k,v);const metadata=r.ok&&req.method==='GET'&&/\.html$/.test(path)?pageMetadata(req):'';if(metadata&&headers.get('Content-Type')?.includes('text/html')){const html=await r.text();headers.delete('Content-Length');headers.delete('ETag');return new Response(html.replace('</head>',metadata+'</head>'),{status:r.status,headers})}return new Response(r.body,{status:r.status,headers})}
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
function text(d,k,max){const v=d[k];if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('字段无效：'+k);return v.trim()}
function int(d,k,max=1000000){const v=d[k];if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('数值无效：'+k);return v}
async function body(req){if(!sameOrigin(req))throw Error('来源验证失败');if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw Error('JSON required');if(Number(req.headers.get('Content-Length')||0)>32768)throw Error('请求过大');const raw=await req.text();if(raw.length>32768)throw Error('请求过大');const d=JSON.parse(raw);if(!d||typeof d!=='object'||Array.isArray(d))throw Error('JSON对象必填');return d}
async function init(db){await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, topic TEXT NOT NULL, audience TEXT NOT NULL, problem TEXT NOT NULL, price INTEGER NOT NULL, created TEXT NOT NULL)'),db.prepare('CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), url TEXT NOT NULL, note TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, UNIQUE(project_id,url))'),db.prepare('CREATE TABLE IF NOT EXISTS trials(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), day TEXT NOT NULL, channel TEXT NOT NULL, variant TEXT NOT NULL, visits INTEGER NOT NULL, orders INTEGER NOT NULL, revenue INTEGER NOT NULL, refund INTEGER NOT NULL, spend INTEGER NOT NULL, budget INTEGER NOT NULL, UNIQUE(project_id,day,channel,variant))')])}
export default {async fetch(req,env,ctx){
  const u=new URL(req.url),path=u.pathname;
  // Explicitly enabled deployment content migration, not a user-controlled write endpoint.
  // Only the immutable reviewed release can be installed; all ordinary research remains private.
  if(req.method==='GET'&&['/api/customer/catalog','/api/editorial','/api/benefits'].includes(path)&&env.DB&&env.SHOP_PASSWORD?.length>=16&&env.SHOP_PUBLIC_REFRESH==='1'&&env.SHOP_SKILL_RELEASE===REVIEWED_SKILL_RELEASE){
   try{await applyReviewedRelease(env.DB,env)}catch{console.error('reviewed Skill release migration failed')}
  }
  if(req.method==='GET'&&['/api/customer/catalog','/api/editorial','/api/benefits'].includes(path)&&env.DB&&env.SHOP_PASSWORD?.length>=16&&env.SHOP_PUBLIC_REFRESH==='1'&&env.SHOP_REVIEWED_MATERIAL_RELEASE===MATERIAL_RELEASE){
   try{await applyReviewedMaterialRelease(env.DB,env)}catch{console.error('reviewed material release migration failed')}
  }
  if(req.method==='GET'&&['/api/customer/catalog','/api/editorial','/api/benefits'].includes(path)&&env.DB&&env.SHOP_PASSWORD?.length>=16&&env.SHOP_PUBLIC_REFRESH==='1'&&env.SHOP_CONTENT_EXPANSION===CONTENT_EXPANSION){
   try{await applyContentExpansion(env.DB,env)}catch{console.error('fixed content expansion failed')}
   try{await applyReviewedDailyExpansion(env.DB,env)}catch{console.error('fixed daily expansion failed')}
  }
  if(path==='/health'&&req.method==='GET')return json({ok:true,edition:env.SHOP_RUNTIME||'cloud-preview',configured:!!env.SHOP_PASSWORD&&env.SHOP_PASSWORD.length>=16,revision:'dual-v9',ui_release:'v8-independent-r7',site_domain_revision:2,email_acceptance_revision:7,private_library_revision:1,material_inbox_revision:2,content_ingest_revision:8,research_secret_ready:typeof env.SHOP_RESEARCH_TOKEN==='string'&&env.SHOP_RESEARCH_TOKEN.length>=32&&env.SHOP_RESEARCH_TOKEN.length<=256,content_receipt_digest_revision:1,content_oidc_enabled:env.SHOP_CONTENT_OIDC==='1',content_batch_review_revision:1,independent_review_revision:2,independent_review_enabled:independentReviewReady(env),pdf_delivery_revision:1,publisher_pdf_review_enabled:env.SHOP_PUBLISHER_PDF_REVIEW==='1',public_experience_revision:3,experience_content_revision:7,opportunity_research_revision:1,opportunity_feedback_revision:1,experience_admin_revision:1,autonomous_publication_revision:3,publication_transport_revision:3,autonomous_publication_oidc_enabled:env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1',autonomous_publication_enabled:env.SHOP_AUTONOMOUS_PUBLISH==='1'&&(env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1'||!!env.SHOP_INDEPENDENT_REVIEW_TOKEN&&env.SHOP_INDEPENDENT_REVIEW_TOKEN!==env.SHOP_RESEARCH_TOKEN&&independentReviewReady(env)),awesome_revision:1,learn_revision:3,awesome_enabled:env.SHOP_AWESOME==='1',handbook_revision:5,handbook_ui_revision:7,handbook_enabled:env.SHOP_HANDBOOK==='1',radar_benefits_revision:12,chatgpt_collection_revision:CATALOG_REVISION,chatgpt_collection_mode:'chatgpt-only',legacy_catalog_autonomous_enabled:false,radar_benefits_enabled:env.SHOP_RADAR_BENEFITS==='1',skill_release:env.SHOP_SKILL_RELEASE===REVIEWED_SKILL_RELEASE?REVIEWED_SKILL_RELEASE:null,db_bound:!!env.DB,assets_bound:!!env.ASSETS});
  if(req.method==='GET'&&['/search','/favorites','/explore.css','/explore.js'].includes(path))return asset(req,env,['/search','/favorites'].includes(path)?'/explore.html':path);
  if(req.method==='GET'&&['/benefits','/benefits.css','/benefits.js'].includes(path))return asset(req,env,path==='/benefits'?'/benefits.html':path);
  if(req.method==='GET'&&path.startsWith('/benefits/go/')){
    const unavailable=(status)=>new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>福利暂不可用 · 外快</title><meta property="og:site_name" content="外快 WAIKUAI"><link rel="icon" type="image/svg+xml" href="/waikuai-icon.svg?v=7"><link rel="stylesheet" href="/v8-core.css?v=8.6"><body class="sf-public"><main><h1>福利暂不可用</h1><p>资源可能已撤回、过期或暂时无法核实。</p><a href="/benefits">返回免费领 →</a></main></body></html>',{status,headers:{...security,'Content-Type':'text/html; charset=utf-8'}});
    if(!env.DB)return unavailable(503);try{const dest=await benefitDestination(env.DB,path.slice('/benefits/go/'.length));return dest?new Response(null,{status:302,headers:{...security,Location:dest}}):unavailable(410)}catch{return unavailable(503)}
  }
  if(path==='/api/benefits/click'){
    if(req.method!=='POST')return json({error:'不支持此操作'},405);
    if(!sameOrigin(req))return json({error:'来源验证失败'},403);
    if(!env.DB)return json({error:'福利统计暂不可用'},503);
    let d;try{d=await body(req)}catch{return json({error:'请求无效'},400)}
    try{return await recordBenefitClick(env.DB,d,json)}catch{return json({error:'福利统计暂不可用'},503)}
  }
  if(path==='/api/collection/status'&&req.method==='GET'){
   if(!env.DB)return json({error:'采集状态暂不可用'},503);
   try{return json(await catalogStatus(env.DB,catalogFlags(env)))}catch{return json({error:'采集状态暂不可用'},503)}
  }
  if(path==='/api/benefits/sync-status'&&req.method==='GET'){
   if(!env.DB||env.SHOP_RADAR_BENEFITS!=='1')return json({enabled:false});
   try{const control=await collectionStatus(env.DB);return json({enabled:true,...await radarStatus(env.DB),schedule_utc:null,retry_schedule_utc:null,collection_mode:'chatgpt-request',legacy_autonomous_enabled:false,chatgpt_collection:control})}catch{return json({error:'福利同步记录暂不可用'},503)}
  }
  if(path==='/api/benefits'&&req.method==='GET'){
   if(!env.DB)return json({error:'福利目录暂不可用'},503);
   try{
    const useRadar=env.SHOP_RADAR_BENEFITS==='1';
    const response=await publicBenefits(env.DB,json,undefined,u.searchParams.get('offset'),u.searchParams.get('id'),u.searchParams.get('q')||'',u.searchParams.get('category')||'',useRadar?RADAR_ORIGIN:'',{kind:u.searchParams.get('kind'),period:u.searchParams.get('period'),sort:u.searchParams.get('sort'),limit:u.searchParams.get('limit'),ids:u.searchParams.get('ids'),channel:u.searchParams.get('channel'),tag:u.searchParams.get('tag')});
    if(!response.ok)return response;const data=await response.json();return json(await attachBenefitExperience(env.DB,data,u.searchParams.has('id')));
   }catch{return json({error:'福利目录暂不可用'},503)}
  }
  if(req.method==='GET'&&path==='/orders'&&env.SHOP_PUBLIC_REFRESH==='1')return new Response(null,{status:302,headers:{...security,Location:'/account'}});
  if(req.method==='GET'&&['/api/learn','/api/learn/status'].includes(path)){
   if(!env.DB||env.SHOP_AWESOME!=='1')return json({error:'教程来源暂不可用'},503);
   try{if(path.endsWith('/status'))return json({...await learnStatus(env.DB),collection_mode:'chatgpt-request',legacy_autonomous_enabled:false});
    const result=await publicLearn(env.DB);return json({...result,lessons:await attachExtraExperience(env.DB,result.lessons,'learn')});
   }catch{return json({error:'教程来源读取失败'},503)}
  }
  if(req.method==='GET'&&['/api/awesome','/api/awesome/status'].includes(path)){
   if(!env.DB||env.SHOP_AWESOME!=='1')return json({error:'学习资源暂不可用'},503);
   try{if(path.endsWith('/status'))return json({...await awesomeStatus(env.DB),collection_mode:'archived-research-index',legacy_autonomous_enabled:false,interval_seconds:null});
    const data=await publicAwesome(env.DB,u.searchParams);return data?json(data):json({error:'筛选参数无效'},400);
   }catch{return json({error:'学习资源读取失败'},503)}
  }
  if((req.method==='GET'||req.method==='HEAD')&&['/awesome.js','/awesome.css','/learn.js','/learn.css','/learn-lessons-v1.json'].includes(path))return asset(req,env,path);
  if(path==='/api/opportunities/feedback'){
   if(!env.DB)return json({error:'反馈暂不可用'},503);
   try{
    if(req.method==='GET')return await opportunityFeedbackSummary(env.DB,u.searchParams.get('id'),json);
    if(req.method==='POST'){
     if(!sameOrigin(req))return json({error:'请求来源无效'},403);
     if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))return json({error:'JSON required'},400);
     return await recordOpportunityFeedback(env.DB,JSON.parse(await readResearchRaw(req,1024)),json);
    }
    return json({error:'不支持此操作'},405);
   }catch{return json({error:'反馈暂不可用'},400)}
  }
  if(req.method==='GET'&&path==='/api/opportunities'){if(!env.DB)return json({error:'研究目录暂不可用'},503);try{return await publicOpportunityList(env.DB,u.searchParams,json)}catch{return json({error:'研究目录暂不可用'},503)}}
  if(req.method==='GET'&&['/research','/research.js','/research.css'].includes(path))return asset(req,env,path==='/research'?'/research.html':path);
  if(req.method==='GET'&&path==='/api/experience/schema')return json(experienceSchema);
  if(req.method==='GET'&&path==='/api/experience/source'){const kind=u.searchParams.get('kind');if(!env.DB||kind==='handbook'&&env.SHOP_HANDBOOK!=='1'||kind==='learn'&&env.SHOP_AWESOME!=='1')return json({error:'source unavailable'},503);try{return await experienceSource(env.DB,u.searchParams.get('id'),json,kind,env.SHOP_RADAR_BENEFITS==='1'?RADAR_ORIGIN:'')}catch{return json({error:'source unavailable'},503)}}
  if(req.method==='GET'&&path==='/api/experience/public'){const id=u.searchParams.get('id')||'';if(!env.DB||id.startsWith('learn-')&&env.SHOP_AWESOME!=='1')return json({error:'source unavailable'},503);try{return await publicExtraExperience(env.DB,id,json)}catch{return json({error:'analysis unavailable'},503)}}
  const experienceImage=path.match(/^\/api\/experience\/image\/(ch[0-9]{4,6}\.md|(?:material-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|learn-[a-z0-9][a-z0-9-]{1,79}|opp-[a-z0-9][a-z0-9-]{2,79})\/([1-9][0-9]{0,3})\/([a-f0-9]{64})$/);
  if(req.method==='GET'&&experienceImage){if(!env.DB||experienceImage[1].endsWith('.md')&&env.SHOP_HANDBOOK!=='1'||experienceImage[1].startsWith('learn-')&&env.SHOP_AWESOME!=='1')return new Response(null,{status:404,headers:security});try{return await publicExperienceImage(env.DB,experienceImage[1],Number(experienceImage[2]),experienceImage[3],security,env.SHOP_RADAR_BENEFITS==='1'?RADAR_ORIGIN:'')}catch{return new Response(null,{status:404,headers:security})}}
  if(req.method==='GET'&&path==='/experience-render.js')return asset(req,env,path);
  if(req.method==='GET'&&['/api/handbook','/api/handbook/status'].includes(path)){
   if(!env.DB||env.SHOP_HANDBOOK!=='1')return json({error:'副业来源目录暂不可用'},503);
   try{if(path.endsWith('/status'))return json({...await handbookStatus(env.DB),schedule_utc:null,collection_mode:'chatgpt-request',legacy_autonomous_enabled:false});
    const data=await publicHandbook(env.DB,u.searchParams);return data?json(data):json({error:'筛选参数无效'},400);
   }catch{return json({error:'副业来源目录读取失败'},503)}
  }
  if((req.method==='GET'||req.method==='HEAD')&&['/source-links','/handbook.js','/handbook.css'].includes(path))return asset(req,env,path==='/source-links'?'/source-links.html':path);
  // Retired visual assets are not application routes and must not redirect to administrator login.
  if((req.method==='GET'||req.method==='HEAD')&&["/design-v1.css","/design-v4.css","/store.css","/desk-illustration.svg","/approved-hero.webp","/approved-ops-hero.webp","/approved-thumbs.webp","/v4-book.webp","/v4-brand.webp","/v4-hero.webp","/v4-video.webp","/v4-workflow.webp","/waikuai-art-crop.webp","/waikuai-hero.svg"].includes(path))return new Response(null,{status:404,headers:security});
  if(req.method==='GET'&&['/','/account','/resources','/tools','/orders','/request','/insights','/insights.css','/insights.js','/editorial-public.js','/v8-core.css','/design-v8.css','/motion-v8.js','/waikuai-v8-art.svg','/duoyu.svg','/store.js','/duoyu-motion.js','/sidedo-wordmark.svg','/waikuai-icon.svg','/waikuai-ribbon.svg','/goods-store.js','/commerce-store.js'].includes(path))return asset(req,env,['/','/account','/resources','/tools','/orders','/request'].includes(path)?'/store.html':path==='/insights'?'/insights.html':path);
  if(req.method==='GET'&&(path==='/robots.txt'||path==='/sitemap.xml'||path.startsWith('/p/'))){if(!env.DB||!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return json({error:'服务暂未配置'},503);try{await initCustomers(env.DB);await initGoods(env.DB);await initGrowth(env.DB);await initCold(env.DB);return await publicContent(env.DB,req,security)}catch{return json({error:'商品页暂不可用'},503)}}
  if(path==='/api/payments/stripe'){if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16||!env.DB)return json({error:'服务未配置'},503);try{return await stripeWebhook(req,env,json,async db=>{await initCustomers(db);await initGoods(db)})}catch{return json({error:'付款通知暂时无法处理'},503)}}
  if(path==='/api/editorial/pdf-status'&&req.method==='GET'){if(!env.DB)return json({error:'文件收集记录暂不可用'},503);try{return await publisherPdfStatus(env.DB,env,json)}catch{return json({error:'文件收集记录暂不可用'},503)}}
  if(path==='/api/editorial/material-status'&&req.method==='GET'){if(!env.DB)return json({error:'资料同步记录暂不可用'},503);try{return await materialInboxStatus(env.DB,env,json)}catch{return json({error:'资料同步记录暂不可用'},503)}}
  if(path==='/api/editorial/skill-status'&&req.method==='GET'){if(!env.DB)return json({error:'运行记录暂不可用'},503);try{const response=await skillInboxStatus(env.DB,env,json);const status=await response.json();return json({...status,reviewed_release:await reviewedReleaseStatus(env.DB),historical_daily_release:await reviewedDailyExpansionStatus(env.DB)})}catch{return json({error:'运行记录暂不可用'},503)}}
  if(path==='/api/editorial/daily-status'&&req.method==='GET'){if(!env.DB)return json({error:'运行记录暂不可用'},503);try{return await dailyIntelStatus(env.DB,env,json)}catch{return json({error:'运行记录暂不可用'},503)}}
  if(req.method==='GET'&&/^\/api\/materials\/detail\/[a-f0-9-]{36}$/.test(path)){if(!env.DB)return json({error:'资料暂不可用'},503);try{return await publicKitDetail(env.DB,path.split('/').at(-1),json)}catch{return json({error:'资料暂不可用'},503)}}
  if(req.method==='GET'&&/^\/api\/editorial\/detail\/[a-f0-9-]{36}$/.test(path)){if(!env.DB)return json({error:'文章暂不可用'},503);try{return await publicEditorialDetail(env.DB,path.split('/').at(-1),json)}catch{return json({error:'文章暂不可用'},503)}}
  if(path==='/api/editorial'&&req.method==='GET'){if(!env.DB)return json({error:'资讯暂不可用'},503);try{return await publicEditorial(env.DB,json)}catch{return json({error:'资讯暂不可用'},503)}}
  const reviewImage=path.match(/^\/api\/(review|admin)\/experience\/image\/([a-f0-9]{64})$/);
  if(req.method==='GET'&&reviewImage&&reviewImage[1]==='review'){
   if(!env.DB||!env.SHOP_INDEPENDENT_REVIEW_TOKEN||env.SHOP_INDEPENDENT_REVIEW_TOKEN===env.SHOP_RESEARCH_TOKEN||!await independentReviewAuth(req,env))return json({error:'未授权独立内容审核'},401);
   return experienceImageResponse(env.DB,reviewImage[2],security);
  }
  if(path==='/api/review/experience/auto'){
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   if(!env.DB||env.SHOP_AUTONOMOUS_PUBLISH!=='1')return json({error:'未授权自动出版'},401);
   const scopedReview=!!env.SHOP_INDEPENDENT_REVIEW_TOKEN&&env.SHOP_INDEPENDENT_REVIEW_TOKEN!==env.SHOP_RESEARCH_TOKEN&&await independentReviewAuth(req,env);
   let authStage='';
   const publicationIdentity=!scopedReview&&env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1'&&await autonomousPublicationOIDC(req,fetch,Math.floor(Date.now()/1000),code=>{authStage=code});
   if(!scopedReview&&!publicationIdentity){if(authStage)console.warn('publication-oidc',authStage);return json({error:'未授权自动出版',...(authStage.startsWith('jwks-')?{diagnostic:authStage}:{})},authStage.startsWith('jwks-')?503:401);}
   try{return await autoPublishExperience(env.DB,JSON.parse(await readResearchRaw(req,32768)),json)}catch{return json({error:'自动出版失败'},400)}
  }
  if(path==='/api/review/experience'){
   // New catalog publication requires a genuinely separate configured reviewer credential.
   if(!env.DB||!env.SHOP_INDEPENDENT_REVIEW_TOKEN||env.SHOP_INDEPENDENT_REVIEW_TOKEN===env.SHOP_RESEARCH_TOKEN||!await independentReviewAuth(req,env))return json({error:'未授权独立内容审核'},401);
   try{if(req.method==='GET')return await experienceReviewQueue(env.DB,json);if(req.method==='POST')return await decideExperience(env.DB,await researchBody(req),json);return json({error:'仅支持GET/POST'},405)}catch{return json({error:'加工审核失败'},400)}
  }
  if(path==='/api/review/editorial-revision'){
   if(!env.DB||!await independentReviewAuth(req,env))return json({error:'未授权独立审核发布'},401);
   if(req.method!=='POST')return json({error:'仅支持审核提交'},405);
   try{return await applyEditorialRevision(env.DB,JSON.parse(await readResearchRaw(req,196608)),json,Date.now(),env.SHOP_CONTENT_QUALITY_V2==='1')}catch{return json({error:'修订提交失败'},400)}
  }
  if(path==='/api/review/content'){
   if(!env.DB||!await independentReviewAuth(req,env))return json({error:'未授权独立审核发布'},401);
   if(req.method!=='POST')return json({error:'仅支持审核提交'},405);
   try{return await independentReviewBatch(env.DB,JSON.parse(await readResearchRaw(req,196608)),json,Date.now(),env.SHOP_CONTENT_QUALITY_V2==='1')}catch{return json({error:'独立审核提交失败'},400)}
  }
  if(path==='/api/research/catalog-refresh'){
   if(!env.DB||!await researchAuth(req,env))return json({error:'未授权采集同步'},401);
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   try{const d=JSON.parse(await readResearchRaw(req,2048));const r=await requestCatalogs(env.DB,d,Math.floor(Date.now()/1000),fetch,catalogFlags(env));return json(r,r.state==='invalid-request'?400:200)}catch{return json({error:'采集请求失败'},503)}
  }
  if(path==='/api/research/radar-refresh'){
   if(!env.DB||env.SHOP_RADAR_BENEFITS!=='1'||!await researchAuth(req,env))return json({error:'未授权福利同步'},401);
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   return json({error:'旧福利单独触发已停用，请使用统一采集接口'},410);
  }
  if(path.startsWith('/api/research/')){
   const manifest=req.method==='POST'&&['/api/research/inbox','/api/research/material-inbox','/api/research/experience','/api/research/experience/image','/api/research/experience/receipts','/api/research/opportunity-source'].includes(path);
   let oidcStage='';
   if(!env.DB||!await researchAuth(req,env)&&!(manifest&&env.SHOP_CONTENT_OIDC==='1'&&await contentOIDC(req,fetch,Math.floor(Date.now()/1000),code=>{oidcStage=code}))){
    // No token or claim values in logs. Public response only distinguishes temporary verifier outage.
    if(oidcStage)console.warn('content-oidc',oidcStage);
    const unavailable=oidcStage.startsWith('jwks-');
    return json({error:unavailable?'研究身份验证服务暂不可用':'未授权研究同步',...(unavailable?{diagnostic:oidcStage}:{})},unavailable?503:401);
   }
   const file=path.match(/^\/api\/research\/file\/([a-f0-9]{64})$/);
   try{
    if(file&&req.method==='PUT'){const target=new URL('/api/admin/library/file/'+file[1],req.url);return await adminLibrary(new Request(target,req),env,json,researchBody)}
    if(req.method!=='POST')return json({error:'仅支持研究入库'},405);
    if(path==='/api/research/inbox'||path==='/api/research/material-inbox')return await ingestResearchManifest(env.DB,req,path.endsWith('/material-inbox')?'material':'editorial',json,Date.now(),env.SHOP_CONTENT_QUALITY_V2==='1');
    if(path==='/api/research/opportunity-source')return await registerOpportunitySource(env.DB,await readResearchRaw(req,12000),json);
    if(path==='/api/research/experience/receipts')return await experienceReceiptStatus(env.DB,await researchBody(req),json);
    if(path==='/api/research/experience/image')return await uploadExperienceImage(env.DB,JSON.parse(await readResearchRaw(req,120000)),json);
    if(path==='/api/research/experience'){const raw=await readResearchRaw(req,65536),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');const response=await submitExperience(env.DB,JSON.parse(raw),json);if(!response.ok)return response;const r=await response.json();await recordExperienceReceipt(env.DB,r,digest);return json({...r,request_sha256:digest});}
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
    const session=await verifiedOperatorSession(req,env.SHOP_PASSWORD);
    if(session){
      try{await revokeOperatorSession(env.DB,session)}catch{return json({error:'暂时无法退出，请稍后重试'},503)}
    }
    return redirectWithCookie(req,'',0);
  }
  if(!await auth(req,env)){
    if((path==='/admin'||path==='/admin/evolution'||path==='/admin/benefits'||path==='/admin/email-check'||path==='/admin/experience'||path==='/login')&&req.method==='GET')return loginPage();
    return json({error:'请先登录'},401);
  }
  if(path.startsWith('/api/admin/')&&!['GET','HEAD','OPTIONS'].includes(req.method)&&!sameOrigin(req))return json({error:'来源验证失败'},403);
  if(path==='/login'&&req.method==='GET')return new Response(null,{status:303,headers:{...security,Location:'/admin/evolution'}});
  // Administrator-only acceptance path. Public customer auth flags are unchanged.
  if(req.method==='GET'&&path==='/admin/experience')return asset(req,env,'/experience-admin.html');
  if(req.method==='GET'&&path==='/admin/experience.js')return asset(req,env,'/experience-admin.js');
  if(req.method==='GET'&&path==='/admin/experience.css')return asset(req,env,'/experience-admin.css');
  if(req.method==='GET'&&path==='/admin/email-check')return asset(req,env,'/email-check.html');
  if(req.method==='GET'&&path==='/admin/email-check.js')return asset(req,env,'/email-check.js');
  if(path.startsWith('/api/admin/email-check/')){
    const op=path.slice('/api/admin/email-check/'.length);
    if(req.method!=='POST'||!['email-register','email-verify','email-login','email-resend','email-recover','email-reset','delete-account'].includes(op))return json({error:'不支持此操作'},405);
    if(!env.DB)return json({error:'缺少数据库绑定'},503);
    return customer(req,{...env,SHOP_AUTH_MODE:'email',SHOP_AUTH_SMTP_READY:'1'},{json,body,emailAcceptanceOperation:op});
  }
  if(path==='/api/admin/material-inbox/sync'){
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   if(!env.DB)return json({error:'缺少数据库绑定'},503);
   try{const d=await body(req);if(d.confirm!==true)return json({error:'请确认只导入待审资料'},400);const now=Date.now(),day=d.day??null;if(day!==null&&!materialRecoveryDays(now).includes(day))return json({error:'仅允许重试最近七个北京时间自然日'},400);return json(await pullMaterialInbox(env.DB,env,now,fetch,day,'manual'))}catch{return json({error:'资料同步失败'},503)}
  }
  if(path==='/api/admin/skill-inbox/sync'){
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   if(!env.DB)return json({error:'缺少数据库绑定'},503);
   try{const d=await body(req);if(d.confirm!==true)return json({error:'请确认仅同步待审内容'},400);return json(await pullSkillInbox(env.DB,env))}catch{return json({error:'同步失败，请检查运行回执'},503)}
  }
  if(req.method==='GET'&&path==='/admin/benefits')return asset(req,env,'/benefits.html');
  if(path==='/api/admin/benefits'||path.startsWith('/api/admin/benefits/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{return await adminBenefits(env.DB,path,req.method,req.method==='POST'?await body(req):null,json,undefined,u.searchParams.get('offset'))}catch{return json({error:'福利操作失败'},400)}}
  if(path==='/api/admin/library/pull-approved'&&req.method==='POST'){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{if((await body(req)).confirm!==true)return json({error:'请确认仅收集已登记出版社文件至私有待审库'},400);return json(await collectPublisherPdf(env.DB,env))}catch{return json({error:'文件收集失败'},503)}}
  if(path==='/api/admin/library'||path.startsWith('/api/admin/library/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{if(path==='/api/admin/library/attach'){await initCustomers(env.DB);await initGoods(env.DB)}return await adminLibrary(req,env,json,body)}catch{return json({error:'资料文件操作失败'},400)}}
  if(req.method==='GET'&&reviewImage&&reviewImage[1]==='admin'){if(!env.DB)return json({error:'缺少数据库'},503);return experienceImageResponse(env.DB,reviewImage[2],security)}
  if(req.method==='GET'&&path==='/api/admin/experience/inventory'){if(!env.DB)return json({error:'缺少数据库'},503);try{return await experienceAdminInventory(env.DB,u.searchParams,json)}catch{return json({error:'审核列表读取失败'},503)}}
  if(req.method==='GET'&&path==='/api/admin/experience/detail'){if(!env.DB)return json({error:'缺少数据库'},503);try{return await experienceAdminDetail(env.DB,u.searchParams.get('id'),Number(u.searchParams.get('version')),json)}catch{return json({error:'审核详情读取失败'},503)}}
  if(path==='/api/admin/experience'){if(!env.DB)return json({error:'缺少数据库'},503);try{if(req.method==='GET')return await experienceReviewQueue(env.DB,json);if(req.method==='POST')return await decideExperience(env.DB,await body(req),json);return json({error:'仅支持GET/POST'},405)}catch{return json({error:'加工审核失败'},400)}}
  if(path==='/api/admin/content/queue'&&req.method==='GET'){if(!env.DB)return json({error:'缺少数据库'},503);try{return await contentQueue(env.DB,json)}catch{return json({error:'内容审核队列读取失败'},503)}}
  if(path==='/api/admin/content/review'&&req.method==='POST'){if(!env.DB)return json({error:'缺少数据库'},503);try{return await reviewContentBatch(env.DB,await body(req),json)}catch{return json({error:'批量审核失败'},400)}}
  if(path==='/api/admin/editorial/feedback'&&req.method==='GET'){if(!env.DB)return json({error:'缺少数据库'},503);try{await initCustomers(env.DB);return json(await editorialFeedbackSummary(env.DB))}catch{return json({error:'反馈读取失败'},503)}}
  if(path==='/api/admin/editorial'||path.startsWith('/api/admin/editorial/')){if(!env.DB)return json({error:'缺少数据库绑定'},503);try{return await adminEditorial(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'资讯操作失败'},400)}}
  if(path==='/api/admin/commerce'||path.startsWith('/api/admin/commerce/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);await initGrowth(env.DB);await initCold(env.DB);return await adminCommerce(env.DB,env,path,req.method,req.method==='POST'?await body(req):{offers:u.searchParams.get('offers'),orders:u.searchParams.get('orders'),alerts:u.searchParams.get('alerts')},json,validateKit)}catch{return json({error:'商业订单操作失败'},400)}}
  if(path==='/api/admin/cold'||path.startsWith('/api/admin/cold/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);await initGrowth(env.DB);return await adminCold(env.DB,path,req.method,req.method==='POST'?await body(req):null,json)}catch{return json({error:'冷启动操作失败'},400)}}
  if(path==='/api/admin/versions'||path.startsWith('/api/admin/versions/')){if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);try{await initCustomers(env.DB);await initGoods(env.DB);return await adminVersions(env.DB,path,req.method,req.method==='POST'?await body(req):null,json,validateKit)}catch{return json({error:'版本管理操作失败'},400)}}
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
},async scheduled(event,env){if(!env.DB)return;if([DAILY_INTEL_CRON,SKILL_INBOX_CRON,RADAR_HOURLY_CRON].includes(event.cron)&&(env.SHOP_RADAR_BENEFITS==='1'||env.SHOP_HANDBOOK==='1'||env.SHOP_AWESOME==='1')){try{const t=Math.floor(event.scheduledTime/1000),flags=catalogFlags(env);await pullCollectionRequest(env.DB,t,fetch,(db,d,now,fetcher)=>requestCatalogs(db,d,now,fetcher,flags));}catch{console.warn('ChatGPT catalog request unavailable')}}if(event.cron===RADAR_HOURLY_CRON)return;if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return;if(event.cron===MATERIAL_INBOX_CRON){await pullMaterialInbox(env.DB,env,event.scheduledTime,fetch,null,'cron-independent');return;}if(event.cron===SKILL_INBOX_CRON||event.cron==='37 1,7,13 * * *'){if(env.SHOP_PUBLIC_REFRESH==='1')await applyReviewedRelease(env.DB,env,event.scheduledTime);await pullSkillInbox(env.DB,env,event.scheduledTime);await pullMaterialInbox(env.DB,env,event.scheduledTime,fetch,null,'cron-shared');await collectPublisherPdf(env.DB,env,event.scheduledTime);return;}if(event.cron===DAILY_INTEL_CRON){await dailyIntel(env.DB,env,event.scheduledTime);return;}await retryEmailDeletions(env.DB,env);await init(env.DB);const record=await runCycle(env.DB,new Date(event.scheduledTime));await produce(env.DB,record.day,record.snapshot.requests);await runAI(env.DB,env,record.day,validateKit);await scanMarket(env.DB,env,record);await runCold(env.DB,env,record.day,validateKit);await initCold(env.DB);await prepareOffers(env.DB,validateKit);}};
