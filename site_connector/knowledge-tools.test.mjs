import test from 'node:test';import assert from 'node:assert/strict';import {createKnowledgeTools} from './knowledge-tools.mjs';
test('fixed private endpoints, scoped token only, conflict recovery, sanitized transport failure',async()=>{
 let allowed=false,calls=[],mode='ok';
 const token='wk_agent_v1_'+'a'.repeat(64);
 const tools=createKnowledgeTools({pairing:{tokenForServer:async()=>{if(!allowed)throw Error('owner required');return token}},fetcher:async(url,options)=>{
  calls.push({url,options});if(mode==='fail')throw Error(token);return Response.json(mode==='conflict'?{error:'cursor-conflict',cursor:{revision:2}}:{state:'ok'},{status:mode==='conflict'?409:200});
 }});
 await assert.rejects(()=>tools.knowledge_pool_read({}),/owner required/);assert.equal(calls.length,0);
 allowed=true;
 for(const [tool,path] of [['knowledge_pool_read','/api/research/knowledge/list'],['knowledge_pool_ingest','/api/research/knowledge/ingest'],['knowledge_pool_progress','/api/research/knowledge/progress'],['register_opportunity_source','/api/research/opportunity-source'],['get_opportunity_source','/api/research/opportunity-source/status']]){
  assert.deepEqual(await tools[tool]({}),{state:'ok'});assert.equal(calls.at(-1).url,'https://aiwaik.cn'+path);assert.equal(calls.at(-1).options.redirect,'error');assert.equal(calls.at(-1).options.headers.Authorization,'Bearer '+token);
 }
 mode='conflict';assert.equal((await tools.knowledge_pool_ingest({})).cursor.revision,2);
 mode='fail';await assert.rejects(()=>tools.knowledge_pool_read({}),e=>e.message==='外快知识池请求失败'&&!e.message.includes(token));
});
