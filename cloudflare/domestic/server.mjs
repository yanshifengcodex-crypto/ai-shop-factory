import http from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {dirname, resolve, extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import worker,{auth,sameOrigin} from '../worker.mjs';
import {privateFiles} from './private-files.mjs';
import {researchAuth} from '../research-ingest.mjs';
import {MAX_PDF} from '../library.mjs';
import {openDB} from './sqlite.mjs';
import {domesticAI} from './model.mjs';
const base=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'};
const password=process.env.SHOP_PASSWORD;
if(!password||password.length<16)throw Error('SHOP_PASSWORD must contain at least 16 characters');
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||8000);
const origin=new URL(process.env.SHOP_PUBLIC_ORIGIN||'http://127.0.0.1:'+port);
if(origin.origin!==origin.href.replace(/\/$/,'')||!['http:','https:'].includes(origin.protocol)||origin.username||origin.password)throw Error('invalid public origin');
if(origin.protocol!=='https:'&&!['127.0.0.1','localhost','[::1]'].includes(origin.hostname))throw Error('public deployment requires HTTPS origin');
const dbpath=resolve(process.env.SHOP_DB||'data/shop-cn.sqlite3');
await mkdir(dirname(dbpath),{recursive:true,mode:0o700});
const DB=openDB(dbpath), AI=domesticAI(process.env),MATERIAL_FILES=await privateFiles(resolve(dirname(dbpath),'private-materials'));
const ASSETS={async fetch(req){
 const p=new URL(req.url).pathname;
 if(!/^\/[A-Za-z0-9_-]+\.(html|css|js|svg|webp)$/.test(p))return new Response('Not found',{status:404});
 try{return new Response(await readFile(resolve(base,p.slice(1))),{headers:{'Content-Type':mime[extname(p)]||'application/octet-stream'}})}catch{return new Response('Not found',{status:404})}
}};
const env={DB,ASSETS,AI,MATERIAL_FILES,SHOP_WECHAT_ENABLED:process.env.SHOP_WECHAT_ENABLED,SHOP_WECHAT_APPID:process.env.SHOP_WECHAT_APPID,SHOP_WECHAT_SECRET:process.env.SHOP_WECHAT_SECRET,SHOP_WECHAT_PHONE_ENABLED:process.env.SHOP_WECHAT_PHONE_ENABLED,SHOP_WECHAT_WEB_APPID:process.env.SHOP_WECHAT_WEB_APPID,SHOP_WECHAT_WEB_SECRET:process.env.SHOP_WECHAT_WEB_SECRET,SHOP_WECHAT_WEB_ORIGIN:process.env.SHOP_WECHAT_WEB_ORIGIN,SHOP_AUTH_MODE:process.env.SHOP_AUTH_MODE,SHOP_AUTH_SMTP_READY:process.env.SHOP_AUTH_SMTP_READY,SHOP_AUTH_URL:process.env.SHOP_AUTH_URL,SHOP_AUTH_PUBLIC_KEY:process.env.SHOP_AUTH_PUBLIC_KEY,SHOP_AUTH_DELETE_READY:process.env.SHOP_AUTH_DELETE_READY,SHOP_AUTH_SERVICE_ROLE_KEY:process.env.SHOP_AUTH_SERVICE_ROLE_KEY,SHOP_RESEARCH_TOKEN:process.env.SHOP_RESEARCH_TOKEN,SHOP_PASSWORD:password,SHOP_RUNTIME:'china-container',SHOP_MARKET_SCAN:'off',SHOP_COLD_RESEARCH:'off',SHOP_COLD_START:process.env.SHOP_COLD_START||'on',SHOP_CUSTOMER_REGISTRATION:process.env.SHOP_CUSTOMER_REGISTRATION||'off'};
// No Stripe secrets are passed in China mode. Overseas checkout is disabled even if inherited in process.env.
async function collect(req,limit=131072){
 const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit)throw Error('body-limit');chunks.push(chunk)}return Buffer.concat(chunks)
}
const server=http.createServer({requestTimeout:60000,headersTimeout:10000,maxHeaderSize:16384},async(req,res)=>{
 try{
  if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\')){res.writeHead(400);return res.end()}
  const url=new URL(req.url,origin);if(url.origin!==origin.origin){res.writeHead(400);return res.end()}
  const headers=new Headers();
  for(const [k,v] of Object.entries(req.headers))if(v!==undefined&&!['host','connection','transfer-encoding','content-length','cf-connecting-ip','x-forwarded-for','forwarded','x-real-ip','x-forwarded-proto'].includes(k))headers.set(k,Array.isArray(v)?v.join(', '):v);
  // Only accept the proxy-controlled address from a loopback reverse proxy, explicitly enabled.
  const remote=req.socket.remoteAddress||'local';
  const proxy=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote)&&process.env.SHOP_TRUST_LOCAL_PROXY==='1';
  const forwarded=proxy?req.headers['x-real-ip']:null;
  headers.set('CF-Connecting-IP',typeof forwarded==='string'&&/^[0-9a-f:.]{3,64}$/i.test(forwarded)?forwarded:remote);
  const method=req.method||'GET',large=method==='PUT'&&/^\/api\/(?:admin\/library|research)\/file\/[a-f0-9]{64}$/.test(url.pathname);
  if(large){const probe=new Request(url,{method,headers}),research=url.pathname.startsWith('/api/research/');if(!(research?await researchAuth(probe,env):await auth(probe,env))){res.writeHead(401);return res.end()}if(!research&&!sameOrigin(probe)){res.writeHead(403);return res.end()}}
  const body=['GET','HEAD'].includes(method)?undefined:await collect(req,large?MAX_PDF:131072);
  const request=new Request(url,{method,headers,body});
  const response=await worker.fetch(request,env);const resultHeaders={};
  for(const [k,v] of response.headers)if(k!=='set-cookie')resultHeaders[k]=v;
  const cookies=response.headers.getSetCookie();if(cookies.length)resultHeaders['set-cookie']=cookies;
  res.writeHead(response.status,resultHeaders);
  res.end(method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()));
 }catch(e){if(!res.headersSent)res.writeHead(e.message==='body-limit'?413:500,{'Content-Type':'text/plain; charset=utf-8'});res.end('请求暂时无法处理')}
});
let running=false,lastDay='';
async function tick(){
 if(running||process.env.SHOP_CRON==='off')return;
 const now=new Date();if(now.getUTCHours()<1||lastDay===now.toISOString().slice(0,10))return;
 running=true;lastDay=now.toISOString().slice(0,10);try{await worker.scheduled({scheduledTime:now.getTime()},env)}catch{console.error('scheduled account maintenance failed')}finally{running=false}
}
// Check once per minute; the scheduled path now performs account maintenance only.
const timer=setInterval(tick,60000);timer.unref();
server.listen(port,host,()=>console.log('China runtime listening on '+host+':'+port));
function stop(){clearInterval(timer);server.close(()=>{DB.close();process.exit(0)})}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
