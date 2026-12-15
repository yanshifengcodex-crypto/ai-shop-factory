import {pageMetadata} from './site-domain.mjs';
export const security={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
// no-referrer on a form document can cause browsers to send Origin: null.
// Send same-origin only referrers. If Origin is unavailable, require browser-provided
// same-origin evidence; never accept an explicit foreign Origin or cross-site request.
export function sameOrigin(req){
  const expected=new URL(req.url).origin,origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site'),ref=req.headers.get('Referer');
  if(site==='cross-site'||site==='same-site')return false;
  if(origin&&origin!=='null')return origin===expected;
  if(ref){try{return new URL(ref).origin===expected}catch{return false}}
  return site==='same-origin';
}
export function json(data,status=200){return Response.json(data,{status,headers:{...security,'Content-Type':'application/json; charset=utf-8'}})}
export async function asset(req,env,path){if(!env.ASSETS)return json({error:'缺少静态资源 ASSETS 绑定'},503);const r=await env.ASSETS.fetch(new Request(new URL(path,req.url),req));const headers=new Headers(r.headers);for(const [k,v] of Object.entries(security))headers.set(k,v);const metadata=r.ok&&req.method==='GET'&&/\.html$/.test(path)?pageMetadata(req):'';if(metadata&&headers.get('Content-Type')?.includes('text/html')){const html=await r.text();headers.delete('Content-Length');headers.delete('ETag');return new Response(html.replace('</head>',metadata+'</head>'),{status:r.status,headers})}return new Response(r.body,{status:r.status,headers})}
export function text(d,k,max){const v=d[k];if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('字段无效：'+k);return v.trim()}
export function int(d,k,max=1000000){const v=d[k];if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('数值无效：'+k);return v}
export async function body(req){if(!sameOrigin(req))throw Error('来源验证失败');if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw Error('JSON required');if(Number(req.headers.get('Content-Length')||0)>32768)throw Error('请求过大');const raw=await req.text();if(raw.length>32768)throw Error('请求过大');const d=JSON.parse(raw);if(!d||typeof d!=='object'||Array.isArray(d))throw Error('JSON对象必填');return d}
