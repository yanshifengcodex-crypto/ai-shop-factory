// Machine-readable rich editorial contract. No HTML, remote fetching or model calls.
const enc=new TextEncoder(),q=(db,s,...a)=>db.prepare(s).bind(...a);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const shaOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const text=(s,max,min=1)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max;
const keys=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
const strArray=(v,min,max,cap)=>Array.isArray(v)&&v.length>=min&&v.length<=max&&v.every(x=>text(x,cap));
const safeURL=s=>{try{const u=new URL(s);return text(s,1800)&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|\d+\.\d+\.\d+\.\d+$)/i.test(u.hostname)&&!/\.(?:local|internal|localhost)$/.test(u.hostname)}catch{return false}};
const imageRights=['original','licensed','public-domain'];
const imageKinds=['image/png','image/jpeg','image/webp'];
const linkRoles=['official','tool','reference','evidence'];
const secret=/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=)/i;
const props={text:{type:'string'},url:{type:'string',format:'uri',pattern:'^https://'},sha:{type:'string',pattern:'^[a-f0-9]{64}$'}};
const string=(max,min=1)=>({type:'string',minLength:min,maxLength:max});
const array=(items,min,max)=>({type:'array',items,minItems:min,maxItems:max});
const obj=(properties,required=Object.keys(properties))=>({type:'object',additionalProperties:false,properties,required});
const image=obj({asset_sha:props.sha,alt:string(160),caption:string(240),credit:string(240),rights:{enum:imageRights},source_url:{oneOf:[props.url,{type:'null'}]}},['asset_sha','alt','caption','credit','rights','source_url']);
const link=obj({label:string(80),url:props.url,role:{enum:linkRoles},description:string(240)});
const block=(type,p)=>obj({type:{const:type},...p});
const blocks=[block('heading',{text:string(100)}),block('paragraph',{text:string(2000)}),block('list',{items:array(string(500),1,12)}),block('steps',{items:array(string(500),1,12)}),block('table',{headers:array(string(80),2,5),rows:array(array(string(300),2,5),1,10)}),block('code',{language:string(30),text:string(2500)}),block('callout',{tone:{enum:['note','warning','tip']},text:string(600)}),block('image',{image}),block('link',{link})];
export const presentationSchema=obj({summary:string(280,10),tags:array(string(24),1,8),cover:{oneOf:[image,{type:'null'}]},blocks:array({oneOf:blocks},2,24),links:array(link,1,8)});
const legacyExperienceSchema={
 schema_version:2,implemented_kinds:['handbook'],planned_kinds:['benefit','learn','material'],
 submit:{method:'POST',path:'/api/research/experience',auth:'existing research bearer or designated main workflow OIDC',max_bytes:65536},
 image_upload:{method:'POST',path:'/api/research/experience/image',auth:'same as draft',max_binary_bytes:81920,body:obj({sha256:props.sha,mime:{enum:imageKinds},base64:string(109228)})},
 image_read:'/api/experience/image/{source_id}/{editorial_version}/{sha256}',
 source:{method:'GET',path:'/api/experience/source?kind=handbook&id=ch0001.md'},
 draft:{...obj({schema_version:{const:2},kind:{const:'handbook'},source_id:{type:'string',pattern:'^ch[0-9]{4,6}\\.md$'},source_sha:{type:'string',pattern:'^[a-f0-9]{40}$'},source_url:props.url,editorial_version:{type:'integer',minimum:1,maximum:1000},review_status:{enum:['research-only','review-required']},title:string(120,5),source_facts:array(obj({claim:string(600,5),evidence:string(600,5),url:props.url,checked_day:{type:'string',pattern:'^\\d{4}-\\d{2}-\\d{2}$'}}),1,8),editorial_proposal:obj({audience:string(1000,5),problem:string(1000,5),deliverable:string(1000,5),verification:string(1000,5),stop_condition:string(1000,5),cost:string(1000,5),monetization:string(1000,5),steps:array(string(600,3),3,10)}),unknowns:array(string(600,3),1,10),presentation:presentationSchema})},
 notes:['Every image must be uploaded before submitting a draft. No SVG, HTML, data URLs, remote image hotlinks, or arbitrary fetch.','Only approved exact current source versions expose images. Links are references; commercial claim links remain in the existing benefit authorization flow.','Maximum six distinct images per draft. No fabricated evidence, dates, costs or results.','Source facts URL and checked_day are mandatory in v2. Table cells must match header count. No raw HTML.','Server preserves and validates blocks; authoring and analysis belong to ChatGPT.']
};
function normalizeImage(v){
 if(!keys(v,['asset_sha','alt','caption','credit','rights','source_url'])||!shaOK(v.asset_sha)||!text(v.alt,160)||!text(v.caption,240)||!text(v.credit,240)||!imageRights.includes(v.rights)||!(safeURL(v.source_url)||v.source_url===null&&v.rights==='original'))throw Error('invalid-image-reference');
 return {asset_sha:v.asset_sha,alt:v.alt,caption:v.caption,credit:v.credit,rights:v.rights,source_url:v.source_url};
}
function normalizeLink(v){
 if(!keys(v,['label','url','role','description'])||!text(v.label,80)||!safeURL(v.url)||!linkRoles.includes(v.role)||!text(v.description,240))throw Error('invalid-link');
 return {label:v.label,url:v.url,role:v.role,description:v.description};
}
export function normalizePresentation(v){
 if(!keys(v,['summary','tags','cover','blocks','links'])||!text(v.summary,280,10)||!strArray(v.tags,1,8,24)||!Array.isArray(v.blocks)||v.blocks.length<2||v.blocks.length>24||!Array.isArray(v.links)||v.links.length<1||v.links.length>8)throw Error('invalid-presentation');
 const cover=v.cover===null?null:normalizeImage(v.cover),links=v.links.map(normalizeLink);
 const result=v.blocks.map(b=>{
  if(!b||typeof b.type!=='string')throw Error('invalid-block');
  const t=b.type;
  if(['heading','paragraph'].includes(t)&&keys(b,['type','text'])&&text(b.text,t==='heading'?100:2000))return {type:t,text:b.text};
  if(['list','steps'].includes(t)&&keys(b,['type','items'])&&strArray(b.items,1,12,500))return {type:t,items:b.items};
  if(t==='table'&&keys(b,['type','headers','rows'])&&strArray(b.headers,2,5,80)&&Array.isArray(b.rows)&&b.rows.length>=1&&b.rows.length<=10&&b.rows.every(r=>strArray(r,b.headers.length,b.headers.length,300)))return {type:t,headers:b.headers,rows:b.rows};
  if(t==='code'&&keys(b,['type','language','text'])&&text(b.language,30)&&text(b.text,2500))return {type:t,language:b.language,text:b.text};
  if(t==='callout'&&keys(b,['type','tone','text'])&&['note','warning','tip'].includes(b.tone)&&text(b.text,600))return {type:t,tone:b.tone,text:b.text};
  if(t==='image'&&keys(b,['type','image']))return {type:t,image:normalizeImage(b.image)};
  if(t==='link'&&keys(b,['type','link']))return {type:t,link:normalizeLink(b.link)};
  throw Error('invalid-block');
 });
 const out={summary:v.summary,tags:v.tags,cover,blocks:result,links};
 if(secret.test(JSON.stringify(out))||imageRefs(out).length>6||enc.encode(JSON.stringify(out)).length>40000)throw Error('presentation-limit');
 return out;
}
export function normalizeEvidence(f){
 if(!keys(f,['claim','evidence','url','checked_day'])||!text(f.claim,600,5)||!text(f.evidence,600,5)||!safeURL(f.url)||!(/^\d{4}-\d{2}-\d{2}$/.test(f.checked_day||'')))throw Error('invalid-evidence');
 const day=new Date(f.checked_day+'T00:00:00Z');
 if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==f.checked_day||f.checked_day>new Date(Date.now()+8*3600000).toISOString().slice(0,10))throw Error('invalid-evidence-day');
 return {claim:f.claim,evidence:f.evidence,url:f.url,checked_day:f.checked_day};
}
export const imageRefs=p=>p?[...new Set([p.cover?.asset_sha,...p.blocks.filter(b=>b.type==='image').map(b=>b.image.asset_sha)].filter(Boolean))]:[];
export async function initExperienceImages(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_experience_images(sha TEXT PRIMARY KEY,mime TEXT NOT NULL,base64 TEXT NOT NULL,bytes INTEGER NOT NULL,created INTEGER NOT NULL)").run()}
function rasterOK(b,mime){
 if(mime==='image/png'){if(b.length<45||![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)||String.fromCharCode(...b.slice(12,16))!=='IHDR'||String.fromCharCode(...b.slice(-8,-4))!=='IEND')return false;const v=new DataView(b.buffer,b.byteOffset,b.byteLength);return v.getUint32(8)===13&&v.getUint32(16)>0&&v.getUint32(16)<=2048&&v.getUint32(20)>0&&v.getUint32(20)<=2048;}
 if(mime==='image/jpeg')return b.length>128&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217;
 if(mime==='image/webp')return b.length>20&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(String.fromCharCode(...b.slice(12,16)))&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)===b.length-8;
 return false;
}
export async function uploadExperienceImage(db,d,json){
 if(!keys(d,['sha256','mime','base64'])||!shaOK(d.sha256)||!imageKinds.includes(d.mime)||typeof d.base64!=='string'||d.base64.length>109228||!(/^[A-Za-z0-9+/]+={0,2}$/.test(d.base64)))return json({error:'invalid-image'},400);
 let b;try{const raw=atob(d.base64);if(btoa(raw)!==d.base64)throw Error();b=Uint8Array.from(raw,c=>c.charCodeAt(0))}catch{return json({error:'invalid-image-encoding'},400)}
 if(b.length>81920||!rasterOK(b,d.mime)||await digest(b)!==d.sha256)return json({error:'image-bytes-or-digest-mismatch'},400);
 await initExperienceImages(db);
 await q(db,"INSERT INTO sf_experience_images SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_experience_images)<1000 ON CONFLICT DO NOTHING",d.sha256,d.mime,d.base64,b.length,Math.floor(Date.now()/1000)).run();
 const row=await q(db,'SELECT mime,bytes,base64 FROM sf_experience_images WHERE sha=?',d.sha256).first();
 if(!row||row.mime!==d.mime||row.bytes!==b.length||row.base64!==d.base64)return json({error:'image-capacity-or-conflict'},409);
 return json({state:'stored-private-image',sha256:d.sha256,bytes:b.length,mime:d.mime,published:false,database_verified:true});
}
export async function ensureExperienceImages(db,p){
 const refs=imageRefs(p);if(!refs.length)return true;await initExperienceImages(db);
 const r=await q(db,'SELECT sha FROM sf_experience_images WHERE sha IN (SELECT value FROM json_each(?))',JSON.stringify(refs)).all();
 return r.results.length===refs.length;
}
export async function experienceImageResponse(db,sha,headers){
 if(!shaOK(sha))return new Response(null,{status:404,headers});
 await initExperienceImages(db);
 const r=await q(db,'SELECT mime,base64 FROM sf_experience_images WHERE sha=?',sha).first();
 if(!r||!imageKinds.includes(r.mime))return new Response(null,{status:404,headers});
 return new Response(Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0)),{headers:{...headers,'Content-Type':r.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export function publicPresentation(p,id,version,detail){
 if(!p)return undefined;
 const image=i=>i?{...i,url:'/api/experience/image/'+id+'/'+version+'/'+i.asset_sha}:null;
 const basic={summary:p.summary,tags:p.tags,cover:image(p.cover)};
 return detail?{...basic,links:p.links,blocks:p.blocks.map(b=>b.type==='image'?{...b,image:image(b.image)}:b)}:basic;
}

// Markdown-first authoring. Keep media metadata separate from prose; legacy v1/v2 remain readable.
export const experienceSchema={...legacyExperienceSchema,schema_version:3,preferred_format:'markdown',implemented_kinds:['handbook','benefit'],planned_kinds:['learn','material'],accepted_schema_versions:[1,2,3],draft:obj({
 schema_version:{const:3},kind:{enum:['handbook','benefit']},source_id:{type:'string',pattern:'^(?:ch[0-9]{4,6}\\.md|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$'},source_sha:{type:'string',pattern:'^(?:[a-f0-9]{40}|[a-f0-9]{64})$'},source_url:props.url,editorial_version:{type:'integer',minimum:1,maximum:1000},title:string(120,5),markdown:string(50000,20),summary:string(280),tags:array(string(24),0,8),cover:{oneOf:[props.sha,{type:'null'}]},images:array(image,0,6)
},['schema_version','kind','source_id','source_sha','source_url','editorial_version','title','markdown']),legacy_v2_draft:legacyExperienceSchema.draft,notes:['Write free-form Markdown. No required headings, analysis fields or block arrays.','Standard headings, lists, emphasis, tables, quotes, fenced code, HTTPS links. Raw HTML is displayed as text; unsupported constructs remain text.','Use ![alt](asset:<sha256>) for uploaded pictures. images contains rights/credit/caption metadata only. Optional cover is an uploaded image SHA. No hotlinks or arbitrary network requests.','Source and verification context belong naturally in Markdown. Missing facts must not be invented. All drafts remain private until independent review.']};
export function normalizeMarkdownDraft(d){
 if(!keys(d,['schema_version','kind','source_id','source_sha','source_url','editorial_version','title','markdown','summary','tags','cover','images','review_status'])||!text(d.markdown,50000,20)||enc.encode(d.markdown).length>50000||secret.test(d.markdown))throw Error('invalid-markdown');
 if(d.review_status!==undefined&&!['research-only','review-required'].includes(d.review_status))throw Error('invalid-state');
 if(d.summary!==undefined&&!text(d.summary,280)||d.tags!==undefined&&!strArray(d.tags,0,8,24))throw Error('invalid-card');
 const images=d.images===undefined?[]:d.images;
 if(!Array.isArray(images)||images.length>6)throw Error('invalid-images');
 const normalized=images.map(normalizeImage),ids=new Set(normalized.map(x=>x.asset_sha));
 if(ids.size!==normalized.length)throw Error('duplicate-image');
 const cover=d.cover??null;if(cover!==null&&!ids.has(cover))throw Error('missing-cover');
 const refs=[...d.markdown.matchAll(/!\[[^\]\n]*\]\(asset:([a-f0-9]{64})\)/g)].map(m=>m[1]);
 if(refs.some(x=>!ids.has(x)))throw Error('missing-image-metadata');
 // Preserve Markdown bytes as authored. Do not rewrite or infer missing content.
 return {schema_version:3,kind:d.kind,source_id:d.source_id,source_sha:d.source_sha,source_url:d.source_url,editorial_version:d.editorial_version,title:d.title,markdown:d.markdown,summary:d.summary??'',tags:d.tags??[],cover,images:normalized};
}
export const markdownImages=d=>d.schema_version===3?{cover:null,blocks:d.images.map(image=>({type:'image',image}))}:d.presentation;
export function publicMarkdownDraft(d,detail){
 const images=d.images.map(i=>({...i,url:'/api/experience/image/'+d.source_id+'/'+d.editorial_version+'/'+i.asset_sha}));
 const basic={schema_version:3,title:d.title,editorial_version:d.editorial_version,summary:d.summary,tags:d.tags,cover:images.find(i=>i.asset_sha===d.cover)||null};
 return detail?{...basic,markdown:d.markdown,images}:basic;
}
},source_sha:{type:'string',pattern:'^(?:[a-f0-9]{40}|[a-f0-9]{64}),source_url:props.url,editorial_version:{type:'integer',minimum:1,maximum:1000},title:string(120,5),markdown:string(50000,20),summary:string(280),tags:array(string(24),0,8),cover:{oneOf:[props.sha,{type:'null'}]},images:array(image,0,6)
},['schema_version','kind','source_id','source_sha','source_url','editorial_version','title','markdown']),legacy_v2_draft:legacyExperienceSchema.draft,notes:['Write free-form Markdown. No required headings, analysis fields or block arrays.','Standard headings, lists, emphasis, tables, quotes, fenced code, HTTPS links. Raw HTML is displayed as text; unsupported constructs remain text.','Use ![alt](asset:<sha256>) for uploaded pictures. images contains rights/credit/caption metadata only. Optional cover is an uploaded image SHA. No hotlinks or arbitrary network requests.','Source and verification context belong naturally in Markdown. Missing facts must not be invented. All drafts remain private until independent review.']};
export function normalizeMarkdownDraft(d){
 if(!keys(d,['schema_version','kind','source_id','source_sha','source_url','editorial_version','title','markdown','summary','tags','cover','images','review_status'])||!text(d.markdown,50000,20)||enc.encode(d.markdown).length>50000||secret.test(d.markdown))throw Error('invalid-markdown');
 if(d.review_status!==undefined&&!['research-only','review-required'].includes(d.review_status))throw Error('invalid-state');
 if(d.summary!==undefined&&!text(d.summary,280)||d.tags!==undefined&&!strArray(d.tags,0,8,24))throw Error('invalid-card');
 const images=d.images===undefined?[]:d.images;
 if(!Array.isArray(images)||images.length>6)throw Error('invalid-images');
 const normalized=images.map(normalizeImage),ids=new Set(normalized.map(x=>x.asset_sha));
 if(ids.size!==normalized.length)throw Error('duplicate-image');
 const cover=d.cover??null;if(cover!==null&&!ids.has(cover))throw Error('missing-cover');
 const refs=[...d.markdown.matchAll(/!\[[^\]\n]*\]\(asset:([a-f0-9]{64})\)/g)].map(m=>m[1]);
 if(refs.some(x=>!ids.has(x)))throw Error('missing-image-metadata');
 // Preserve Markdown bytes as authored. Do not rewrite or infer missing content.
 return {schema_version:3,kind:d.kind,source_id:d.source_id,source_sha:d.source_sha,source_url:d.source_url,editorial_version:d.editorial_version,title:d.title,markdown:d.markdown,summary:d.summary??'',tags:d.tags??[],cover,images:normalized};
}
export const markdownImages=d=>d.schema_version===3?{cover:null,blocks:d.images.map(image=>({type:'image',image}))}:d.presentation;
export function publicMarkdownDraft(d,detail){
 const images=d.images.map(i=>({...i,url:'/api/experience/image/'+d.source_id+'/'+d.editorial_version+'/'+i.asset_sha}));
 const basic={schema_version:3,title:d.title,editorial_version:d.editorial_version,summary:d.summary,tags:d.tags,cover:images.find(i=>i.asset_sha===d.cover)||null};
 return detail?{...basic,markdown:d.markdown,images}:basic;
}
},source_url:props.url,editorial_version:{type:'integer',minimum:1,maximum:1000},title:string(120,5),markdown:string(50000,20),summary:string(280),tags:array(string(24),0,8),cover:{oneOf:[props.sha,{type:'null'}]},images:array(image,0,6)
},['schema_version','kind','source_id','source_sha','source_url','editorial_version','title','markdown']),legacy_v2_draft:legacyExperienceSchema.draft,notes:['Write free-form Markdown. No required headings, analysis fields or block arrays.','Standard headings, lists, emphasis, tables, quotes, fenced code, HTTPS links. Raw HTML is displayed as text; unsupported constructs remain text.','Use ![alt](asset:<sha256>) for uploaded pictures. images contains rights/credit/caption metadata only. Optional cover is an uploaded image SHA. No hotlinks or arbitrary network requests.','Source and verification context belong naturally in Markdown. Missing facts must not be invented. All drafts remain private until independent review.']};
export function normalizeMarkdownDraft(d){
 if(!keys(d,['schema_version','kind','source_id','source_sha','source_url','editorial_version','title','markdown','summary','tags','cover','images','review_status'])||!text(d.markdown,50000,20)||enc.encode(d.markdown).length>50000||secret.test(d.markdown))throw Error('invalid-markdown');
 if(d.review_status!==undefined&&!['research-only','review-required'].includes(d.review_status))throw Error('invalid-state');
 if(d.summary!==undefined&&!text(d.summary,280)||d.tags!==undefined&&!strArray(d.tags,0,8,24))throw Error('invalid-card');
 const images=d.images===undefined?[]:d.images;
 if(!Array.isArray(images)||images.length>6)throw Error('invalid-images');
 const normalized=images.map(normalizeImage),ids=new Set(normalized.map(x=>x.asset_sha));
 if(ids.size!==normalized.length)throw Error('duplicate-image');
 const cover=d.cover??null;if(cover!==null&&!ids.has(cover))throw Error('missing-cover');
 const refs=[...d.markdown.matchAll(/!\[[^\]\n]*\]\(asset:([a-f0-9]{64})\)/g)].map(m=>m[1]);
 if(refs.some(x=>!ids.has(x)))throw Error('missing-image-metadata');
 // Preserve Markdown bytes as authored. Do not rewrite or infer missing content.
 return {schema_version:3,kind:d.kind,source_id:d.source_id,source_sha:d.source_sha,source_url:d.source_url,editorial_version:d.editorial_version,title:d.title,markdown:d.markdown,summary:d.summary??'',tags:d.tags??[],cover,images:normalized};
}
export const markdownImages=d=>d.schema_version===3?{cover:null,blocks:d.images.map(image=>({type:'image',image}))}:d.presentation;
export function publicMarkdownDraft(d,detail){
 const images=d.images.map(i=>({...i,url:'/api/experience/image/'+d.source_id+'/'+d.editorial_version+'/'+i.asset_sha}));
 const basic={schema_version:3,title:d.title,editorial_version:d.editorial_version,summary:d.summary,tags:d.tags,cover:images.find(i=>i.asset_sha===d.cover)||null};
 return detail?{...basic,markdown:d.markdown,images}:basic;
}
