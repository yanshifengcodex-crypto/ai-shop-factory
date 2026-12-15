import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {openDB} from './domestic/sqlite.mjs';
import {agentIngestAuth,agentAdmin} from './agent-credentials.mjs';
const origin='https://shop.example',base='/api/admin/agent-credentials',receipt='/api/research/experience/receipts',password='ci-agent-test-password-123';
const legacy='legacy-research-fixture-123456789000';
const operator={Authorization:'Basic '+btoa('shop:'+password),Origin:origin,'Content-Type':'application/json'};
const request=(path,method='GET',headers={},body)=>new Request(origin+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
const send=(env,path,body,headers=operator)=>worker.fetch(request(path,'POST',headers,body),env);
test('operator creates distinct scoped credentials, stores only hash, lists no secret',async t=>{
 const DB=openDB(':memory:');t.after(()=>DB.close());const env={DB,SHOP_PASSWORD:password,SHOP_RESEARCH_TOKEN:legacy};
 assert.equal((await worker.fetch(request(base),env)).status,401);
 assert.equal((await send(env,base,{name:'chat',days:90},{...operator,Origin:'https://foreign.example'})).status,403);
 assert.equal((await send(env,base,{name:'chat',days:0})).status,400);
 const a=await send(env,base,{name:'chat',days:90});assert.equal(a.status,201);assert.equal(a.headers.get('Cache-Control'),'no-store');
 const first=await a.json(),second=await (await send(env,base,{name:'another',days:30})).json();
 assert.match(first.token,/^wk_agent_v1_[a-f0-9]{64}$/);assert.notEqual(first.token,second.token);
 const raw=await DB.prepare('SELECT * FROM sf_agent_credentials WHERE id=?').bind(first.id).first();
 assert.equal(raw.token_sha.length,64);assert.ok(!JSON.stringify(raw).includes(first.token));
 const list=await (await worker.fetch(request(base,'GET',operator),env)).json();
 assert.equal(list.items.length,2);assert.ok(!JSON.stringify(list).includes('token_sha'));assert.ok(!JSON.stringify(list).includes(first.token));
 const bearer={Authorization:'Bearer '+first.token,'Content-Type':'application/json'};
 const result=await send(env,receipt,{items:[{id:'ch0448.md',version:1,request_sha256:'a'.repeat(64)}]},bearer);
 assert.equal(result.status,200);assert.equal((await result.json()).scope,'ingestion-only');
 assert.equal((await send(env,receipt,{items:[]},{...bearer,Authorization:'Bearer '+legacy})).status,400);
 for(const path of [base,base+'/revoke','/api/review/experience/auto','/api/review/experience','/api/research/inbox','/api/research/catalog-refresh','/api/research/editorial','/api/research/file/'+'a'.repeat(64)])assert.equal((await send(env,path,{},bearer)).status,401,path);
 assert.equal((await worker.fetch(request(receipt,'GET',bearer),env)).status,401);
 assert.equal((await send(env,base+'/revoke',{id:first.id})).status,200);
 assert.equal((await send(env,base+'/revoke',{id:first.id})).status,200);
 assert.equal((await send(env,receipt,{items:[]},bearer)).status,401);
 assert.equal((await send(env,receipt,{items:[]},{...bearer,Authorization:'Bearer '+second.token})).status,400);
});
test('scoped authorization expires precisely and refuses malformed or unauthorized paths',async t=>{
 const DB=openDB(':memory:');t.after(()=>DB.close());const env={DB};const now=1800000000;
 const created=await (await agentAdmin(request(base,'POST',operator,{name:'fixture',days:30}),env,base,now)).json();
 const bearer={Authorization:'Bearer '+created.token,'Content-Type':'application/json'};
 for(const p of [receipt,'/api/research/opportunity-source','/api/research/experience','/api/research/experience/image'])assert.equal(await agentIngestAuth(request(p,'POST',bearer,{}),env,p,now),true);
 assert.equal(await agentIngestAuth(request(receipt,'POST',bearer,{}),env,receipt,created.expires),false);
 assert.equal(await agentIngestAuth(request(receipt,'POST',{Authorization:'Bearer '+created.token+'x'},{}),env,receipt,now),false);
 assert.equal(await agentIngestAuth(request('/api/research/inbox','POST',bearer,{}),env,'/api/research/inbox',now),false);
 assert.equal(await agentIngestAuth(request(receipt,'POST',bearer,{}),{},receipt,now),false);
});


test('new agent submits exact private Markdown and independently reads matching receipt without old research secret',async t=>{
 const DB=openDB(':memory:');t.after(()=>DB.close());const env={DB,SHOP_PASSWORD:password};
 const created=await (await send(env,base,{name:'isolated chat fixture',days:30})).json();
 const bearer={Authorization:'Bearer '+created.token,'Content-Type':'application/json'};
 const id='opp-agent-credential-fixture',primary='https://www.w3.org/TR/webvtt/',record={schema_version:1,id,title:'Synthetic agent research',primary_url:primary,discovered_day:new Date().toISOString().slice(0,10),evidence_urls:[primary,'https://ffmpeg.org/ffmpeg.html'],research_summary:'Isolated synthetic test, no real demand or customer claims.'};
 const sourceRes=await send(env,'/api/research/opportunity-source',record,bearer);assert.equal(sourceRes.status,200);
 const source=await sourceRes.json();assert.equal(source.database_verified,true);
 const draft={schema_version:3,kind:'opportunity',source_id:id,source_sha:source.source_sha,source_url:primary,editorial_version:1,title:'Synthetic agent article',markdown:'## Example\n\nAn isolated research fixture, never published.'};
 const posted=await send(env,'/api/research/experience',draft,bearer);assert.equal(posted.status,200);
 const saved=await posted.json();assert.equal(saved.database_verified,true);assert.equal(saved.published,false);assert.equal(saved.id,id);
 const request_sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(draft)))),x=>x.toString(16).padStart(2,'0')).join('');
 assert.equal(saved.request_sha256,request_sha256);
 const read=await (await send(env,receipt,{items:[{id,version:1,request_sha256}]},bearer)).json();
 assert.equal(read.scope,'ingestion-only');assert.equal(read.items.length,1);assert.equal(read.items[0].digest,saved.digest);assert.equal(read.items[0].state,'stored-draft');
 const list=await (await worker.fetch(request('/api/opportunities'),env)).json();assert.deepEqual(list.items,[]);
 assert.equal((await send(env,'/api/review/experience',{id,version:1,digest:saved.digest,decision:'approve'},bearer)).status,401);
 await send(env,base+'/revoke',{id:created.id});
 assert.equal((await send(env,receipt,{items:[{id,version:1,request_sha256}]},bearer)).status,401);
});


