import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openDB} from './sqlite.mjs';
import {domesticAI} from './model.mjs';
const dir=await mkdtemp(join(tmpdir(),'shop-cn-')),base='http://127.0.0.1:18766',password='local-test-password-123',dbpath=join(dir,'shop.sqlite3');
let proc;
async function start(){
 proc=spawn(process.execPath,['domestic/server.mjs'],{env:{...process.env,SHOP_PASSWORD:password,PORT:'18766',HOST:'127.0.0.1',SHOP_PUBLIC_ORIGIN:base,SHOP_DB:dbpath,SHOP_CRON:'off',SHOP_CUSTOMER_REGISTRATION:'on',SHOP_CN_AI_ALLOW:'0'},stdio:['ignore','inherit','inherit']});
 for(let i=0;i<100;i++){try{const r=await fetch(base+'/health');if(r.ok)return await r.json()}catch{}if(proc.exitCode!==null)throw Error('server exited');await new Promise(r=>setTimeout(r,100))}
 throw Error('server not ready');
}
async function stop(){if(proc&&proc.exitCode===null){const done=once(proc,'exit');proc.kill('SIGTERM');await done}}
const auth={Authorization:'Basic '+btoa('shop:'+password)};
const get=(path,cookie)=>fetch(base+path,{headers:cookie?{Cookie:cookie}:auth});
const post=(path,data,cookie)=>fetch(base+path,{method:'POST',headers:{...(cookie?{Cookie:cookie}:auth),Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)});
try{
 const h=await start();assert.equal(h.edition,'china-container');assert.equal(h.revision,'dual-v8');
 assert.equal((await fetch(base+'/')).status,200);
 assert.equal((await fetch(base+'/api/admin/growth')).status,401);
 const r=await post('/api/customer/register',{nickname:'本地测试A',agree:true});assert.equal(r.status,201,await r.clone().text());const cookie=r.headers.get('set-cookie').split(';')[0];
 const b=await post('/api/customer/register',{nickname:'本地测试B',agree:true});assert.equal(b.status,201);const other=b.headers.get('set-cookie').split(';')[0];
 assert.equal((await post('/api/customer/claim',{product:'home'},cookie)).status,200);
 assert.equal((await post('/api/customer/entry',{product:'home',label:'持久化测试',note:'仅测试',status:'待反馈'},cookie)).status,201);
 assert.equal((await get('/api/admin/growth',cookie)).status,401);
 assert.deepEqual(await (await get('/api/customer/entries?product=home',other)).json(),[]);
 const source={title:'Local acceptance tutorial',kind:'tutorial',url:'https://example.org/fixture'};
 assert.equal((await post('/api/admin/evolution/materials',source,cookie)).status,401);
 assert.equal((await post('/api/admin/evolution/materials',source)).status,200);
 assert.equal((await post('/api/admin/evolution/materials',{...source,rights:'permission-recorded'})).status,400);
 assert.equal((await post('/api/admin/evolution/materials',{...source,title:'Updated local acceptance tutorial'})).status,200);
 const materials=await (await get('/api/admin/evolution/materials')).json();
 assert.equal(materials.sources.length,1);assert.equal(materials.sources[0].title,'Updated local acceptance tutorial');assert.equal(materials.sources[0].rights,'link-only');
 const cycle=await post('/api/admin/evolution/run',{});assert.equal(cycle.status,200,await cycle.clone().text());const result=await cycle.json();assert.equal(result.cold.state,'hypothesis');assert.equal(result.cold.created_draft,true);
 const cold=await (await get('/api/admin/cold')).json();assert.equal(cold.pilots.length,1);
 const goods=await (await get('/api/admin/goods')).json();const g=goods.goods.find(x=>x.mode==='cold-template');assert.ok(g);
 assert.equal((await post('/api/admin/goods/publish',{id:g.id,original:true,quality:true,claims:true,platform:true})).status,200);
 assert.equal((await fetch(base+'/p/'+g.id)).status,200);
 assert.equal((await post('/api/admin/commerce/prepare',{})).status,200);
 const commercial=await (await get('/api/admin/commerce')).json();assert.equal(commercial.configured,false);assert.equal(commercial.offers.length,1);
 await stop();await start();
 assert.equal((await (await get('/api/admin/evolution/materials')).json()).sources[0].title,'Updated local acceptance tutorial');
 assert.equal((await (await get('/api/customer/entries?product=home',cookie)).json())[0].label,'持久化测试');
 assert.equal((await fetch(base+'/p/'+g.id)).status,200);
 assert.equal((await post('/api/admin/evolution/run',{})).status,200);
 const after=await (await get('/api/admin/cold')).json();assert.equal(after.pilots.length,1);
 await stop();
 const db=openDB(dbpath);await db.prepare('CREATE TABLE fixture(id INTEGER PRIMARY KEY)').run();await assert.rejects(()=>db.batch([db.prepare('INSERT INTO fixture VALUES(1)'),db.prepare('INSERT INTO fixture VALUES(1)')]));assert.equal((await db.prepare('SELECT COUNT(*) n FROM fixture').first()).n,0);db.close();
 assert.equal(domesticAI({}),null);
 const provider=domesticAI({SHOP_CN_AI_ALLOW:'1',SHOP_CN_AI_KEY:'fixture-only',SHOP_CN_AI_MODEL:'qwen-plus'},async(url,opts)=>{assert.equal(new URL(url).hostname,'dashscope.aliyuncs.com');assert.equal(opts.redirect,'error');assert.equal(JSON.parse(opts.body).model,'qwen-plus');return Response.json({choices:[{message:{content:'fixture'}}]})});
 assert.equal((await provider.run('ignored',{messages:[{role:'user',content:'fixture'}],max_tokens:1800})).choices[0].message.content,'fixture');
 assert.throws(()=>domesticAI({SHOP_CN_AI_ALLOW:'1',SHOP_CN_AI_KEY:'fixture',SHOP_CN_AI_MODEL:'qwen-plus',SHOP_CN_AI_BASE:'https://example.com/compatible-mode/v1'}));
 console.log('China runtime: real SQLite, HTTP, account isolation, offline cold start, publication, restart persistence, transaction rollback and mocked mainland AI passed.');
}finally{await stop();await rm(dir,{recursive:true,force:true})}
