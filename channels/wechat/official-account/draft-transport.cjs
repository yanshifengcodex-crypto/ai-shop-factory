// Explicitly gated draft-only transport. No publish, broadcast, scheduling or retry.
const {createHash}=require('node:crypto');
const C=require('../miniprogram/lib/content');
const {build,renderBlock,esc}=require('./export-draft.cjs');
const sha=x=>createHash('sha256').update(x).digest('hex');
const HASH=/^[a-f0-9]{64}$/;
const ID=/^[A-Za-z0-9_-]{1,256}$/;
function config(env){
 if(env.WAIKUAI_WX_DRAFT_ENABLED!=='1'||!/^wx[a-fA-F0-9]{16}$/.test(env.WAIKUAI_WX_OA_APPID||'')||!/^[A-Za-z0-9]{32,128}$/.test(env.WAIKUAI_WX_OA_SECRET||''))throw Error('公众号草稿接口未启用');
 return {appid:env.WAIKUAI_WX_OA_APPID,secret:env.WAIKUAI_WX_OA_SECRET}
}
function mediaSHA(url,id,version){
 if(typeof url!=='string')throw Error('媒体地址缺失');
 const prefix=C.ORIGIN+'/api/experience/image/'+id+'/'+version+'/';
 if(!url.startsWith(prefix)||!HASH.test(url.slice(prefix.length)))throw Error('非当前公开版本的图片');
 return url.slice(prefix.length)
}
function approval(preview,manifest){
 if(!manifest||manifest.schema_version!==1||manifest.decision!=='draft-only'||manifest.id!==preview.id||manifest.version!==preview.version||manifest.markdown_sha256!==preview.markdown_sha256||manifest.html_sha256!==preview.html_sha256||manifest.rights_confirmed!==true||manifest.platform_rules_confirmed!==true)throw Error('必须审核当前精确版本及公众号授权');
 if(!preview.cover_requires_review)throw Error('缺少已公开封面，禁止自动补图');
 const urls=[...new Set([preview.cover_requires_review,...preview.images_require_review.map(x=>x.src)])];
 const hashes=urls.map(u=>mediaSHA(u,preview.id,preview.version));
 if(!Array.isArray(manifest.approved_media_sha256)||manifest.approved_media_sha256.length!==hashes.length||new Set(manifest.approved_media_sha256).size!==hashes.length||hashes.some(h=>!manifest.approved_media_sha256.includes(h)))throw Error('图片审核清单不匹配');
 return urls
}
async function fetchMedia(url,id,version,fetcher=fetch){
 const digest=mediaSHA(url,id,version);
 const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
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
function imageURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['mmbiz.qpic.cn','mmbiz.qlogo.cn'].includes(u.hostname)?u.href:null}catch{return null}}
function provider(cfg,fetcher=fetch){
 async function request(path,params,body){
  const u=new URL('https://api.weixin.qq.com'+path);
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  let r,d;
  try{r=await fetcher(u.href,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(20000),headers:body instanceof FormData?{}:body?{'Content-Type':'application/json'}:{},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});const raw=await r.text();if(raw.length>65536)throw Error('oversize');d=JSON.parse(raw)}catch{throw Error('微信接口响应不确定；禁止自动重试')}
  if(!r.ok||!d||typeof d!=='object'||d.errcode&&d.errcode!==0)throw Error('微信接口拒绝请求（未记录凭据或原始响应）');
  return d
 }
 const form=media=>{const f=new FormData();f.append('media',new Blob([media.bytes],{type:media.mime}),media.digest+(media.mime==='image/png'?'.png':'.jpg'));return f};
 return {
  async token(){const d=await request('/cgi-bin/token',{grant_type:'client_credential',appid:cfg.appid,secret:cfg.secret});if(typeof d.access_token!=='string'||d.access_token.length<16||d.access_token.length>4096)throw Error('公众号令牌响应异常');return d.access_token},
  async cover(token,media){const d=await request('/cgi-bin/material/add_material',{access_token:token,type:'image'},form(media));if(!ID.test(d.media_id||''))throw Error('封面素材回执异常');return d.media_id},
  async image(token,media){const d=await request('/cgi-bin/media/uploadimg',{access_token:token},form(media));const url=imageURL(d.url);if(!url)throw Error('正文图片回执异常');return url},
  async draft(token,article){const d=await request('/cgi-bin/draft/add',{access_token:token},{articles:[article]});if(!ID.test(d.media_id||''))throw Error('草稿回执异常；禁止自动重试');return d.media_id}
 }
}
async function prepare(get,manifest,fetcher=fetch){
 const preview=await build(get,manifest.id,manifest.version),urls=approval(preview,manifest);
 const article=await C.detail(get,'research',preview.id);
 if(!article||article.version!==preview.version||sha(article.raw.markdown)!==preview.markdown_sha256)throw Error('公开文章版本已变化');
 const media=new Map();for(const url of urls)media.set(url,await fetchMedia(url,preview.id,preview.version,fetcher));
 if(Array.from(preview.title).length>32||Array.from(preview.digest).length>120)throw Error('标题或摘要超过本地保守上限，需人工适配');
 return {preview,article,media}
}
async function submit({get,manifest,env,fetcher=fetch,receipt}){
 const cfg=config(env),prepared=await prepare(get,manifest,fetcher);
 const {preview,article,media}=prepared;
 // Local durable exclusive reservation before any remote side effect.
 const key=sha(cfg.appid+':'+preview.id+':'+preview.version+':'+preview.markdown_sha256);
 await receipt.reserve(key,{state:'reserved',id:preview.id,version:preview.version,markdown_sha256:preview.markdown_sha256,html_sha256:preview.html_sha256});
 const api=provider(cfg,fetcher);
 try{
  const token=await api.token(),cover=await api.cover(token,media.get(preview.cover_requires_review)),uploaded=new Map();
  await receipt.record(key,{state:'cover-uploaded',cover_media_id:cover});
  for(const image of preview.images_require_review)if(!uploaded.has(image.src)){const url=await api.image(token,media.get(image.src));uploaded.set(image.src,url);await receipt.record(key,{state:'image-uploaded',source_sha256:media.get(image.src).digest,url})}
  const fresh=await build(get,preview.id,preview.version);approval(fresh,manifest);
  const content='<section style="font-size:16px;line-height:1.8;color:#222">'+article.blocks.map(x=>renderBlock(x,uploaded)).join('\n')+'<p>原文：'+esc(preview.source)+'</p></section>';
  if(Buffer.byteLength(content)>200000)throw Error('草稿超出本地保守体积限制');
  await receipt.record(key,{state:'draft-request-started',submitted_html_sha256:sha(content)});
  const id=await api.draft(token,{title:preview.title,author:'外快',digest:preview.digest,content,content_source_url:preview.source,thumb_media_id:cover,need_open_comment:0,only_fans_can_comment:0});
  await receipt.record(key,{state:'draft-created-not-published',media_id:id});
  return {state:'draft-created-not-published',id:preview.id,version:preview.version,media_id:id,receipt_key:key}
 }catch{await receipt.record(key,{state:'blocked-or-uncertain',note:'Check existing draft/materials manually before any further action; reservation retained.'});throw Error('草稿流程未确认完成；已保留回执锁，禁止自动重试')}
}
module.exports={config,approval,fetchMedia,provider,prepare,submit};
