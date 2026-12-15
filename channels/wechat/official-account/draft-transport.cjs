// Explicitly gated draft-only transport. No publish, broadcast, scheduling or retry.
const {createHash}=require('node:crypto');
const {build,snapshot,renderContent,mediaSHA}=require('./export-draft.cjs');
const sha=x=>createHash('sha256').update(x).digest('hex');
const ID=/^[A-Za-z0-9_-]{1,256}$/;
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
function provider(cfg,fetcher=fetch){
 async function request(path,params,body){
  const u=new URL('https://api.weixin.qq.com'+path);
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  let r,d;
  try{r=await fetcher(u.href,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:body instanceof FormData?{}:body?{'Content-Type':'application/json'}:{},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});const raw=await r.text();if(raw.length>65536)throw Error('oversize');d=JSON.parse(raw)}catch{throw Error('微信接口响应不确定；禁止自动重试')}
  if(!r.ok||!d||typeof d!=='object'||d.errcode!==undefined&&d.errcode!==0)throw Error('微信接口拒绝请求（未记录凭据或原始响应）');
  return d
 }
 const form=media=>{const f=new FormData();f.append('media',new Blob([media.bytes],{type:media.mime}),media.digest+(media.mime==='image/png'?'.png':'.jpg'));return f};
 return {
  async token(){const d=await request('/cgi-bin/token',{grant_type:'client_credential',appid:cfg.appid,secret:cfg.secret});if(typeof d.access_token!=='string'||d.access_token.length<16||d.access_token.length>4096)throw Error('公众号令牌响应异常');return d.access_token},
  async cover(token,media){const d=await request('/cgi-bin/material/add_material',{access_token:token,type:'image'},form(media));if(typeof d.media_id!=='string'||!ID.test(d.media_id))throw Error('封面素材回执异常');return d.media_id},
  async image(token,media){const d=await request('/cgi-bin/media/uploadimg',{access_token:token},form(media));const url=imageURL(d.url);if(!url)throw Error('正文图片回执异常');return url},
  async draft(token,article){const d=await request('/cgi-bin/draft/add',{access_token:token},{articles:[article]});if(typeof d.media_id!=='string'||!ID.test(d.media_id))throw Error('草稿回执异常；禁止自动重试');return d.media_id}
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
 const key=sha(cfg.appid+':'+id+':'+version);
 // Earlier ledgers used the Markdown hash in their lock key.
 const legacyKey=hash=>sha(cfg.appid+':'+id+':'+version+':'+hash);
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
  const submitted_html_sha256=sha(content);
  phase='draft';
  await receipt.record(key,{state:'draft-request-started',submitted_html_sha256});
  media_id=await api.draft(token,{title:preview.title,author:'外快',digest:preview.digest,content,content_source_url:preview.source,thumb_media_id:cover,need_open_comment:0,only_fans_can_comment:0});
  await receipt.record(key,{state:'draft-created-not-published',media_id});
  return {state:'draft-created-not-published',id,version,media_id,receipt_key:key};
 }catch{
  await receipt.record(key,{state:'blocked-or-uncertain',phase,...(media_id?{draft_media_id:media_id}:{}),note:'Check existing draft/materials manually before any further action; reservation retained.'});
  throw Error('草稿流程未确认完成；已保留回执锁，禁止自动重试');
 }
}
module.exports={config,approval,fetchMedia,provider,prepare,submit};
