// Explicitly gated draft-only transport. No publish, broadcast, scheduling or retry.
const {createHash}=require('node:crypto');
const {build,snapshot,renderContent,mediaSHA}=require('./export-draft.cjs');
const {valid}=require('../miniprogram/lib/content');
const sha=x=>createHash('sha256').update(x).digest('hex');
const ID=/^[A-Za-z0-9_-]{1,256}$/;
const HASH=/^[a-f0-9]{64}$/;
const isHash=value=>typeof value==='string'&&HASH.test(value);
const mediaID=value=>typeof value==='string'&&ID.test(value);
const receiptKey=(appid,id,version)=>sha(appid+':'+id+':'+version);
const legacyReceiptKey=(appid,id,version,hash)=>sha(appid+':'+id+':'+version+':'+hash);

function metadataHash({title,author,digest,content_source_url,thumb_media_id,need_open_comment,only_fans_can_comment}){
 return sha(JSON.stringify([title,author,digest,content_source_url,thumb_media_id,need_open_comment,only_fans_can_comment]));
}
function config(env){
 if(env.WAIKUAI_WX_DRAFT_ENABLED!=='1'||!/^wx[a-fA-F0-9]{16}$/.test(env.WAIKUAI_WX_OA_APPID||'')||!/^[A-Za-z0-9]{32,128}$/.test(env.WAIKUAI_WX_OA_SECRET||''))throw Error('公众号草稿接口未启用');
 return {appid:env.WAIKUAI_WX_OA_APPID,secret:env.WAIKUAI_WX_OA_SECRET}
}
function approval(preview,manifest){
 if(!manifest||manifest.schema_version!==2||manifest.decision!=='draft-only'||manifest.id!==preview.id||manifest.version!==preview.version||manifest.markdown_sha256!==preview.markdown_sha256||manifest.html_sha256!==preview.html_sha256||manifest.review_sha256!==preview.review_sha256||manifest.rights_confirmed!==true||manifest.platform_rules_confirmed!==true)throw Error('必须审核当前精确版本及公众号授权');
 if(!preview.cover_requires_review)throw Error('缺少已公开封面，禁止自动补图');
 const urls=[...new Set([preview.cover_requires_review,...preview.images_require_review.map(x=>x.src)])];
 const hashes=urls.map(u=>mediaSHA(u,preview.id,preview.version));
 if(!Array.isArray(manifest.approved_media_sha256)||manifest.approved_media_sha256.length!==hashes.length||new Set(manifest.approved_media_sha256).size!==hashes.length||hashes.some(h=>!manifest.approved_media_sha256.includes(h)))throw Error('图片审核清单不匹配');
 return urls
}
async function fetchMedia(url,id,version,fetcher=fetch){
 const digest=mediaSHA(url,id,version);
 const r=await fetcher(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('公开媒体读取失败');
 const mime=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 // Conservative local constraints, not claims about the platform's current limits.
 const max=1024*1024;
 if(!['image/png','image/jpeg'].includes(mime)||Number(r.headers.get('content-length')||0)>max||!r.body)throw Error('图片格式或体积不支持');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('图片超过本地1MB上限');chunks.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{})}
 const bytes=Buffer.concat(chunks);
 const magic=mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217;
 if(!magic||sha(bytes)!==digest)throw Error('公开图片字节校验失败');
 return {bytes,mime,digest}
}
function imageURL(value){if(typeof value!=='string')return null;try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['mmbiz.qpic.cn','mmbiz.qlogo.cn'].includes(u.hostname)?u.href:null}catch{return null}}
async function readProviderJSON(response,limit){
 const reader=response.body.getReader(),chunks=[];
 let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>limit)throw Error('oversize');
   chunks.push(Buffer.from(value));
  }
 }finally{await reader.cancel().catch(()=>{})}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function provider(cfg,fetcher=fetch){
 async function request(path,params,body,limit=65536){
  const u=new URL('https://api.weixin.qq.com'+path);
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  let r,d;
  try{r=await fetcher(u.href,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:body instanceof FormData?{}:body?{'Content-Type':'application/json'}:{},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});d=await readProviderJSON(r,limit)}catch{throw Error('微信接口响应不确定；禁止自动重试')}
  if(!r.ok||!d||typeof d!=='object'||d.errcode!==undefined&&d.errcode!==0)throw Error('微信接口拒绝请求（未记录凭据或原始响应）');
  return d
 }
 const form=media=>{const f=new FormData();f.append('media',new Blob([media.bytes],{type:media.mime}),media.digest+(media.mime==='image/png'?'.png':'.jpg'));return f};
 return {
  async token(){const d=await request('/cgi-bin/token',{grant_type:'client_credential',appid:cfg.appid,secret:cfg.secret});if(typeof d.access_token!=='string'||d.access_token.length<16||d.access_token.length>4096)throw Error('公众号令牌响应异常');return d.access_token},
  async cover(token,media){const d=await request('/cgi-bin/material/add_material',{access_token:token,type:'image'},form(media));if(!mediaID(d.media_id))throw Error('封面素材回执异常');return d.media_id},
  async image(token,media){const d=await request('/cgi-bin/media/uploadimg',{access_token:token},form(media));const url=imageURL(d.url);if(!url)throw Error('正文图片回执异常');return url},
  async draft(token,article){const d=await request('/cgi-bin/draft/add',{access_token:token},{articles:[article]});if(!mediaID(d.media_id))throw Error('草稿回执异常；禁止自动重试');return d.media_id},
  async readDraft(token,media_id){
   const draft=await request('/cgi-bin/draft/get',{access_token:token},{media_id},2*1024*1024);
   if(!Array.isArray(draft.news_item))throw Error('草稿读回格式异常');
   return draft.news_item;
  }
 }
}
async function prepare(get,manifest,fetcher=fetch){
 if(!manifest||manifest.schema_version!==2||!Number.isSafeInteger(manifest.version)||manifest.version<1)throw Error('需使用当前公开预览生成的精确版本审核清单');
 const {preview,blocks}=await snapshot(get,manifest.id,manifest.version);
 const urls=approval(preview,manifest);
 if(Array.from(preview.title).length>32||Array.from(preview.digest).length>120||Buffer.byteLength(preview.content)>200000)throw Error('草稿超过本地保守上限，需人工适配');
 const media=new Map();
 for(const url of urls)media.set(url,await fetchMedia(url,preview.id,preview.version,fetcher));
 // Recheck after the potentially slow media reads, before any WeChat request.
 approval(await build(get,preview.id,preview.version),manifest);
 return {preview,blocks,media};
}
async function submit({get,manifest,env,fetcher=fetch,receipt}){
 const cfg=config(env),{preview,blocks,media}=await prepare(get,manifest,fetcher);
 const {id,version,markdown_sha256,html_sha256,review_sha256}=preview;
 const key=receiptKey(cfg.appid,id,version);
 // Earlier ledgers used the Markdown hash in their lock key.
 const legacyKey=hash=>legacyReceiptKey(cfg.appid,id,version,hash);
 await receipt.reserve(key,{state:'reserved',id,version,markdown_sha256,html_sha256,review_sha256},legacyKey);
 const api=provider(cfg,fetcher);
 let phase='token',media_id;
 try{
  const token=await api.token(),uploaded=new Map();
  phase='cover';
  await receipt.record(key,{state:'cover-request-started',source_sha256:media.get(preview.cover_requires_review).digest});
  const cover=await api.cover(token,media.get(preview.cover_requires_review));
  await receipt.record(key,{state:'cover-uploaded',cover_media_id:cover});
  phase='image';
  for(const image of preview.images_require_review){
   if(uploaded.has(image.src))continue;
   const asset=media.get(image.src);
   await receipt.record(key,{state:'image-request-started',source_sha256:asset.digest});
   const url=await api.image(token,asset);
   uploaded.set(image.src,url);
   await receipt.record(key,{state:'image-uploaded',source_sha256:asset.digest,url});
  }
  phase='source-recheck';
  approval(await build(get,id,version),manifest);
  const content=renderContent(blocks,preview.source,uploaded);
  if(Buffer.byteLength(content)>200000)throw Error('草稿超出本地保守体积限制');
  const draft={title:preview.title,author:'外快',digest:preview.digest,content,content_source_url:preview.source,thumb_media_id:cover,need_open_comment:0,only_fans_can_comment:0};
  phase='draft';
  await receipt.record(key,{
   state:'draft-request-started',
   submitted_html_sha256:sha(content),
   submitted_metadata_sha256:metadataHash(draft)
  });
  media_id=await api.draft(token,draft);
  await receipt.record(key,{state:'draft-created-not-published',media_id});
  return {state:'draft-created-not-published',id,version,media_id,receipt_key:key};
 }catch{
  await receipt.record(key,{state:'blocked-or-uncertain',phase,...(media_id?{draft_media_id:media_id}:{}),note:'Check existing draft/materials manually before any further action; reservation retained.'});
  throw Error('草稿流程未确认完成；已保留回执锁，禁止自动重试');
 }
}
function draftReceipt(events,appid,key){
 const reservation=events[0];
 if(reservation?.state!=='reserved'||!valid('research',reservation.id)||
    !Number.isSafeInteger(reservation.version)||reservation.version<1||
    !isHash(reservation.markdown_sha256))throw Error('草稿回执缺少有效预留记录');
 const {id,version,markdown_sha256}=reservation;
 if(key!==receiptKey(appid,id,version)&&key!==legacyReceiptKey(appid,id,version,markdown_sha256))throw Error('草稿回执与当前公众号账号不匹配');
 const requests=events.filter(event=>event.state==='draft-request-started');
 const covers=events.filter(event=>event.state==='cover-uploaded');
 const [request]=requests,[cover]=covers;
 if(requests.length!==1||covers.length!==1||events.indexOf(cover)>=events.indexOf(request)||
    !isHash(request.submitted_html_sha256)||!mediaID(cover.cover_media_id)||
    request.submitted_metadata_sha256!==undefined&&!isHash(request.submitted_metadata_sha256))throw Error('草稿回执缺少唯一有效提交证据');
 const ids=new Set();
 for(const event of events.slice(events.indexOf(request)+1)){
  if(event.state==='draft-created-not-published')ids.add(event.media_id);
  if(event.state==='blocked-or-uncertain'&&event.phase==='draft'&&event.draft_media_id!==undefined)ids.add(event.draft_media_id);
 }
 const [media_id]=ids;
 if(ids.size!==1||!mediaID(media_id))throw Error('缺少可核验的微信草稿 ID，请在草稿箱人工查找');
 return {id,version,media_id,request,cover};
}

