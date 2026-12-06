// Mainland-China DashScope adapter; never silently fall back to foreign endpoints.
export function domesticAI(env,fetcher=fetch){
 const key=env.SHOP_CN_AI_KEY,model=env.SHOP_CN_AI_MODEL;
 if(env.SHOP_CN_AI_ALLOW!=='1'||!key||!model)return null;
 if(!/^[a-zA-Z0-9_.-]{1,100}$/.test(model))throw Error('invalid domestic model name');
 const url=new URL(env.SHOP_CN_AI_BASE||'https://dashscope.aliyuncs.com/compatible-mode/v1');
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||!(url.hostname==='dashscope.aliyuncs.com'||/^[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com$/.test(url.hostname))||url.pathname.replace(/\/$/,'')!=='/compatible-mode/v1')throw Error('domestic AI endpoint not allowed');
 url.pathname='/compatible-mode/v1/chat/completions';
 return {provider:'dashscope-cn',model,async run(_model,opts){
  const messages=opts.messages;if(!Array.isArray(messages)||JSON.stringify(messages).length>18000)throw Error('AI input limit');
  const r=await fetcher(url.toString(),{method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,messages,max_tokens:Math.min(1800,opts.max_tokens),temperature:0.3})});
  if(!r.ok)throw Error('domestic model request failed');
  const t=await r.text();if(t.length>100000)throw Error('AI response limit');
  return JSON.parse(t);
 }};
}
