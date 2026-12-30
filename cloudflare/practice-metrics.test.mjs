import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {openDB} from './domestic/sqlite.mjs';
import {practiceFeedback,practiceSummary} from './practice-metrics.mjs';
import {initEditorial,publicEditorial,publicEditorialDetail} from './editorial.mjs';
const url='https://aiwaik.example/api/practice/feedback', t=Date.parse('2026-12-30T16:05:00Z')/1000;
const req=(data,origin='https://aiwaik.example')=>new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)});
test('public practice endpoint refuses silent or extra data; only explicit aggregate counts',async()=>{
 const DB=openDB(':memory:');try{
  const env={DB,SHOP_PASSWORD:'synthetic-test-password'};
  for(const payload of [{event:'completed'},{event:'completed',consent:false},{event:'completed',consent:true,person:'secret'},{event:'click',consent:true}])assert.equal((await worker.fetch(req(payload),env)).status,400);
  assert.equal((await worker.fetch(req({event:'completed',consent:true},'https://evil.example'),env)).status,403);
  assert.equal((await worker.fetch(new Request(url),env)).status,405);
  assert.equal((await practiceSummary(DB,t)).state,'no-submissions');
  for(const [event,when] of [['started',t],['completed',t],['completed',t-86400],['first_order',t-8*86400]])assert.equal((await practiceFeedback(req({event,consent:true}),env,when)).status,201);
  const s=await practiceSummary(DB,t);
  assert.deepEqual(s.today,{started:1,completed:1,first_order:0});
  assert.deepEqual(s.last7,{started:1,completed:2,first_order:0});
  assert.deepEqual(s.last30,{started:1,completed:2,first_order:1});
  assert.equal(s.days[0].day,'2026-12-31');
  for(const k of ['unique_users','dau','wau','mau','retention','verified_orders'])assert.equal(s[k],null);
  const columns=(await DB.prepare('PRAGMA table_info(sf_practice_counts)').all()).results.map(x=>x.name);assert.deepEqual(columns,['day','event','count']);
  await DB.prepare("UPDATE sf_practice_counts SET count=10000 WHERE day='2026-12-31' AND event='started'").run();
  assert.equal((await practiceFeedback(req({event:'started',consent:true}),env,t)).status,429);
  assert.equal((await worker.fetch(req({event:'completed',consent:true}),env)).status,201);
 }finally{DB.close()}
});
test('historical short notes remain accessible and labeled; drafts excluded',async()=>{
 const DB=openDB(':memory:');try{
  await initEditorial(DB);
  const id='4c401d22-aa0b-4f39-9e4f-9da88f0a32b9',draft='4c401d22-aa0b-4f39-9e4f-9da88f0a32ba';
  for(const [key,state] of [[id,'published'],[draft,'draft']])await DB.prepare("INSERT INTO sf_editorial VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(key,'guide',key,'sample summary','sample action','sample risk','https://example.com','test','2026-12-30',state,t,t).run();
  const json=(d,status=200)=>Response.json(d,{status});
  const feed=await (await publicEditorial(DB,json)).json();
  assert.equal(feed.items.length,1);assert.equal(feed.items[0].content_maturity,'short-note');
  const detail=await (await publicEditorialDetail(DB,id,json)).json();assert.equal(detail.detail,null);assert.equal(detail.content_maturity,'short-note');
  assert.equal((await publicEditorialDetail(DB,draft,json)).status,404);
  await DB.prepare('INSERT INTO sf_editorial_details VALUES(?,?,?)').bind(id,JSON.stringify({sections:[{heading:'one',body:'a'.repeat(150)},{heading:'two',body:'b'.repeat(150)},{heading:'three',body:'c'.repeat(150)}],related_kits:[]}),'test').run();
  assert.equal((await (await publicEditorial(DB,json)).json()).items[0].content_maturity,'body-present');
  assert.equal((await (await publicEditorialDetail(DB,id,json)).json()).content_maturity,'body-present');
 }finally{DB.close()}
});
