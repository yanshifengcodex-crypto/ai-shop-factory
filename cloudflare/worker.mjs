import {submitExperience,experienceReviewQueue,decideExperience,recordExperienceReceipt,experienceReceiptStatus,experienceAdminInventory,experienceAdminDetail,autoPublishExperience,registerOpportunitySource} from './experience-enrichment.mjs';
import {uploadExperienceImage,experienceImageResponse} from './experience-presentation.mjs';
import {requestCatalogs,CATALOG_REVISION} from './chatgpt-catalogs.mjs';
import {catalogFlags,scheduledMaintenance} from './scheduled-maintenance.mjs';
import {adminBenefits} from './benefits.mjs';
import {customer,initCustomers} from './customer.mjs';
import {adminGoods,initGoods,validateKit} from './goods.mjs';
import {adminAI} from './ai.mjs';
import {adminVersions} from './versions.mjs';
import {adminGrowth,initGrowth} from './growth.mjs';
import {adminCold,initCold} from './cold.mjs';
import {adminCommerce} from './commerce.mjs';
import {adminEvolution} from './evolution.mjs';
import {adminEditorial,editorialFeedbackSummary} from './editorial.mjs';
import {applyEditorialRevision} from './editorial-revisions.mjs';
import {adminLibrary} from './library.mjs';
import {researchAuth,researchBody,ingestResearch,ingestResearchManifest,readResearchRaw} from './research-ingest.mjs';
import {contentQueue,reviewContentBatch,independentReviewAuth,independentReviewReady,independentReviewBatch} from './content-ops.mjs';
import {contentOIDC,autonomousPublicationOIDC} from './content-oidc.mjs';
import {pullSkillInbox} from './skill-inbox.mjs';
import {pullMaterialInbox,materialRecoveryDays} from './material-inbox.mjs';
import {collectPublisherPdf} from './publisher-pdf-pull.mjs';
import {RELEASE as REVIEWED_SKILL_RELEASE,applyReviewedRelease,MATERIAL_RELEASE,applyReviewedMaterialRelease,CONTENT_EXPANSION,applyContentExpansion,applyReviewedDailyExpansion} from './reviewed-skill-release.mjs';
import {security,json,sameOrigin,asset,text,int,body} from './http.mjs';
import {operatorGate} from './operator-auth.mjs';
import {publicRoute} from './public-routes.mjs';
// Stable named exports for the domestic adapter and existing tests.
export {sameOrigin} from './http.mjs';
export {auth} from './operator-auth.mjs';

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
  if(path==='/health'&&req.method==='GET')return json({ok:true,edition:env.SHOP_RUNTIME||'cloud-preview',configured:!!env.SHOP_PASSWORD&&env.SHOP_PASSWORD.length>=16,revision:'dual-v9',ui_release:'v8-independent-r13',site_domain_revision:2,email_acceptance_revision:7,private_library_revision:1,material_inbox_revision:2,content_ingest_revision:8,research_secret_ready:typeof env.SHOP_RESEARCH_TOKEN==='string'&&env.SHOP_RESEARCH_TOKEN.length>=32&&env.SHOP_RESEARCH_TOKEN.length<=256,content_receipt_digest_revision:1,content_oidc_enabled:env.SHOP_CONTENT_OIDC==='1',content_batch_review_revision:1,independent_review_revision:2,independent_review_enabled:independentReviewReady(env),pdf_delivery_revision:1,publisher_pdf_review_enabled:env.SHOP_PUBLISHER_PDF_REVIEW==='1',public_experience_revision:3,experience_content_revision:7,opportunity_research_revision:1,opportunity_feedback_revision:1,experience_admin_revision:1,autonomous_publication_revision:3,publication_transport_revision:3,autonomous_publication_oidc_enabled:env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1',autonomous_publication_enabled:env.SHOP_AUTONOMOUS_PUBLISH==='1'&&(env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1'||!!env.SHOP_INDEPENDENT_REVIEW_TOKEN&&env.SHOP_INDEPENDENT_REVIEW_TOKEN!==env.SHOP_RESEARCH_TOKEN&&independentReviewReady(env)),awesome_revision:1,learn_revision:3,awesome_enabled:env.SHOP_AWESOME==='1',handbook_revision:5,handbook_ui_revision:7,handbook_enabled:env.SHOP_HANDBOOK==='1',radar_benefits_revision:12,chatgpt_collection_revision:CATALOG_REVISION,chatgpt_collection_mode:'chatgpt-only',legacy_catalog_autonomous_enabled:false,radar_benefits_enabled:env.SHOP_RADAR_BENEFITS==='1',skill_release:env.SHOP_SKILL_RELEASE===REVIEWED_SKILL_RELEASE?REVIEWED_SKILL_RELEASE:null,db_bound:!!env.DB,assets_bound:!!env.ASSETS});
  const publicResponse=await publicRoute(req,env,u,path);
  if(publicResponse!==null)return publicResponse;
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
  const operatorResponse=await operatorGate(req,env,path);
  if(operatorResponse!==null)return operatorResponse;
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
},scheduled:scheduledMaintenance};
