// Local draft exporter only. No WeChat tokens, external upload, mass messaging or publication.
const C=require('../miniprogram/lib/content');const fs=require('node:fs/promises');const {createHash}=require('node:crypto');
const sha=value=>createHash('sha256').update(value).digest('hex');
const HASH=/^[a-f0-9]{64}$/;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderBlock(b,uploaded=null){
 if(b.type==='image'&&uploaded){const url=uploaded.get(b.src);if(!url)throw Error('正文图片未上传');return '<p><img src="'+esc(url)+'" alt="'+esc(b.text)+'" style="max-width:100%;height:auto"></p>'}
 if(b.type==='image')return '<p>原文图片需单独核验授权与上传：'+esc(b.text)+'</p>';
 if(b.type==='h')return '<h2 style="font-size:20px;color:#1d1d1f;margin:24px 0 12px">'+esc(b.text)+'</h2>';
 if(b.type==='code')return '<pre style="white-space:pre-wrap;background:#f5f5f7;padding:12px">'+esc(b.text)+'</pre>';
 if(b.type==='quote')return '<blockquote style="border-left:3px solid #6945a5;padding-left:12px">'+esc(b.text)+'</blockquote>';
 if(b.type==='divider')return '<hr>';
 if(b.type==='list')return '<p>'+esc(b.marker)+' '+esc(b.text)+'</p>';
 if(b.type==='table')return '<table style="border-collapse:collapse;width:100%;font-size:13px">'+b.rows.map(r=>'<tr>'+r.cells.map(c=>'<td style="border:1px solid #ddd;padding:7px">'+esc(c.text)+'</td>').join('')+'</tr>').join('')+'</table>';
 return '<p>'+esc(b.text)+'</p>'
}
function renderContent(blocks,source,uploaded=null){
 const html=blocks.map(block=>renderBlock(block,uploaded)).join('\n');
 return '<section style="font-size:16px;line-height:1.8;color:#222">'+html+'<p>原文：'+esc(source)+'</p></section>';
}
function mediaSHA(url,id,version){
 const prefix=C.ORIGIN+'/api/experience/image/'+id+'/'+version+'/';
 if(typeof url!=='string'||!url.startsWith(prefix)||!HASH.test(url.slice(prefix.length)))throw Error('非当前公开版本的图片');
 return url.slice(prefix.length);
}
function imageMetadata(image,id,version){
 if(!image||mediaSHA(C.safeImage(image.url),id,version)!==image.asset_sha)throw Error('公开图片标识与地址不一致');
 return {
  sha256:image.asset_sha,src:C.ORIGIN+image.url,alt:image.alt??'',caption:image.caption??'',
  credit:image.credit??'',rights:image.rights??'',source_url:image.source_url??null
 };
}
function bodyImageCount(markdown){
 let fenced=false,count=0;
 for(const line of markdown.replace(/\r/g,'').split('\n')){
  if(/^\s*```/.test(line)){fenced=!fenced;continue}
  if(!fenced)count+=Array.from(line.matchAll(/!\[[^\]]*\]\(asset:[a-f0-9]{64}\)/g)).length;
 }
 return count;
}
async function snapshot(get,id,expectedVersion=null){
 if(!C.valid('research',id))throw Error('仅支持外快已公开原创研究编号');
 const article=await C.detail(get,'research',id);
 if(!article||!Number.isSafeInteger(article.version)||article.version<1)throw Error('无可核验的已发布版本');
 if(expectedVersion!==null&&article.version!==expectedVersion)throw Error('公开版本已经改变，需要重新核对');
 const {raw,version,blocks,title,summary:digest}=article;
 const source=C.ORIGIN+'/research?id='+encodeURIComponent(id);
 const content=renderContent(blocks,source);
 const declared=raw.images??[];
 if(!Array.isArray(declared))throw Error('公开图片清单格式错误');
 const images=new Map();
 for(const image of declared){
  const metadata=imageMetadata(image,id,version);
  if(images.has(metadata.src))throw Error('公开图片清单存在重复项');
  images.set(metadata.src,metadata);
 }
 const images_require_review=blocks.filter(block=>block.type==='image').map(block=>{
  const image=images.get(block.src);
  if(!image)throw Error('正文图片未列入素材清单');
  return {...image,declared_alt:image.alt,alt:block.text};
 });
 if(images_require_review.length!==bodyImageCount(raw.markdown))throw Error('正文存在无法核对的图片，请检查素材清单或将图片单独成行');
 const cover=raw.cover==null?null:imageMetadata(raw.cover,id,version);
 if(cover&&JSON.stringify(cover)!==JSON.stringify(images.get(cover.src)))throw Error('公开封面与素材清单不一致');
 const cover_requires_review=cover?.src??null;
 const markdown_sha256=sha(raw.markdown),html_sha256=sha(content);
 const reviewed={id,version,title,digest,source,markdown_sha256,html_sha256,images_require_review,cover};
 const review_sha256=sha(JSON.stringify(reviewed));
 const approved_media_sha256=[...new Set([cover?.sha256,...images_require_review.map(image=>image.sha256)].filter(Boolean))];
 const review_manifest={
  schema_version:2,decision:'pending',id,version,markdown_sha256,html_sha256,review_sha256,
  rights_confirmed:false,platform_rules_confirmed:false,approved_media_sha256
 };
 const preview={
  state:'local-preview-only',...reviewed,content,cover_requires_review,review_sha256,review_manifest,
  notes:['仅生成本地草稿，不代表公众号草稿箱已提交或已发布。','正式发布前重新核对版本、版权、封面、正文格式及公众号当前平台规则。']
 };
 return {preview,blocks};
}
async function build(get,id,expectedVersion=null){return (await snapshot(get,id,expectedVersion)).preview}
async function get(path){
 const r=await fetch(C.ORIGIN+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('公开接口读取失败 '+r.status);
 return r.json();
}
function previewHTML(preview){
 return '<!doctype html>\n<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(preview.title)+'</title><main style="max-width:680px;margin:auto;padding:1rem"><h1>'+esc(preview.title)+'</h1><p>'+esc(preview.digest)+'</p><p>本地预览 · 公开版本 '+preview.version+'</p>'+preview.content+'</main></html>\n';
}
async function main(){
 const [id,out,rawVersion,htmlFlag,htmlOut,...extra]=process.argv.slice(2);
 if(!out||extra.length||htmlFlag!=='--html'&&htmlFlag!==undefined||htmlFlag&&!htmlOut)throw Error('usage: node export-draft.cjs opp-id output.json [version [--html preview.html]]');
 const version=rawVersion===undefined?null:Number(rawVersion);
 if(version!==null&&(!Number.isSafeInteger(version)||version<1))throw Error('版本无效');
 const draft=await build(get,id,version);
 await fs.writeFile(out,JSON.stringify(draft,null,2)+'\n',{flag:'wx'});
 if(htmlOut)await fs.writeFile(htmlOut,previewHTML(draft),{flag:'wx'});
 console.log('local-preview-only',draft.id,draft.version);
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={build,snapshot,renderBlock,renderContent,previewHTML,mediaSHA,get};
