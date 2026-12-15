import test from 'node:test';import assert from 'node:assert/strict';import {createPairing} from './agent-pairing.mjs';
test('owner-only server pairing retains token privately and reveals only its fingerprint',async()=>{
 let saved,allowed=false,active=false,fail=false,now=1800000000000,calls=0;
 const storage={get:async()=>saved,set:async v=>{saved=v}};
 const pairing=createPairing({storage,assertOwner:async()=>{if(!allowed)throw Error('owner required')},clock:()=>now,fetcher:async(url,init)=>{
  calls++;assert.equal(url,'https://aiwaik.cn/api/research/agent-status');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer '+saved.token);
  if(fail)throw Error('test internal error '+saved.token);
  return active?Response.json({state:'active',scope:'content-ingest-only',pairing_revision:1}):new Response(null,{status:401});
 }});
 await assert.rejects(()=>pairing.begin(),/owner required/);assert.equal(saved,undefined);assert.equal(calls,0);
 allowed=true;const first=await pairing.begin();assert.match(saved.token,/^wk_agent_v1_[a-f0-9]{64}$/);
 assert.match(first.fingerprint,/^[a-f0-9]{64}$/);assert.equal(first.authorization_url,'https://aiwaik.cn/admin/agent-credentials#pair='+first.fingerprint);
 assert.ok(!JSON.stringify(first).includes(saved.token));assert.equal((await pairing.begin()).fingerprint,first.fingerprint);
 assert.equal((await pairing.check()).state,'authorization-required');await assert.rejects(()=>pairing.tokenForServer(),/尚未授权/);
 fail=true;await assert.rejects(()=>pairing.check(),e=>e.message==='外快授权状态暂不可用'&&!e.message.includes(saved.token));fail=false;
 active=true;assert.equal((await pairing.check()).state,'connected');assert.equal(saved.pending_until,0);assert.equal(await pairing.tokenForServer(),saved.token);assert.deepEqual(await pairing.begin(),{state:'connected'});
 active=false;assert.equal((await pairing.check()).state,'authorization-required');const next=await pairing.begin();assert.notEqual(next.fingerprint,first.fingerprint);
 allowed=false;await assert.rejects(()=>pairing.tokenForServer(),/owner required/);
});
