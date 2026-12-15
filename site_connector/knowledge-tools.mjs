// Server-only Site adapter. Expose only returned methods as owner-authenticated MCP tools.
// Reuse the existing pairing object's tokenForServer; never expose it as a tool.
const origin='https://aiwaik.cn';
export function createKnowledgeTools({pairing,fetcher=fetch}){
 if(typeof pairing?.tokenForServer!=='function')throw Error('existing pairing required');
 async function post(path,data){
  const token=await pairing.tokenForServer();
  let response;try{response=await fetcher(origin+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error'})}catch{throw Error('外快知识池请求失败')}
  let d;try{d=await response.json()}catch{throw Error('外快知识池响应无效')}
  // A bounded structured 409 lets the agent recover rather than blindly replay.
  if(!response.ok&&response.status!==409)throw Error('外快知识池 HTTP '+response.status);
  return d;
 }
 return {
  knowledge_pool_read:data=>post('/api/research/knowledge/list',data),
  knowledge_pool_ingest:data=>post('/api/research/knowledge/ingest',data),
  knowledge_pool_progress:data=>post('/api/research/knowledge/progress',data),
  register_opportunity_source:data=>post('/api/research/opportunity-source',data),
  get_opportunity_source:data=>post('/api/research/opportunity-source/status',data)
 };
}
