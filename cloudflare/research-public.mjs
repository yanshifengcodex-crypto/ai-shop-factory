import {canonicalOrigin} from './site-domain.mjs';
import {publicExtraExperience} from './experience-enrichment.mjs';
import {asset,json,security} from './http.mjs';

const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const valid=id=>/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(id||'');
function fallback(status,message){
 return new Response('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>'+esc(message)+' · 外快</title><main><h1>'+esc(message)+'</h1><a href="/research">返回原创研究</a></main></html>',{status,headers:{...security,'Content-Type':'text/html; charset=utf-8'}});
}
export async function researchPublicPage(req,env,id){
 if(!valid(id))return fallback(404,'文章不存在');
 if(!env.DB)return fallback(503,'研究暂不可用');
 try{
  const result=await publicExtraExperience(env.DB,id,json),p=(await result.json()).experience;
  if(!p)return fallback(404,'文章尚未公开或已撤回');
  const response=await asset(req,env,'/research.html');
  if(!response.ok)return response;
  const canonical=canonicalOrigin(req)+'/research?id='+encodeURIComponent(id);
  const desc=p.summary||p.markdown.slice(0,160);
  const metadata='<meta name="description" content="'+esc(desc)+'"><meta property="og:title" content="'+esc(p.title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+esc(canonical)+'"><link rel="canonical" href="'+esc(canonical)+'">';
  // Plain escaped paragraphs are readable without JS. The normal client reader
  // replaces this with the validated Markdown renderer and original images.
  const body=p.markdown.split(/\n{2,}/).map(block=>'<p>'+esc(block).replace(/\n/g,'<br>')+'</p>').join('');
  const article='<article id="researchReader"><header class="wk-article-header"><div class="wk-reading-meta">外快原创研究 · 内容版本 v'+esc(p.editorial_version)+'</div><h1>'+esc(p.title)+'</h1><p>'+esc(p.summary)+'</p></header><div class="wk-md-body">'+body+'</div></article>';
  const html=(await response.text()).replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(p.title)+' · 外快</title>'+metadata).replace('<section id="researchIntro">','<section id="researchIntro" hidden>').replace('id="researchBack" hidden','id="researchBack"').replace('<p id="researchStatus" role="status">正在读取…</p>','<p id="researchStatus" role="status"></p>').replace('<article id="researchReader" hidden></article>',()=>article);
  const headers=new Headers(response.headers);headers.delete('Content-Length');headers.delete('ETag');headers.delete('Content-Encoding');headers.set('Cache-Control','no-store');
  return new Response(html,{status:200,headers});
 }catch{return fallback(503,'研究暂不可用')}
}
