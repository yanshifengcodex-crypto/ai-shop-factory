import {pilotAdmin} from './pilot.mjs';
import {experienceReviewQueue,decideExperience,experienceAdminInventory,experienceAdminDetail} from './experience-enrichment.mjs';
import {experienceImageResponse} from './experience-presentation.mjs';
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
import {adminLibrary} from './library.mjs';
import {contentQueue,reviewContentBatch} from './content-ops.mjs';
import {pullSkillInbox} from './skill-inbox.mjs';
import {pullMaterialInbox,materialRecoveryDays} from './material-inbox.mjs';
import {collectPublisherPdf} from './publisher-pdf-pull.mjs';
import {security,json,asset,body} from './http.mjs';
import {agentAdmin} from './agent-credentials.mjs';
import {initProjects as init} from './project-routes.mjs';

// Must be called only after operatorGate has accepted this request.
export async function adminRoute(req,env,u,path){
  if(path==='/api/admin/pilot')return pilotAdmin(req,env);
  if(req.method==='GET'&&path==='/admin/pilot')return asset(req,env,'/pilot-admin.html');
  if(req.method==='GET'&&path==='/admin/pilot.js')return asset(req,env,'/pilot-admin.js');
  if(req.method==='GET'&&path==='/admin/agent-credentials')return asset(req,env,'/agent-credentials.html');
  if(req.method==='GET'&&path==='/admin/agent-credentials.js')return asset(req,env,'/agent-credentials.js');
  if(path==='/api/admin/agent-credentials'||path==='/api/admin/agent-credentials/revoke'||path==='/api/admin/agent-credentials/pair')return agentAdmin(req,env,path);
  const reviewImage=path.match(/^\/api\/(review|admin)\/experience\/image\/([a-f0-9]{64})$/);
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
  return null;
}