async function verifyDraft({key,env,fetcher=fetch,receipt}){
 if(!isHash(key))throw Error('回执编号无效');
 const cfg=config(env);
 const {id,version,media_id,request,cover}=draftReceipt(await receipt.read(key),cfg.appid,key);
 const api=provider(cfg,fetcher);
 const articles=await api.readDraft(await api.token(),media_id);
 const [draft]=articles;
 const differences=[];
 if(articles.length!==1||!draft||typeof draft!=='object'||(draft.article_type!==undefined&&draft.article_type!=='news')){
  differences.push('article_shape');
 }else{
  if(typeof draft.content!=='string'||sha(draft.content)!==request.submitted_html_sha256)differences.push('html');
  if(draft.thumb_media_id!==cover.cover_media_id)differences.push('cover');
  if(request.submitted_metadata_sha256&&metadataHash(draft)!==request.submitted_metadata_sha256)differences.push('metadata');
 }
 const state=differences.length?'draft-readback-differed':request.submitted_metadata_sha256?'draft-readback-matched':'draft-readback-legacy-matched';
 await receipt.record(key,{state,checked_at:new Date().toISOString(),differences});
 return {state,id,version,receipt_key:key,differences};
}
module.exports={config,approval,fetchMedia,provider,prepare,submit,verifyDraft};
