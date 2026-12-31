import {practiceFeedback} from './practice-metrics.mjs';
import {pilotPublic} from './pilot.mjs';
import {researchPublicPage} from './research-public.mjs';
import {learnStatus,publicLearn} from './learn-sources.mjs';
import {awesomeStatus,publicAwesome} from './awesome.mjs';
import {handbookStatus,publicHandbook} from './handbook.mjs';
import {experienceSource,publicExperienceImage,attachBenefitExperience,attachExtraExperience,publicExtraExperience,publicOpportunityList,recordOpportunityFeedback,opportunityFeedbackSummary} from './experience-enrichment.mjs';
import {experienceSchema} from './experience-presentation.mjs';
import {RADAR_ORIGIN,radarStatus} from './freebie-radar.mjs';
import {collectionStatus} from './chatgpt-collection.mjs';
import {catalogStatus} from './chatgpt-catalogs.mjs';
import {catalogFlags} from './scheduled-maintenance.mjs';
import {publicBenefits,recordBenefitClick,benefitDestination} from './benefits.mjs';
import {initCustomers} from './customer.mjs';
import {initGoods,publicKitDetail} from './goods.mjs';
import {initGrowth} from './growth.mjs';
import {initCold,publicContent} from './cold.mjs';
import {stripeWebhook} from './commerce.mjs';
import {publicEditorial,publicEditorialDetail} from './editorial.mjs';
import {readResearchRaw} from './research-ingest.mjs';
import {dailyIntelStatus} from './daily-intel.mjs';
import {skillInboxStatus} from './skill-inbox.mjs';
import {materialInboxStatus} from './material-inbox.mjs';
import {publisherPdfStatus} from './publisher-pdf-pull.mjs';
import {reviewedReleaseStatus,reviewedDailyExpansionStatus} from './reviewed-skill-release.mjs';
import {security,json,sameOrigin,asset,body} from './http.mjs';

