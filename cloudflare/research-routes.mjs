import {submitExperience,experienceReviewQueue,decideExperience,recordExperienceReceipt,experienceReceiptStatus,autoPublishExperience,registerOpportunitySource} from './experience-enrichment.mjs';
import {uploadExperienceImage,experienceImageResponse} from './experience-presentation.mjs';
import {requestCatalogs} from './chatgpt-catalogs.mjs';
import {catalogFlags} from './scheduled-maintenance.mjs';
import {applyEditorialRevision} from './editorial-revisions.mjs';
import {adminLibrary} from './library.mjs';
import {researchAuth,researchBody,ingestResearch,ingestResearchManifest,readResearchRaw} from './research-ingest.mjs';
import {independentReviewAuth,independentReviewBatch} from './content-ops.mjs';
import {contentOIDC,autonomousPublicationOIDC} from './content-oidc.mjs';
import {security,json} from './http.mjs';
import {agentIngestAuth} from './agent-credentials.mjs';
import {knowledgePoolRoute} from './knowledge-pool.mjs';
import {opportunitySourceStatus} from './experience-enrichment.mjs';

// Scoped research, independent review and publication credentials remain separate.
export async function researchRoute(req,env,path){
  // A paired client proves possession of its own scoped credential, not the old shared secret.
  if(path==='/api/research/agent-status'){
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   if(!await agentIngestAuth(req,env,path))return json({error:'未授权 Agent'},401);
   return json({state:'active',scope:'content-ingest-only',pairing_revision:1});
  }
  if(['/api/research/knowledge/list','/api/research/knowledge/ingest','/api/research/knowledge/progress','/api/research/opportunity-source/status'].includes(path)){
   // Explicitly scoped paired agents only. No public, legacy research or review fallback.
   if(req.method!=='POST')return json({error:'仅支持POST'},405);
   if(!await agentIngestAuth(req,env,path))return json({error:'未授权 Agent'},401);
   if(path==='/api/research/opportunity-source/status'){try{return await opportunitySourceStatus(env.DB,await researchBody(req),json)}catch{return json({error:'来源查询失败'},400)}}
   return knowledgePoolRoute(req,env,path);
  }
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
   if(!env.DB||!await researchAuth(req,env)&&!await agentIngestAuth(req,env,path)&&!(manifest&&env.SHOP_CONTENT_OIDC==='1'&&await contentOIDC(req,fetch,Math.floor(Date.now()/1000),code=>{oidcStage=code}))){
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
  return null;
}
