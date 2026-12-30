import test from 'node:test';
import assert from 'node:assert/strict';
import {openDB} from './domestic/sqlite.mjs';
import {initBenefits,publicBenefits,recordBenefitClick,benefitDestination} from './benefits.mjs';
import {radarStatus,RADAR_ORIGIN} from './freebie-radar.mjs';
import {requestCollection,collectionStatus,COLLECTION_INTERVAL} from './chatgpt-collection.mjs';
import {requestCatalogs} from './chatgpt-catalogs.mjs';
const json=(data,status=200)=>Response.json(data,{status});
test('explicitly ended and suspicious Radar titles remain evidence but inaccessible from list, detail, saved and navigation',async t=>{
 const db=openDB(':memory:');t.after(()=>db.close());await initBenefits(db);
 const now=Math.floor(Date.now()/1000),ids=Array.from({length:5},(_,i)=>String(i+1).padStart(8,'0')+'-0000-4000-8000-000000000000');
 const titles=['薅羊毛，十天WPS大会员，已经没了','共享账号免费领取','正常公开资源','来源提供入口','已结束的官方活动复盘'];
 for(let i=0;i<titles.length;i++){
  const source=i===4?'https://example.org/':RADAR_ORIGIN;
  const conditions=i===3?'上游标为直接免费。\n入口类型：platform\n':'上游标为直接免费。\n入口类型：reference\n';
  await db.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)').bind(ids[i],titles[i],'example','说明',conditions,'ai',source,'https://example.org/claim',0,null,now).run();
 }
 const list=await (await publicBenefits(db,json,now,0,null,'','',RADAR_ORIGIN)).json();
 assert.equal(list.total,2);assert.deepEqual(list.items.map(x=>x.id),ids.slice(2,4));
 assert.equal(list.items[0].availability_status,'unverified');assert.equal(list.items[0].claim_status,'reference-only');
 assert.equal(list.items[1].claim_status,'source-provided-unverified');
 for(const id of ids.slice(0,2)){
  assert.deepEqual((await (await publicBenefits(db,json,now,0,id)).json()).items,[]);
  assert.equal(await benefitDestination(db,id,now),null);
  assert.equal((await recordBenefitClick(db,{id},json,now)).status,404);
 }
 assert.deepEqual((await (await publicBenefits(db,json,now,0,null,'','',RADAR_ORIGIN,{ids:ids.slice(0,4).join(',')})).json()).unavailable,ids.slice(0,2));
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM sf_benefits').first()).n,5);
 assert.equal((await benefitDestination(db,ids[4],now)),'https://example.org/claim');
 const status=await radarStatus(db);assert.equal(status.stored,4);assert.equal(status.available,2);assert.equal(status.held_entries,2);assert.equal(status.platform_entries,1);assert.equal(status.pending_entries,1);
});
test('same-slot stale running radar lock resumes, success is idempotent and older requests rejected',async t=>{
 const db=openDB(':memory:');t.after(()=>db.close());
 const now=Math.floor(Date.now()/1000),d={schema_version:1,target:'radar',slot:Math.floor(now/COLLECTION_INTERVAL),requested_at:now};
 await collectionStatus(db);
 await db.prepare("INSERT INTO sf_chatgpt_collection VALUES(1,?,?,'running',0)").bind(d.slot,now-901).run();
 let calls=0;const fetcher=async()=>{calls++;return Response.json({offset:0,limit:100,total:1,items:[{id:1,title:'Normal offer',url:'https://example.org/a',kind:'freebie',obtain:'free',category:'ai',status:'active',first_seen_at:new Date((now-1)*1000).toISOString()}]})};
 const busy={schema_version:2,target:'catalogs',slot:d.slot,requested_at:now};
 const r=await requestCatalogs(db,busy,now,fetcher,{radar:true,handbook:false,learn:false});
 assert.equal(r.state,'progress');assert.equal(r.result.state,'synced');assert.equal(calls,1);
 assert.equal((await requestCatalogs(db,busy,now,fetcher,{radar:true,handbook:false,learn:false})).state,'synced');assert.equal(calls,1);
 assert.equal((await requestCollection(db,d,now,fetcher)).state,'duplicate');
 const status=await collectionStatus(db);assert.equal(status.state,'synced');assert.equal(status.slot,d.slot);assert.equal(status.activated,true);
});
test('failure preserves last real snapshot, old slot and fresh lock cannot re-run',async t=>{
 const db=openDB(':memory:');t.after(()=>db.close());const now=Math.floor(Date.now()/1000),d={schema_version:1,target:'radar',slot:Math.floor(now/COLLECTION_INTERVAL),requested_at:now};
 await collectionStatus(db);await db.prepare("INSERT INTO sf_chatgpt_collection VALUES(1,?,?,'running',0)").bind(d.slot,now-1).run();
 let calls=0;const fetcher=async()=>{calls++;return new Response('rate-limited',{status:429})};
 assert.equal((await requestCollection(db,d,now,fetcher)).state,'duplicate');assert.equal(calls,0);
 await db.prepare('UPDATE sf_chatgpt_collection SET attempt=? WHERE id=1').bind(now-901).run();
 assert.equal((await requestCollection(db,d,now,fetcher)).state,'failed');assert.equal(calls,1);
 assert.equal((await requestCollection(db,d,now,fetcher)).state,'duplicate');assert.equal(calls,1);
 assert.equal((await collectionStatus(db)).activated,false);
});

test('observed transfer/eligibility-workaround titles are held, ordinary account registration is not',async t=>{
 const db=openDB(':memory:');t.after(()=>db.close());await initBenefits(db);
 const now=Math.floor(Date.now()/1000), titles=['送100个10亿muse账号','趁热，送点苹果美区 iCloud 200G 教育云盘账号','Google刷不到学生认证，显示不能参与的，可以试试这个方法','耍猴来着，退钱散了，活动都没了','只需要注册账号即可查看试用','教师认证送6个月会员，有教师资格证的可以领了'];
 for(let i=0;i<titles.length;i++)await db.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)').bind(String(i+1).padStart(8,'0')+'-0000-4000-8000-000000000000',titles[i],'Radar','说明','上游标为直接免费。','ai',RADAR_ORIGIN,'https://example.org/claim',0,null,now).run();
 const d=await (await publicBenefits(db,json,now,0,null,'','',RADAR_ORIGIN)).json();
 assert.equal(d.total,2);assert.deepEqual(d.items.map(x=>x.title),titles.slice(4));
 const status=await radarStatus(db);assert.equal(status.held_entries,4);assert.equal(status.stored,6);
});