test('client-generated pairing activates only after explicit operator approval; no credential disclosed; revoked fingerprint cannot be replayed',async t=>{
 const DB=openDB(':memory:');t.after(()=>DB.close());const env={DB,SHOP_PASSWORD:password,SHOP_RESEARCH_TOKEN:legacy};
 const token='wk_agent_v1_'+Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
 const challenge=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 const bearer={Authorization:'Bearer '+token,'Content-Type':'application/json'},status='/api/research/agent-status',pair=base+'/pair',data={name:'private fixture',days:90,challenge,confirm:true};
 assert.equal((await send(env,status,{},bearer)).status,401);
 assert.equal((await send(env,pair,data,{})).status,401);
 assert.equal((await send(env,pair,data,{...operator,Origin:'https://foreign.example'})).status,403);
 assert.equal((await send(env,pair,{...data,confirm:false})).status,400);
 assert.equal((await send(env,pair,{...data,challenge:token})).status,400);
 const approval=await send(env,pair,data);assert.equal(approval.status,201);
 const saved=await approval.json();assert.equal(saved.state,'paired');assert.ok(!('token' in saved));assert.ok(!JSON.stringify(saved).includes(challenge));
 assert.equal((await send(env,pair,data)).status,409);
 assert.equal((await send(env,status,{},{...bearer,Authorization:'Bearer '+challenge})).status,401);
 assert.equal((await send(env,status,{},{...bearer,Authorization:'Bearer '+legacy})).status,401);
 assert.equal((await send(env,status,{},bearer)).status,200);
 assert.equal((await send(env,'/api/review/experience/auto',{},bearer)).status,401);
 assert.equal((await send(env,base+'/revoke',{id:saved.id})).status,200);
 assert.equal((await send(env,status,{},bearer)).status,401);
 assert.equal((await send(env,pair,data)).status,409);
});
