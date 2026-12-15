// Isolated public UI preview. Never use production DB, credentials, or channels.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import {randomBytes} from 'node:crypto';
import worker from '../worker.mjs';
import {openDB} from './sqlite.mjs';

const base=fileURLToPath(new URL('../public/',import.meta.url));
const port=Number(process.env.PORT||8000);
const DB=openDB(':memory:');
const password=randomBytes(32).toString('hex');
const auth='Basic '+Buffer.from('shop:'+password).toString('base64');
const origin='http://127.0.0.1:'+port;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'};
const publicPaths=new Set(['/','/insights','/health','/api/editorial','/api/customer/catalog','/api/customer/me','/api/customer/goods','/api/customer/orders']);
const readOnlyAdmin=new Set(['/admin/evolution','/api/admin/evolution','/api/admin/evolution/materials','/api/admin/library','/api/admin/editorial','/api/admin/editorial/feedback','/api/admin/goods','/api/admin/growth','/api/admin/ai','/api/admin/versions','/api/admin/cold','/api/admin/commerce']);
const assets=new Set(["/insights.css","/operations.css","/store.js","/insights.js","/editorial-public.js","/goods-store.js","/commerce-store.js","/operations.js","/evolution.js","/goods-admin.js","/growth-admin.js","/ai-admin.js","/versions-admin.js","/cold-admin.js","/commerce-admin.js","/editorial-admin.js","/library-admin.js","/v8-core.css","/design-v8.css","/motion-v8.js","/experience-render.js","/duoyu-motion.js","/duoyu.svg","/waikuai-v8-art.svg","/waikuai-icon.svg","/waikuai-ribbon.svg","/sidedo-wordmark.svg","/learn.js","/learn.css","/awesome.js","/awesome.css"]);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
const banner='<aside class="preview-banner">V8 前端体验版 · 独立只读环境 · 非正式营业数据 <a href="/">用户首页</a><a href="/insights">AI 副业情报</a><a href="/admin/evolution">经营工作台</a></aside>';
const previewCSS='.preview-banner{box-sizing:border-box;padding:10px 16px;background:#f3e8c9;color:#514621;text-align:center;font:13px/1.6 system-ui,sans-serif}.preview-banner a{margin-left:14px;color:#174d39;font-weight:700}.preview-banner a:hover{text-decoration:underline}@media(max-width:650px){.preview-banner a{display:inline-block;margin-left:8px}}';
const previewJS=`'use strict';(()=>{function lock(){document.querySelectorAll('form button, form input, form textarea, form select, #run').forEach(x=>{x.disabled=true;x.title='只读体验版；正式环境启用'})}document.addEventListener('submit',e=>{e.preventDefault();alert('当前是只读前端体验版')},true);lock();new MutationObserver(lock).observe(document.body,{childList:true,subtree:true});})();`;
function json(data,status=200){return Response.json(data,{status,headers})}
async function asset(path){
 if(!/^\/[A-Za-z0-9_-]+\.(html|css|js|svg|webp)$/.test(path))return json({error:'Not found'},404);
 try{return new Response(await readFile(resolve(base,path.slice(1))),{headers:{...headers,'Content-Type':mime[extname(path)]}})}catch{return json({error:'Not found'},404)}
}
const env={DB,ASSETS:{fetch:req=>asset(new URL(req.url).pathname)},SHOP_PASSWORD:password,SHOP_RUNTIME:'isolated-ui-preview',SHOP_CUSTOMER_REGISTRATION:'off',SHOP_MARKET_SCAN:'off',SHOP_COLD_RESEARCH:'off',SHOP_COLD_START:'off'};
async function handle(req){
 if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))return json({error:'Invalid URL'},400);
 const url=new URL(req.url,origin),path=url.pathname;
 if(!['GET','HEAD'].includes(req.method))return json({error:'只读体验版，未执行任何操作'},405);
 if(path==='/robots.txt')return new Response('User-agent: *\nDisallow: /\n',{headers:{...headers,'Content-Type':'text/plain'}});
 if(path==='/preview.css'||path==='/preview.js')return new Response(path.endsWith('.css')?previewCSS:previewJS,{headers:{...headers,'Content-Type':mime[extname(path)]}});
 if(path==='/admin')return new Response(null,{status:302,headers:{...headers,Location:'/admin/evolution'}});
 if(assets.has(path))return asset(path);
 if(!publicPaths.has(path)&&!readOnlyAdmin.has(path))return json({error:'Not available in read-only preview'},404);
 if(path==='/health')return json({ok:true,edition:'isolated-ui-preview',read_only:true,production:false,revision:process.env.RENDER_GIT_COMMIT||'local'});
 // Never forward cookies, query parameters on admin endpoints, or supplied auth.
 const safe=new URL(path,origin);
 const r=await worker.fetch(new Request(safe,{headers:readOnlyAdmin.has(path)?{Authorization:auth}:{}}),env);
 const h=new Headers(r.headers);h.delete('Set-Cookie');for(const [k,v] of Object.entries(headers))h.set(k,v);
 if(r.headers.get('Content-Type')?.includes('text/html')){
  const html=(await r.text()).replace('</head>','<link rel="stylesheet" href="/preview.css"><script defer src="/preview.js"></script></head>').replace(/<body[^>]*>/,m=>m+banner);
  return new Response(html,{status:r.status,headers:h});
 }
 return new Response(r.body,{status:r.status,headers:h});
}
const server=http.createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
 try{const r=await handle(req);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(req.method==='HEAD'?undefined:Buffer.from(await r.arrayBuffer()))}
 catch{res.writeHead(500,headers);res.end('Preview unavailable')}
});
server.listen(port,'0.0.0.0',()=>console.log('Isolated read-only UI preview ready'));
