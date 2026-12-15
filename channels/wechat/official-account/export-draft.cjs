// Local draft exporter only. No WeChat tokens, external upload, mass messaging or publication.
const C=require('../miniprogram/lib/content');const fs=require('node:fs/promises');const {createHash}=require('node:crypto');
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
async function build(get,id,expectedVersion=null){
 if(!C.valid('research',id))throw Error('仅支持外快已公开原创研究编号');
 const a=await C.detail(get,'research',id);
 if(!a||!Number.isSafeInteger(a.version)||a.version<1)throw Error('无可核验的已发布版本');
 if(expectedVersion!==null&&a.version!==expectedVersion)throw Error('公开版本已经改变，需要重新核对');
 const source=C.ORIGIN+'/research?id='+encodeURIComponent(id),html=a.blocks.map(block=>renderBlock(block)).join('\n');
 const content='<section style="font-size:16px;line-height:1.8;color:#222">'+html+'<p>原文：'+esc(source)+'</p></section>';
 return {state:'local-preview-only',id,version:a.version,markdown_sha256:createHash('sha256').update(a.raw.markdown,'utf8').digest('hex'),html_sha256:createHash('sha256').update(content,'utf8').digest('hex'),title:a.title,digest:a.summary,source,content,images_require_review:a.blocks.filter(b=>b.type==='image').map(b=>({src:b.src,alt:b.text})),cover_requires_review:a.cover,notes:['仅生成本地草稿，不代表公众号草稿箱已提交或已发布。','正式发布前重新核对版本、版权、封面、正文格式及公众号当前平台规则。']}
}
async function get(path){const r=await fetch(C.ORIGIN+path,{redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('公开接口读取失败 '+r.status);return r.json()}
async function main(){const id=process.argv[2],out=process.argv[3];if(!out)throw Error('usage: node export-draft.cjs opp-id output.json');const version=process.argv[4]===undefined?null:Number(process.argv[4]);if(version!==null&&(!Number.isSafeInteger(version)||version<1))throw Error('版本无效');const d=await build(get,id,version);await fs.writeFile(out,JSON.stringify(d,null,2)+'\n',{flag:'wx'});console.log('local-preview-only',d.id,d.version)}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});module.exports={build,renderBlock,esc,get};
