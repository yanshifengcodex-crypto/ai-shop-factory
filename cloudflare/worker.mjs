import {CATALOG_REVISION} from './chatgpt-catalogs.mjs';
import {scheduledMaintenance} from './scheduled-maintenance.mjs';
import {customer} from './customer.mjs';
import {independentReviewReady} from './content-ops.mjs';
import {RELEASE as REVIEWED_SKILL_RELEASE,applyReviewedRelease,MATERIAL_RELEASE,applyReviewedMaterialRelease,CONTENT_EXPANSION,applyContentExpansion,applyReviewedDailyExpansion} from './reviewed-skill-release.mjs';
import {security,json,body} from './http.mjs';
import {operatorGate} from './operator-auth.mjs';
import {publicRoute} from './public-routes.mjs';
import {researchRoute} from './research-routes.mjs';
import {adminRoute} from './admin-routes.mjs';
import {wechatRoute,wechatReady,WECHAT_AUTH_REVISION} from './wechat-auth.mjs';
import {projectRoute} from './project-routes.mjs';
export {sameOrigin} from './http.mjs';
export {auth} from './operator-auth.mjs';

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
  if(path==='/health'&&req.method==='GET')return json({ok:true,edition:env.SHOP_RUNTIME||'cloud-preview',configured:!!env.SHOP_PASSWORD&&env.SHOP_PASSWORD.length>=16,revision:'dual-v9',ui_release:'v8-independent-r17',wechat_auth_revision:WECHAT_AUTH_REVISION,wechat_auth_enabled:wechatReady(env),site_domain_revision:2,product_growth_revision:2,email_acceptance_revision:7,private_library_revision:1,material_inbox_revision:2,content_ingest_revision:8,research_secret_ready:typeof env.SHOP_RESEARCH_TOKEN==='string'&&env.SHOP_RESEARCH_TOKEN.length>=32&&env.SHOP_RESEARCH_TOKEN.length<=256,content_receipt_digest_revision:1,content_oidc_enabled:env.SHOP_CONTENT_OIDC==='1',content_batch_review_revision:1,independent_review_revision:2,independent_review_enabled:independentReviewReady(env),pdf_delivery_revision:1,publisher_pdf_review_enabled:env.SHOP_PUBLISHER_PDF_REVIEW==='1',public_experience_revision:3,experience_content_revision:7,opportunity_research_revision:1,opportunity_feedback_revision:1,experience_admin_revision:1,agent_credentials_revision:1,agent_pairing_revision:1,knowledge_pool_revision:1,direct_publication_revision:1,autonomous_publication_revision:3,publication_transport_revision:3,autonomous_publication_oidc_enabled:env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1',autonomous_publication_enabled:env.SHOP_AUTONOMOUS_PUBLISH==='1'&&(env.SHOP_AUTONOMOUS_PUBLISH_OIDC==='1'||!!env.SHOP_INDEPENDENT_REVIEW_TOKEN&&env.SHOP_INDEPENDENT_REVIEW_TOKEN!==env.SHOP_RESEARCH_TOKEN&&independentReviewReady(env)),awesome_revision:1,learn_revision:3,awesome_enabled:env.SHOP_AWESOME==='1',handbook_revision:5,handbook_ui_revision:7,handbook_enabled:env.SHOP_HANDBOOK==='1',radar_benefits_revision:15,chatgpt_collection_revision:CATALOG_REVISION,chatgpt_collection_mode:'chatgpt-only',legacy_catalog_autonomous_enabled:false,radar_benefits_enabled:env.SHOP_RADAR_BENEFITS==='1',skill_release:env.SHOP_SKILL_RELEASE===REVIEWED_SKILL_RELEASE?REVIEWED_SKILL_RELEASE:null,db_bound:!!env.DB,assets_bound:!!env.ASSETS});
  const publicResponse=await publicRoute(req,env,u,path);
  if(publicResponse!==null)return publicResponse;
  const wechatResponse=await wechatRoute(req,env,path);
  if(wechatResponse!==null)return wechatResponse;
  const researchResponse=await researchRoute(req,env,path);
  if(researchResponse!==null)return researchResponse;
  if(path.startsWith('/api/customer/'))return customer(req,env,{json,body});
  const operatorResponse=await operatorGate(req,env,path);
  if(operatorResponse!==null)return operatorResponse;
  const adminResponse=await adminRoute(req,env,u,path);
  if(adminResponse!==null)return adminResponse;
  if(!env.ASSETS&&!path.startsWith('/api/'))return json({error:'缺少静态资源 ASSETS 绑定'},503);
  if(!path.startsWith('/api/')){
    if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Method not allowed'},405);
    const r=await env.ASSETS.fetch(req);const headers=new Headers(r.headers);
    for(const [k,v] of Object.entries(security))headers.set(k,v);
    return new Response(r.body,{status:r.status,headers});
  }
  return projectRoute(req,env,path);
},scheduled:scheduledMaintenance};