// Only explicitly enumerated public routes are handled here. Unmatched requests continue to their original authorization boundary.
export async function publicRoute(req,env,u,path){
  if(path==='/api/practice/feedback')return practiceFeedback(req,env);
  if(path==='/api/pilot'||path==='/api/pilot/withdraw')return pilotPublic(req,env,path.endsWith('/withdraw'));
  if((req.method==='GET'||req.method==='HEAD')&&['/pilot','/pilot.js','/pilot.css'].includes(path))
   return asset(req,env,path==='/pilot'?'/pilot.html':path);
  if((req.method==='GET'||req.method==='HEAD')&&path==='/wechat-connect')return new Response(null,{status:302,headers:{...security,Location:'/account'}});
  if((req.method==='GET'||req.method==='HEAD')&&path==='/wechat-connect.js')return new Response(null,{status:404,headers:security});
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
    const id=u.searchParams.get('id');
    if(id!==null&&!/^[a-z0-9][a-z0-9-]{0,99}$/.test(id))return json({error:'教程编号无效'},400);
    const result=await publicLearn(env.DB);
    if(u.searchParams.get('view')==='cards')return json({lessons:result.lessons.map(({id,title,summary,category})=>({id,title,summary,category}))});
    const items=id===null?result.lessons:result.lessons.filter(lesson=>lesson.id===id);
    const lessons=await attachExtraExperience(env.DB,items,'learn');
    return json(id===null?{...result,lessons}:{lessons});
   }catch{return json({error:'教程来源读取失败'},503)}
  }
  if(req.method==='GET'&&['/api/awesome','/api/awesome/status'].includes(path)){
   if(!env.DB||env.SHOP_AWESOME!=='1')return json({error:'学习资源暂不可用'},503);
   try{if(path.endsWith('/status'))return json({...await awesomeStatus(env.DB),collection_mode:'archived-research-index',legacy_autonomous_enabled:false,interval_seconds:null});
    const data=await publicAwesome(env.DB,u.searchParams);return data?json(data):json({error:'筛选参数无效'},400);
   }catch{return json({error:'学习资源读取失败'},503)}
  }
  if((req.method==='GET'||req.method==='HEAD')&&['/learn.js','/learn.css','/learn-lessons-v1.json'].includes(path))return asset(req,env,path);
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
  if((req.method==='GET'||req.method==='HEAD')&&path==='/research'&&u.searchParams.has('id'))return researchPublicPage(req,env,u.searchParams.get('id'));
  if(req.method==='GET'&&['/research','/research.js','/research.css'].includes(path))return asset(req,env,path==='/research'?'/research.html':path);
  if(req.method==='GET'&&path==='/api/experience/schema')return json(experienceSchema);
  if(req.method==='GET'&&path==='/api/experience/source'){const kind=u.searchParams.get('kind');if(!env.DB||kind==='handbook'&&env.SHOP_HANDBOOK!=='1'||kind==='learn'&&env.SHOP_AWESOME!=='1')return json({error:'source unavailable'},503);try{return await experienceSource(env.DB,u.searchParams.get('id'),json,kind,env.SHOP_RADAR_BENEFITS==='1'?RADAR_ORIGIN:'')}catch{return json({error:'source unavailable'},503)}}
  if(req.method==='GET'&&path==='/api/experience/public'){const id=u.searchParams.get('id')||'';if(!env.DB||id.startsWith('learn-')&&env.SHOP_AWESOME!=='1')return json({error:'source unavailable'},503);try{return await publicExtraExperience(env.DB,id,json)}catch{return json({error:'analysis unavailable'},503)}}
  const experienceImage=path.match(/^\/api\/experience\/image\/(ch[0-9]{4,6}\.md|(?:material-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|learn-[a-z0-9][a-z0-9-]{1,79}|opp-[a-z0-9][a-z0-9-]{2,79})\/([1-9][0-9]{0,3})\/([a-f0-9]{64})$/);
  if(req.method==='GET'&&experienceImage){if(!env.DB||experienceImage[1].endsWith('.md')&&env.SHOP_HANDBOOK!=='1'||experienceImage[1].startsWith('learn-')&&env.SHOP_AWESOME!=='1')return new Response(null,{status:404,headers:security});try{return await publicExperienceImage(env.DB,experienceImage[1],Number(experienceImage[2]),experienceImage[3],security,env.SHOP_RADAR_BENEFITS==='1'?RADAR_ORIGIN:'')}catch{return new Response(null,{status:404,headers:security})}}
  if((req.method==='GET'||req.method==='HEAD')&&['/practice','/practice.js','/practice.css'].includes(path))return asset(req,env,path==='/practice'?'/practice.html':path);
  if(req.method==='GET'&&path==='/experience-render.js')return asset(req,env,path);
  if(req.method==='GET'&&['/api/handbook','/api/handbook/status'].includes(path)){
   if(!env.DB||env.SHOP_HANDBOOK!=='1')return json({error:'副业来源目录暂不可用'},503);
   try{if(path.endsWith('/status'))return json({...await handbookStatus(env.DB),schedule_utc:null,collection_mode:'chatgpt-request',legacy_autonomous_enabled:false});
    const data=await publicHandbook(env.DB,u.searchParams);return data?json(data):json({error:'筛选参数无效'},400);
   }catch{return json({error:'副业来源目录读取失败'},503)}
  }
  if((req.method==='GET'||req.method==='HEAD')&&['/source-links','/handbook.js','/handbook.css'].includes(path))return asset(req,env,path==='/source-links'?'/source-links.html':path);
  // Retired visual assets are not application routes and must not redirect to administrator login.
  if((req.method==='GET'||req.method==='HEAD')&&["/design-v1.css","/design-v4.css","/store.css","/desk-illustration.svg","/approved-hero.webp","/approved-ops-hero.webp","/approved-thumbs.webp","/v4-book.webp","/v4-brand.webp","/v4-hero.webp","/v4-video.webp","/v4-workflow.webp","/waikuai-art-crop.webp","/waikuai-hero.svg","/awesome.js","/awesome.css"].includes(path))return new Response(null,{status:404,headers:security});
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
  return null;
}
