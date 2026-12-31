// Handbook first vertical slice; reusable rich presentation contract. Original catalog stays authoritative.
import {normalizePresentation,normalizeEvidence,ensureExperienceImages,initExperienceImages,imageRefs,experienceImageResponse,publicPresentation,normalizeMarkdownDraft,markdownImages,publicMarkdownDraft} from './experience-presentation.mjs';
import {initHandbook} from './handbook.mjs';
import {evaluateAutonomousReview} from './autonomous-publication.mjs';
import {publicBenefitGuard,initBenefits} from './benefits.mjs';
import {initLearn,SOURCES} from './learn-sources.mjs';
import {initGoods,validateKit} from './goods.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const enc=new TextEncoder();
const hash=async (alg,text)=>Array.from(new Uint8Array(await crypto.subtle.digest(alg,enc.encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
const handbookID=s=>typeof s==='string'&&/^ch[0-9]{4,6}\.md$/.test(s);
const benefitID=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const learnID=s=>typeof s==='string'&&/^learn-[a-z0-9][a-z0-9-]{1,79}$/.test(s);
const materialID=s=>typeof s==='string'&&s.startsWith('material-')&&benefitID(s.slice(9));
const opportunityID=s=>typeof s==='string'&&/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(s);
const extraID=s=>learnID(s)||materialID(s)||opportunityID(s);
const idOK=s=>handbookID(s)||benefitID(s)||extraID(s);
const textOK=(s,min=1,max=1000)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max;
const listOK=(a,min,max,cap=1000)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&a.every(x=>textOK(x,3,cap));
const sensitive=/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=)/i;
export async function initExperience(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_experience_drafts(id TEXT NOT NULL,version INTEGER NOT NULL,source_version TEXT NOT NULL,digest TEXT NOT NULL,payload TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(id,version))").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_experience_reviews(id TEXT NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL,decision TEXT NOT NULL,note TEXT NOT NULL,reviewed INTEGER NOT NULL,PRIMARY KEY(id,version))").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_experience_ingest_receipts(id TEXT NOT NULL,version INTEGER NOT NULL,request_sha TEXT NOT NULL,digest TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(id,version,request_sha))").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_experience_revocations(id TEXT NOT NULL,version INTEGER NOT NULL,note TEXT NOT NULL,revoked INTEGER NOT NULL,PRIMARY KEY(id,version))").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_opportunity_sources(id TEXT PRIMARY KEY,source_sha TEXT NOT NULL,url TEXT NOT NULL,record TEXT NOT NULL,created INTEGER NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_experience_auto_reviews(id TEXT NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL,packet_sha TEXT NOT NULL,score INTEGER NOT NULL,reviewed INTEGER NOT NULL,PRIMARY KEY(id,version))").run();
}
// Both archived SHA-256 and Git blob SHA-1 are checked against the actual stored body.
async function source(db,id){
 if(opportunityID(id)){const r=await q(db,'SELECT source_sha,url FROM sf_opportunity_sources WHERE id=?',id).first();return r?{url:r.url,read_sha:r.source_sha,opportunity_sha:r.source_sha}:null}
 if(extraID(id))return extraSource(db,id);
 if(benefitID(id)){await initBenefits(db);return q(db,'SELECT v.*,v.source AS url,'+benefitVersion('v')+' AS read_sha FROM sf_benefits v WHERE v.id=? AND '+benefitActive('v'),id).first()}
 await initHandbook(db);
 return q(db,"SELECT i.name,i.url,i.read_sha,b.markdown FROM sf_handbook_index i JOIN sf_handbook_body b ON b.name=i.name AND b.sha=i.read_sha WHERE i.name=? AND i.active=1 AND i.title<>'' AND i.read_sha=i.sha",id).first();
}
const handbookGuard="EXISTS(SELECT 1 FROM sf_handbook_index i JOIN sf_handbook_body b ON b.name=i.name AND b.sha=i.read_sha WHERE i.name=? AND i.active=1 AND i.title<>'' AND i.read_sha=i.sha AND i.read_sha=?)";
const benefitFields=['title','provider','summary','conditions','category','source','claim','promoted','expires'];
const benefitVersion=a=>'json_array('+benefitFields.map(k=>a+'.'+k).join(',')+')';
const benefitActive=a=>a+".active=1 AND ("+a+".expires IS NULL OR "+a+".expires>CAST(strftime('%s','now') AS INTEGER)) AND "+publicBenefitGuard(a+".");
const benefitGuard="EXISTS(SELECT 1 FROM sf_benefits v WHERE v.id=? AND "+benefitActive('v')+" AND "+benefitVersion('v')+"=?)";
// The reviewed learn manifest is authoritative. Static SQL literal is generated only
// from the in-repository allowlist; no untrusted identifier or SQL is interpolated.
const learnManifest=SOURCES.flatMap(s=>s.docs.map(([path,sha,id])=>({id,source:s.id,sha,url:'https://github.com/'+s.repo+'/blob/main/'+path.split('/').map(encodeURIComponent).join('/')})));
const manifestSQL="'"+JSON.stringify(learnManifest).replaceAll("'","''")+"'";
const learnEligible=a=>"EXISTS(SELECT 1 FROM json_each("+manifestSQL+") m WHERE json_extract(m.value,'$.id')="+a+".id AND json_extract(m.value,'$.source')="+a+".source AND json_extract(m.value,'$.sha')="+a+".sha)";
const learnVersion=a=>'json_array('+a+'.source,'+a+'.sha,'+a+'.license,'+a+'.markdown)';
const materialVersion=a=>'json_array('+a+'.version,'+a+'.title,'+a+'.summary,'+a+'.payload)';
const learnGuard="EXISTS(SELECT 1 FROM sf_learn_documents v WHERE 'learn-'||v.id=? AND "+learnEligible('v')+" AND "+learnVersion('v')+"=?)";
const materialGuard="EXISTS(SELECT 1 FROM sf_goods v WHERE 'material-'||v.id=? AND v.state='published' AND "+materialVersion('v')+"=?)";
const opportunityGuard='EXISTS(SELECT 1 FROM sf_opportunity_sources v WHERE v.id=? AND v.source_sha=?)';
const guardFor=id=>opportunityID(id)?opportunityGuard:benefitID(id)?benefitGuard:learnID(id)?learnGuard:materialID(id)?materialGuard:handbookGuard;
const currentSourceSQL=(id,version)=>"(EXISTS(SELECT 1 FROM sf_opportunity_sources v WHERE v.id="+id+" AND v.source_sha="+version+") OR EXISTS(SELECT 1 FROM sf_handbook_index i JOIN sf_handbook_body b ON b.name=i.name AND b.sha=i.read_sha WHERE i.name="+id+" AND i.active=1 AND i.title<>'' AND i.sha=i.read_sha AND i.read_sha="+version+") OR EXISTS(SELECT 1 FROM sf_benefits v WHERE v.id="+id+" AND "+benefitActive('v')+" AND "+benefitVersion('v')+"="+version+") OR EXISTS(SELECT 1 FROM sf_learn_documents v WHERE 'learn-'||v.id="+id+" AND "+learnEligible('v')+" AND "+learnVersion('v')+"="+version+") OR EXISTS(SELECT 1 FROM sf_goods v WHERE 'material-'||v.id="+id+" AND v.state='published' AND "+materialVersion('v')+"="+version+"))";
const initSourceTables=async db=>{await initHandbook(db);await initBenefits(db);await initLearn(db);await initGoods(db)};
const sourceHash=async row=>row.opportunity_sha|| (row.markdown===undefined?hash('SHA-256',row.read_sha):hash('SHA-1','blob '+enc.encode(row.markdown).length+'\0'+row.markdown));
const canonicalSource=(id)=>'https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/'+encodeURIComponent('程序员的副业赚钱宝典')+'/'+id;
function normalize(d){
 if(!d||!(d.kind==='handbook'&&handbookID(d.source_id)&&/^[a-f0-9]{40}$/.test(d.source_sha||'')&&d.source_url===canonicalSource(d.source_id)||d.kind==='benefit'&&d.schema_version===3&&benefitID(d.source_id)&&/^[a-f0-9]{64}$/.test(d.source_sha||'')&&typeof d.source_url==='string'&&d.source_url.startsWith('https://')||(d.kind==='learn'&&learnID(d.source_id)||d.kind==='material'&&materialID(d.source_id)||d.kind==='opportunity'&&opportunityID(d.source_id))&&d.schema_version===3&&/^[a-f0-9]{64}$/.test(d.source_sha||'')&&typeof d.source_url==='string'&&d.source_url.startsWith('https://'))||!Number.isSafeInteger(d.editorial_version)||d.editorial_version<1||d.editorial_version>1000||d.schema_version!==3&&!['research-only','review-required'].includes(d.review_status)||!textOK(d.title,5,120))throw Error('invalid-draft');
 if(d.schema_version===3){const out=normalizeMarkdownDraft(d);if(sensitive.test(JSON.stringify(out)))throw Error('sensitive-content');return out}
 const p=d.editorial_proposal;
 if(!p||!['audience','problem','deliverable','verification','stop_condition','cost','monetization'].every(k=>textOK(p[k],5,1000))||!listOK(p.steps,3,10,600)||!listOK(d.unknowns,1,10,600)||!Array.isArray(d.source_facts)||d.source_facts.length<1||d.source_facts.length>8||!d.source_facts.every(f=>textOK(f?.claim,5,600)&&textOK(f?.evidence,5,600)))throw Error('missing-evidence-or-action');
 const out={kind:'handbook',source_id:d.source_id,source_sha:d.source_sha,source_url:d.source_url,editorial_version:d.editorial_version,title:d.title,source_facts:d.source_facts.map(f=>({claim:f.claim,evidence:f.evidence})),editorial_proposal:{audience:p.audience,problem:p.problem,deliverable:p.deliverable,steps:p.steps,verification:p.verification,stop_condition:p.stop_condition,cost:p.cost,monetization:p.monetization},unknowns:d.unknowns};
 if(d.schema_version===2){const allowed=['schema_version','kind','source_id','source_sha','source_url','editorial_version','review_status','title','source_facts','editorial_proposal','unknowns','presentation'];if(Object.keys(d).some(k=>!allowed.includes(k))||Object.keys(p).some(k=>!['audience','problem','deliverable','verification','stop_condition','cost','monetization','steps'].includes(k)))throw Error('unknown-fields');out.schema_version=2;out.source_facts=d.source_facts.map(normalizeEvidence);out.presentation=normalizePresentation(d.presentation)}else if(d.schema_version!==undefined||d.presentation!==undefined)throw Error('unsupported-schema');
 if(sensitive.test(JSON.stringify(out)))throw Error('sensitive-content');
 return out;
}
export async function submitExperience(db,d,json,now=Date.now()){
 let v;try{v=normalize(d)}catch{return json({error:'invalid-experience-draft'},400)}
 await initExperience(db);
 const row=await source(db,v.source_id);
 if(!row)return json({error:'source-not-current'},409);
 const fingerprint=await sourceHash(row);
 const versionOK=v.kind!=='handbook'||[fingerprint,'archive:'+await hash('SHA-256',row.markdown)].includes(row.read_sha);
 if(fingerprint!==v.source_sha||!versionOK||row.url!==v.source_url)return json({error:'source-version-mismatch'},409);
 if(!await ensureExperienceImages(db,markdownImages(v)))return json({error:'missing-image-assets'},409);
 const payload=JSON.stringify(v),digest=await hash('SHA-256',payload);
 const prior=await q(db,'SELECT digest FROM sf_experience_drafts WHERE id=? AND version=?',v.source_id,v.editorial_version).first();
 if(prior)return prior.digest===digest?json({state:'stored-draft',duplicate:true,id:v.source_id,version:v.editorial_version,digest,published:false,database_verified:true}):json({error:'version-already-used'},409);
 const r=await q(db,"INSERT INTO sf_experience_drafts SELECT ?,?,?,?,?,? WHERE "+guardFor(v.source_id)+" AND (SELECT COUNT(*) FROM sf_experience_drafts)<10000 AND COALESCE((SELECT MAX(version) FROM sf_experience_drafts WHERE id=?),0)<? ON CONFLICT DO NOTHING",v.source_id,v.editorial_version,row.read_sha,digest,payload,Math.floor(now/1000),v.source_id,row.read_sha,v.source_id,v.editorial_version).run();
 const saved=await q(db,'SELECT digest,payload FROM sf_experience_drafts WHERE id=? AND version=?',v.source_id,v.editorial_version).first();
 return r.meta.changes===1&&saved?.digest===digest&&saved.payload===payload?json({state:'stored-draft',id:v.source_id,version:v.editorial_version,digest,published:false,database_verified:true}):json({error:'stale-or-capacity'},409);
}
export async function experienceReviewQueue(db,json){
 await initExperience(db);await initSourceTables(db);
 const rows=(await db.prepare("SELECT d.id,d.version,d.digest,d.payload,d.created FROM sf_experience_drafts d LEFT JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version WHERE r.id IS NULL AND "+currentSourceSQL('d.id','d.source_version')+" ORDER BY d.created,d.id,d.version LIMIT 30").all()).results;
 return json({items:rows.map(x=>({...x,payload:JSON.parse(x.payload)})),limit:30});
}
export async function decideExperience(db,d,json,now=Date.now()){
 if(!idOK(d?.id)||!Number.isSafeInteger(d.version)||d.version<1||!(/^[a-f0-9]{64}$/.test(d.digest||''))||!['approve','reject','revoke'].includes(d.decision)||!textOK(d.note,10,1000)||sensitive.test(d.note))return json({error:'invalid-review'},400);
 if(d.decision==='approve'&&(!d.checks||!['source','claims','rights','quality'].every(k=>d.checks[k]===true)))return json({error:'review-checks-required'},400);
 await initExperience(db);
 const row=await q(db,'SELECT source_version,digest FROM sf_experience_drafts WHERE id=? AND version=?',d.id,d.version).first();
 if(!row||row.digest!==d.digest)return json({error:'draft-or-digest-mismatch'},409);
 const t=Math.floor(now/1000);
 if(d.decision==='revoke'){
  const result=await q(db,"INSERT INTO sf_experience_revocations SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM sf_experience_reviews WHERE id=? AND version=? AND decision='approve') ON CONFLICT DO NOTHING",d.id,d.version,d.note,t,d.id,d.version).run();
  return result.meta.changes?json({state:'revoked',published:false}):json({error:'not-approved-or-already-revoked'},409);
 }
 await initSourceTables(db);
 const guard=d.decision==='approve'?' WHERE '+guardFor(d.id)+' AND NOT EXISTS(SELECT 1 FROM sf_experience_reviews WHERE id=? AND version>? AND decision=\'approve\')':'';
 const args=d.decision==='approve'?[d.id,row.source_version,d.id,d.version]:[];
 const result=await q(db,'INSERT INTO sf_experience_reviews SELECT ?,?,?,?,?,?'+guard+' ON CONFLICT DO NOTHING',d.id,d.version,d.digest,d.decision,d.note,t,...args).run();
 return result.meta.changes?json({state:d.decision==='approve'?'approved':'rejected',approved:d.decision==='approve',public_readback_required:d.decision==='approve'}):json({error:'stale-or-already-reviewed'},409);
}

// Separate scope and exact immutable receipt. No arbitrary author-side approval.
export async function autoPublishExperience(db,p,json,now=Date.now()){
 if(!idOK(p?.id)||!Number.isSafeInteger(p.version)||p.version<1||p.version>1000||!/^[a-f0-9]{64}$/.test(p.digest||'')||!/^[a-f0-9]{64}$/.test(p.request_sha256||''))return json({error:'invalid-auto-review'},400);
 await initExperience(db);await initSourceTables(db);
 const row=await q(db,'SELECT d.payload,d.source_version,d.digest FROM sf_experience_drafts d JOIN sf_experience_ingest_receipts x ON x.id=d.id AND x.version=d.version AND x.digest=d.digest WHERE d.id=? AND d.version=? AND d.digest=? AND x.request_sha=?',p.id,p.version,p.digest,p.request_sha256).first();
 if(!row)return json({error:'exact-receipt-required'},409);
 const article=JSON.parse(row.payload),verdict=evaluateAutonomousReview(p,article,now);
 if(!verdict.eligible)return json({state:'held',reason:verdict.reason,published:false},409);
 const packetSHA=await hash('SHA-256',JSON.stringify(p)),t=Math.floor(now/1000);
 // Bind public readback to the exact receipt-verified D1 draft, without exporting the private body.
 const publicImages=article.images.map(i=>i.asset_sha).sort();
 const readback={public_readback_sha256:await hash('SHA-256',JSON.stringify([article.title,article.editorial_version,article.markdown,publicImages])),public_image_sha256:publicImages};
 if(!await ensureExperienceImages(db,markdownImages(article)))return json({error:'missing-image-assets'},409);
 const guard=guardFor(p.id);
 // One atomic D1 batch; existing rejection, revocation and newer version block
 // automated publication. Never change a human decision or resurrect a revoked draft.
 const prior=await q(db,'SELECT a.packet_sha,r.decision,z.revoked FROM sf_experience_auto_reviews a JOIN sf_experience_reviews r ON r.id=a.id AND r.version=a.version AND r.digest=a.digest LEFT JOIN sf_experience_revocations z ON z.id=a.id AND z.version=a.version WHERE a.id=? AND a.version=?',p.id,p.version).first();
 if(prior){
  const current=await q(db,'SELECT 1 AS ok WHERE '+guard,p.id,row.source_version).first();
  const newer=await q(db,'SELECT 1 AS ok FROM sf_experience_drafts WHERE id=? AND version>? LIMIT 1',p.id,p.version).first();
  return prior.packet_sha===packetSHA&&prior.decision==='approve'&&prior.revoked==null&&current?.ok&&!newer?json({state:'already-approved',id:p.id,version:p.version,digest:p.digest,score:verdict.score,mode:'ai-policy-review',public_readback_required:true,...readback}):json({error:'review-conflict'},409);
 }
 const conditions=guard+" AND NOT EXISTS(SELECT 1 FROM sf_experience_drafts WHERE id=? AND version>?) AND NOT EXISTS(SELECT 1 FROM sf_experience_reviews WHERE id=? AND version=?) AND NOT EXISTS(SELECT 1 FROM sf_experience_revocations WHERE id=? AND version=?)";
 const args=[p.id,row.source_version,p.id,p.version,p.id,p.version,p.id,p.version];
 const a=q(db,"INSERT INTO sf_experience_auto_reviews SELECT ?,?,?,?,?,? WHERE "+conditions+" ON CONFLICT DO NOTHING",p.id,p.version,p.digest,packetSHA,verdict.score,t,...args);
 const b=q(db,"INSERT INTO sf_experience_reviews SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sf_experience_auto_reviews WHERE id=? AND version=? AND digest=? AND packet_sha=?) ON CONFLICT DO NOTHING",p.id,p.version,p.digest,'approve','AI policy review v1: '+p.note,t,p.id,p.version,p.digest,packetSHA);
 const results=await db.batch([a,b]);
 if(results[0]?.meta?.changes!==1||results[1]?.meta?.changes!==1)return json({error:'review-conflict'},409);
 return json({state:'approved',id:p.id,version:p.version,digest:p.digest,score:verdict.score,mode:'ai-policy-review',public_readback_required:true,...readback});
}

// Only most recent approved version for exact current source; revocation never
// silently resurrects an earlier version. No draft/review notes are public.
export const experienceColumn="(SELECT CASE WHEN EXISTS(SELECT 1 FROM sf_experience_revocations z WHERE z.id=d.id AND z.version=d.version) THEN NULL ELSE d.payload END FROM sf_experience_drafts d JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version AND r.digest=d.digest AND r.decision='approve' WHERE d.id=i.name AND d.source_version=i.read_sha AND i.read_sha=i.sha AND b.sha=i.read_sha ORDER BY d.version DESC LIMIT 1) AS experience";
export function withExperience(row,detail=false){
 const {experience,...rest}=row;
 if(!experience)return rest;
 try{const d=JSON.parse(experience);if(d.schema_version===3)return {...rest,experience:publicMarkdownDraft(d,detail)};const p=d.editorial_proposal,presentation=publicPresentation(d.presentation,d.source_id,d.editorial_version,detail);return {...rest,experience:detail?{...d,...(presentation?{presentation}:{})}:{title:d.title,editorial_version:d.editorial_version,audience:p.audience,deliverable:p.deliverable,cost:p.cost,...(presentation?{presentation}:{})}}}catch{return rest}
}

export async function experienceSource(db,id,json,kind='handbook',sourceFilter=''){
 if(!(kind==='handbook'&&handbookID(id)||kind==='benefit'&&benefitID(id)||kind==='learn'&&learnID(id)||kind==='material'&&materialID(id)))return json({error:'invalid-source'},400);
 await initExperience(db);
 const row=await source(db,id);if(!row||kind==='benefit'&&sourceFilter&&row.source!==sourceFilter)return json({error:'source-not-current'},404);
 const fingerprint=await sourceHash(row);
 const latest=await q(db,'SELECT COALESCE(MAX(version),0) AS latest FROM sf_experience_drafts WHERE id=?',id).first();
 return json({kind,source_id:id,source_sha:fingerprint,source_url:row.url,...(kind==='handbook'?{markdown:row.markdown}:kind==='benefit'?{source_record:Object.fromEntries(benefitFields.map(k=>[k,row[k]]))}:{source_record:row.record}),next_editorial_version:latest.latest+1});
}
export async function publicExperienceImage(db,id,version,sha,headers,sourceFilter=''){
 if(!idOK(id)||!Number.isSafeInteger(version)||version<1)return new Response(null,{status:404,headers});
 await initExperience(db);
 const r=extraID(id)?await extraPublicRow(db,id):benefitID(id)?await benefitImageRow(db,id,sourceFilter):await q(db,'SELECT '+experienceColumn+' FROM sf_handbook_index i JOIN sf_handbook_body b ON b.name=i.name AND b.sha=i.read_sha WHERE i.name=? AND i.active=1 AND i.title<>\'\'',id).first();
 try{const d=JSON.parse(r?.experience||'null');if(d?.editorial_version===version&&imageRefs(markdownImages(d)).includes(sha))return await experienceImageResponse(db,sha,headers)}catch{}
 return new Response(null,{status:404,headers});
}

export async function recordExperienceReceipt(db,r,requestSHA){
 const existing=await q(db,'SELECT digest FROM sf_experience_drafts WHERE id=? AND version=?',r.id,r.version).first();
 if(existing?.digest!==r.digest)throw Error('draft-readback-mismatch');
 await q(db,'INSERT INTO sf_experience_ingest_receipts VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',r.id,r.version,requestSHA,r.digest,Math.floor(Date.now()/1000)).run();
 const saved=await q(db,'SELECT digest FROM sf_experience_ingest_receipts WHERE id=? AND version=? AND request_sha=?',r.id,r.version,requestSHA).first();
 if(saved?.digest!==r.digest)throw Error('receipt-readback-mismatch');
}
export async function experienceReceiptStatus(db,d,json){
 if(!Array.isArray(d?.items)||!d.items.length||d.items.length>100||!d.items.every(x=>idOK(x?.id)&&Number.isSafeInteger(x.version)&&x.version>=1&&x.version<=1000&&/^[a-f0-9]{64}$/.test(x.request_sha256||'')))return json({error:'invalid-receipt-query'},400);
 await initExperience(db);await initSourceTables(db);
 const rows=(await q(db,"SELECT x.id,x.version,x.request_sha AS request_sha256,x.digest,CASE WHEN "+currentSourceSQL('d.id','d.source_version')+" THEN 'stored-draft' ELSE 'stored-stale' END AS state FROM sf_experience_ingest_receipts x JOIN sf_experience_drafts d ON d.id=x.id AND d.version=x.version AND d.digest=x.digest JOIN json_each(?) j ON x.id=json_extract(j.value,'$.id') AND x.version=json_extract(j.value,'$.version') AND x.request_sha=json_extract(j.value,'$.request_sha256')",JSON.stringify(d.items)).all()).results;
 return json({items:rows,scope:'ingestion-only'});
}

const benefitExperienceColumn="(SELECT CASE WHEN EXISTS(SELECT 1 FROM sf_experience_revocations z WHERE z.id=d.id AND z.version=d.version) THEN NULL ELSE d.payload END FROM sf_experience_drafts d JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version AND r.digest=d.digest AND r.decision='approve' WHERE d.id=v.id AND d.source_version="+benefitVersion('v')+" ORDER BY d.version DESC LIMIT 1) AS experience";
async function benefitImageRow(db,id,filter){await initBenefits(db);return q(db,'SELECT '+benefitExperienceColumn+' FROM sf_benefits v WHERE v.id=? AND '+benefitActive('v')+" AND (?='' OR v.source=?)",id,filter,filter).first()}
export async function attachBenefitExperience(db,data,detail=false){
 if(!Array.isArray(data?.items)||!data.items.length)return data;
 await initExperience(db);
 const ids=JSON.stringify(data.items.map(x=>x.id).filter(benefitID));
 const rows=(await q(db,'SELECT v.id,'+benefitExperienceColumn+' FROM sf_benefits v WHERE '+benefitActive('v')+' AND v.id IN (SELECT value FROM json_each(?))',ids).all()).results;
 const lookup=new Map(rows.map(x=>[x.id,x.experience]));
 return {...data,items:data.items.map(x=>lookup.get(x.id)?withExperience({...x,experience:lookup.get(x.id)},detail):x)};
}

// Shared source-bound adapter for reviewed original tutorials and published public kits.
// Never expose internal goods basis, private attachments or claimed-only historical versions.
async function extraSource(db,id){
 if(learnID(id)){
  await initLearn(db);
  const def=learnManifest.find(x=>'learn-'+x.id===id);if(!def)return null;
  const row=await q(db,'SELECT v.markdown,v.license,v.sha,'+learnVersion('v')+' AS read_sha FROM sf_learn_documents v WHERE v.id=? AND v.source=? AND v.sha=?',def.id,def.source,def.sha).first();
  if(!row)return null;
  const actual=await hash('SHA-1','blob '+enc.encode(row.markdown).length+'\0'+row.markdown);
  if(actual!==def.sha)return null;
  return {url:def.url,read_sha:row.read_sha,record:{lesson_id:def.id,markdown:row.markdown,license:row.license}};
 }
 if(materialID(id)){
  await initGoods(db);
  const key=id.slice(9);
  const row=await q(db,'SELECT v.version,v.payload,'+materialVersion('v')+" AS read_sha FROM sf_goods v WHERE v.id=? AND v.state='published'",key).first();
  if(!row)return null;
  return {url:'https://aiwaik.cn/p/'+key,read_sha:row.read_sha,record:{material_id:key,version:row.version,kit:validateKit(JSON.parse(row.payload))}};
 }
 return null;
}
const extraApproved="SELECT CASE WHEN EXISTS(SELECT 1 FROM sf_experience_revocations z WHERE z.id=d.id AND z.version=d.version) THEN NULL ELSE d.payload END AS experience FROM sf_experience_drafts d JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version AND r.digest=d.digest AND r.decision='approve' WHERE d.id=? AND "+currentSourceSQL('d.id','d.source_version')+" ORDER BY d.version DESC LIMIT 1";
async function extraPublicRow(db,id){await initSourceTables(db);return q(db,extraApproved,id).first()}
export async function publicExtraExperience(db,id,json){
 if(!extraID(id))return json({error:'invalid-source'},400);
 await initExperience(db);
 const row=await extraPublicRow(db,id);
 return json({experience:row?.experience?withExperience(row,true).experience:null});
}
export async function attachExtraExperience(db,items,kind){
 if(!Array.isArray(items)||!items.length)return items;
 const ids=items.filter(x=>kind!=='material'||x.state==='published').map(x=>kind+'-'+x.id).filter(extraID);
 if(!ids.length)return items;
 await initExperience(db);await initSourceTables(db);
 const rows=(await q(db,"SELECT d.id,CASE WHEN EXISTS(SELECT 1 FROM sf_experience_revocations z WHERE z.id=d.id AND z.version=d.version) THEN NULL ELSE d.payload END AS experience FROM sf_experience_drafts d JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version AND r.digest=d.digest AND r.decision='approve' WHERE d.id IN (SELECT value FROM json_each(?)) AND "+currentSourceSQL('d.id','d.source_version')+" ORDER BY d.id,d.version DESC",JSON.stringify(ids)).all()).results;
 const lookup=new Map();for(const x of rows)if(!lookup.has(x.id))lookup.set(x.id,x.experience);
 return items.map(x=>{const p=lookup.get(kind+'-'+x.id);return p?withExperience({...x,experience:p}):x});
}

// Operator-only inventory, including historical and stale drafts. Payloads are fetched individually.
const reviewInventorySQL="SELECT d.id,d.version,d.digest,d.created,json_extract(d.payload,'$.kind') AS kind,json_extract(d.payload,'$.title') AS title,r.decision,r.reviewed,z.revoked,CASE WHEN "+currentSourceSQL('d.id','d.source_version')+" THEN 1 ELSE 0 END AS source_current,CASE WHEN z.revoked IS NOT NULL THEN 'revoked' WHEN r.decision='reject' THEN 'rejected' WHEN NOT "+currentSourceSQL('d.id','d.source_version')+" THEN 'stale' WHEN r.decision='approve' AND EXISTS(SELECT 1 FROM sf_experience_drafts n JOIN sf_experience_reviews nr ON nr.id=n.id AND nr.version=n.version AND nr.digest=n.digest AND nr.decision='approve' WHERE n.id=d.id AND n.source_version=d.source_version AND n.version>d.version) THEN 'superseded' WHEN r.decision='approve' THEN 'approved' ELSE 'pending' END AS state FROM sf_experience_drafts d LEFT JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version LEFT JOIN sf_experience_revocations z ON z.id=d.id AND z.version=d.version";
export async function experienceAdminInventory(db,params,json){
 await initExperience(db);await initSourceTables(db);
 const kind=params.get('kind')||'',state=params.get('state')||'pending',offset=Number(params.get('offset')||0);
 if(!['','handbook','benefit','learn','material','opportunity'].includes(kind)||!['all','pending','approved','rejected','stale','revoked','superseded'].includes(state)||!Number.isSafeInteger(offset)||offset<0||offset>10000)return json({error:'invalid-filter'},400);
 const where=" WHERE (?='' OR kind=?) AND (?='all' OR state=?)",args=[kind,kind,state,state];
 const count=await q(db,'SELECT COUNT(*) AS n FROM ('+reviewInventorySQL+')'+where,...args).first();
 const rows=(await q(db,'SELECT * FROM ('+reviewInventorySQL+')'+where+' ORDER BY created DESC,id,version DESC LIMIT 20 OFFSET ?',...args,offset).all()).results;
 return json({items:rows,total:count.n,next_offset:offset+rows.length<count.n?offset+rows.length:null});
}
export async function experienceAdminDetail(db,id,version,json){
 if(!idOK(id)||!Number.isSafeInteger(version)||version<1||version>1000)return json({error:'invalid-draft'},400);
 await initExperience(db);await initSourceTables(db);
 const row=await q(db,'SELECT * FROM ('+reviewInventorySQL+') WHERE id=? AND version=?',id,version).first();
 if(!row)return json({error:'draft-not-found'},404);
 const draft=await q(db,'SELECT payload FROM sf_experience_drafts WHERE id=? AND version=?',id,version).first();
 const review=await q(db,'SELECT decision,note,reviewed FROM sf_experience_reviews WHERE id=? AND version=?',id,version).first();
 const revocation=await q(db,'SELECT note,revoked FROM sf_experience_revocations WHERE id=? AND version=?',id,version).first();
 return json({...row,payload:JSON.parse(draft.payload),review:review||null,revocation:revocation||null});
}

function validOpportunityURL(s){
 try{const u=new URL(s);return typeof s==='string'&&s.length<=2000&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.hostname.includes('.')&&!/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|\[|\d+\.\d+\.\d+\.\d+$)/i.test(u.hostname)&&!sensitive.test(s)}catch{return false}
}
// Immutable private discovery record; not publication or proof of factual claims.
export async function registerOpportunitySource(db,raw,json,now=Date.now()){
 let d;try{d=JSON.parse(raw)}catch{return json({error:'invalid-opportunity-source'},400)}
 const keys=['schema_version','id','title','primary_url','discovered_day','evidence_urls','research_summary'];
 if(!d||Object.keys(d).length!==keys.length||!keys.every(k=>Object.hasOwn(d,k))||d.schema_version!==1||!opportunityID(d.id)||!textOK(d.title,5,120)||!validOpportunityURL(d.primary_url)||!textOK(d.research_summary,30,2000)||sensitive.test(raw)||!/^\d{4}-\d{2}-\d{2}$/.test(d.discovered_day||'')||!Array.isArray(d.evidence_urls)||d.evidence_urls.length<2||d.evidence_urls.length>12||!d.evidence_urls.every(validOpportunityURL)||new Set(d.evidence_urls).size!==d.evidence_urls.length||!d.evidence_urls.includes(d.primary_url))return json({error:'invalid-opportunity-source'},400);
 const day=Date.parse(d.discovered_day+'T00:00:00Z');
 if(!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==d.discovered_day||day>now+86400000)return json({error:'invalid-discovery-date'},400);
 await initExperience(db);
 const fingerprint=await hash('SHA-256',raw);
 await q(db,"INSERT INTO sf_opportunity_sources SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_opportunity_sources)<10000 ON CONFLICT DO NOTHING",d.id,fingerprint,d.primary_url,JSON.stringify(d),Math.floor(now/1000)).run();
 const row=await q(db,'SELECT source_sha,url FROM sf_opportunity_sources WHERE id=?',d.id).first();
 if(row?.source_sha!==fingerprint||row.url!==d.primary_url)return json({error:'immutable-source-conflict'},409);
 return json({state:'stored-private-source',source_id:d.id,source_sha:fingerprint,source_url:row.url,database_verified:true,published:false});
}
// Private paired-agent lookup of immutable opportunity source and current next version.
export async function opportunitySourceStatus(db,d,json){
 if(!d||Object.keys(d).length!==1||!opportunityID(d.id))return json({error:'invalid-opportunity-source'},400);
 await initExperience(db);
 const row=await q(db,'SELECT source_sha,url FROM sf_opportunity_sources WHERE id=?',d.id).first();
 if(!row)return json({error:'source-not-current'},404);
 const latest=await q(db,'SELECT COALESCE(MAX(version),0) AS latest FROM sf_experience_drafts WHERE id=?',d.id).first();
 return json({kind:'opportunity',source_id:d.id,source_sha:row.source_sha,source_url:row.url,next_editorial_version:latest.latest+1,database_verified:true});
}
// The same visible-version predicate serves search and sitemap. Never fall back
// to an earlier approval when the current approved version is revoked.
const opportunityVisibleFrom=" FROM sf_opportunity_sources s JOIN sf_experience_drafts d ON d.id=s.id AND d.source_version=s.source_sha JOIN sf_experience_reviews r ON r.id=d.id AND r.version=d.version AND r.digest=d.digest AND r.decision='approve' WHERE d.version=(SELECT MAX(n.version) FROM sf_experience_drafts n JOIN sf_experience_reviews nr ON nr.id=n.id AND nr.version=n.version AND nr.digest=n.digest AND nr.decision='approve' WHERE n.id=d.id AND n.source_version=s.source_sha) AND NOT EXISTS(SELECT 1 FROM sf_experience_revocations z WHERE z.id=d.id AND z.version=d.version)";
export async function publicOpportunitySitemap(db){
 await initExperience(db);
 return (await db.prepare("SELECT d.id"+opportunityVisibleFrom+" ORDER BY d.id LIMIT 10000").all()).results.filter(r=>opportunityID(r.id));
}
const opportunityTopics=new Map([
 ['copy',['文案','话术','营销','邮件','推文','内容运营']],
 ['design',['插画','海报','设计','素材','动效','贴纸','剪辑','课件']],
 ['shop',['小店','门店','库存','报价','预约','商品','到货','商家','交付']],
 ['tools',['自动化','脚本','机器人','工作流','工具','插件','数据','表格']]
]);

export async function publicOpportunityList(db,params,json){
 await initExperience(db);
 const offset=Number(params.get('offset')||0),limit=Number(params.get('limit')||20),raw=params.get('q')||'';
 if(!Number.isSafeInteger(offset)||offset<0||offset>10000||!Number.isSafeInteger(limit)||limit<1||limit>40)return json({error:'invalid-page'},400);
 const topic=params.get('topic')||'';
 const topicTerms=opportunityTopics.get(topic);
 if(topic&&!topicTerms)return json({error:'invalid-topic'},400);
 const literal=raw.trim().toLowerCase().replace(/\s+/g,' '),query=literal.normalize('NFKC'),terms=literal?literal.split(' '):[];
 if(raw.length>100||query.length>100||terms.length>12)return json({error:'invalid-query'},400);
 const title="lower(COALESCE(json_extract(d.payload,'$.title'),''))";
 const content="lower(COALESCE(json_extract(d.payload,'$.title'),'')||' '||COALESCE(json_extract(d.payload,'$.summary'),'')||' '||COALESCE(json_extract(d.payload,'$.tags'),'')||' '||COALESCE(json_extract(d.payload,'$.markdown'),''))";
 // Chinese fullwidth punctuation must compare to both the exact stored title
 // and the NFKC form; applying NFKC only to query breaks full Chinese titles.
 // Fold only when a query contains the mapped punctuation to avoid unnecessary work.
 const symbols=[['：',':'],['，',','],['；',';'],['！','!'],['？','?'],['（','('],['）',')'],['［','['],['］',']'],['／','/'],['－','-'],['％','%'],['＋','+'],['＆','&'],['．','.']];
 const requiresFold=x=>symbols.some(([,ascii])=>x.includes(ascii));
 const folded=column=>symbols.reduce((expr,[wide,ascii])=>"replace("+expr+",'"+wide+"','"+ascii+"')",column);
 const filters=[],args=[];
 if(topicTerms){
  const topicText="COALESCE(json_extract(d.payload,'$.title'),'')||' '||COALESCE(json_extract(d.payload,'$.tags'),'')";
  filters.push(" AND ("+topicTerms.map(()=>"instr("+topicText+",?)>0").join(" OR ")+")");
  args.push(...topicTerms);
 }
 for(const term of terms){const normalized=term.normalize('NFKC'),col=requiresFold(normalized)?folded(content):content;
  if(normalized===term&&col===content){filters.push(" AND instr("+content+",?)>0");args.push(term)}
  else{filters.push(" AND (instr("+content+",?)>0 OR instr("+col+",?)>0)");args.push(term,normalized)}
 }
 const rankTitle=requiresFold(query)?folded(title):title;
 const rank=query?"CASE WHEN "+title+"=? OR "+rankTitle+"=? THEN 0 WHEN instr("+title+",?)>0 OR instr("+rankTitle+",?)>0 THEN 1 ELSE 2 END,":"";
 const rows=(await q(db,"SELECT d.id,d.payload,r.reviewed"+opportunityVisibleFrom+filters.join('')+" ORDER BY "+rank+"r.reviewed DESC,d.id LIMIT ? OFFSET ?",...args,...(query?[literal,query,literal,query]:[]),limit+1,offset).all()).results;
 return json({items:rows.slice(0,limit).map(r=>({id:r.id,reviewed:r.reviewed,...publicMarkdownDraft(JSON.parse(r.payload),false)})),next_offset:rows.length>limit?offset+limit:null,...(topic?{topic}:{})});
}


// Voluntary article-version feedback; no account, IP, free text or cross-article ID.
// Counts are unverified browser-session signals, NOT unique people or conversions.
async function initOpportunityFeedback(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_opportunity_feedback(id TEXT NOT NULL,version INTEGER NOT NULL,session_sha TEXT NOT NULL,day INTEGER NOT NULL,vote TEXT NOT NULL CHECK(vote IN ('useful','too-general','not-for-me')),PRIMARY KEY(id,version,session_sha))").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS sf_opportunity_feedback_day ON sf_opportunity_feedback(day,id,version)").run();
}
export async function recordOpportunityFeedback(db,d,json,now=Date.now()){
 if(!d||Object.keys(d).length!==4||!opportunityID(d.id)||!Number.isSafeInteger(d.version)||d.version<1||d.version>1000||typeof d.session!=='string'||!/^[a-f0-9]{32}$/.test(d.session)||!['useful','too-general','not-for-me'].includes(d.vote))return json({error:'invalid-feedback'},400);
 await initExperience(db);await initSourceTables(db);await initOpportunityFeedback(db);
 const day=Math.floor(now/86400000),sessionSHA=await hash('SHA-256',d.id+'|'+d.version+'|'+d.session);
 // The public source/version predicate is part of the write, not just a prior check.
 const visible="EXISTS(SELECT 1 FROM ("+extraApproved+") a WHERE json_extract(a.experience,'$.editorial_version')=?)";
 const prior=await q(db,"SELECT vote FROM sf_opportunity_feedback WHERE id=? AND version=? AND session_sha=? AND "+visible,d.id,d.version,sessionSHA,d.id,d.version).first();
 if(prior)return json({state:'already-recorded',vote:prior.vote});
 const batch=await db.batch([
 q(db,"DELETE FROM sf_opportunity_feedback WHERE day<?",day-29),
 q(db,"INSERT INTO sf_opportunity_feedback SELECT ?,?,?,?,? WHERE "+visible+" AND (SELECT COUNT(*) FROM sf_opportunity_feedback WHERE day=? AND id=?)<500 AND (SELECT COUNT(*) FROM sf_opportunity_feedback WHERE day=?)<5000 ON CONFLICT DO NOTHING",d.id,d.version,sessionSHA,day,d.vote,d.id,d.version,day,d.id,day)
 ]);
 if(batch[1]?.meta?.changes===1)return json({state:'recorded',vote:d.vote},201);
 const current=await q(db,"SELECT 1 AS ok WHERE "+visible,d.id,d.version).first();
 if(!current?.ok)return json({error:'article-not-public'},404);
 const duplicate=await q(db,"SELECT vote FROM sf_opportunity_feedback WHERE id=? AND version=? AND session_sha=?",d.id,d.version,sessionSHA).first();
 return duplicate?json({state:'already-recorded',vote:duplicate.vote}):json({error:'feedback-capacity'},429);
}
export async function opportunityFeedbackSummary(db,id,json,now=Date.now()){
 if(!opportunityID(id))return json({error:'invalid-source'},400);
 await initExperience(db);await initOpportunityFeedback(db);
 const r=await extraPublicRow(db,id);
 if(!r?.experience)return json({error:'article-not-public'},404);
 const version=JSON.parse(r.experience).editorial_version,day=Math.floor(now/86400000);
 const row=await q(db,"SELECT COUNT(*) AS responses,COALESCE(SUM(vote='useful'),0) AS useful,COALESCE(SUM(vote='too-general'),0) AS too_general,COALESCE(SUM(vote='not-for-me'),0) AS not_for_me FROM sf_opportunity_feedback WHERE id=? AND version=? AND day BETWEEN ? AND ?",id,version,day-29,day).first();
 const ready=row.responses>=10;
 return json({id,version,window_days:30,state:ready?'sample-available':'insufficient-sample',responses:row.responses,counts:ready?{useful:row.useful,too_general:row.too_general,not_for_me:row.not_for_me}:null,scope:'voluntary-unverified-browser-responses',unique_people:null,reading_completion:null,downloads:null});
}
