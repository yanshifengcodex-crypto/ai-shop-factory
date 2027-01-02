import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from './worker.mjs';
import {openDB} from './domestic/sqlite.mjs';
import {initBenefits,radarHoldMarker,personalBenefits,publicBenefitGuard,radarRisk} from './benefits.mjs';
import {RADAR_ORIGIN,radarStatus,syncRadar,convertRadarItem,RADAR_RESET_REVISION} from './freebie-radar.mjs';
test('unsafe Radar text is hidden across public surfaces, and later sync cannot revive it',async()=>{
const db=openDB(':memory:'); await initBenefits(db);
try{
const now=Math.floor(Date.now()/1000), env={DB:db,SHOP_RADAR_BENEFITS:'1'},origin='https://aiwaik.example';
const req=async(path,opt)=>worker.fetch(new Request(origin+path,opt),env,{});
const fixtures=[
 ['教程有条件免费','普通注册账号即可查看试用；个人创建自己的API Key，切勿分享密码','来源条件正常',true],
 ['教师认证送6个月会员','有资格证者核对官方名单','正常',true],
 ['AI端点查看官方资料','文档说明如何设置密钥；不上传客户信息','来源正常',true],
 ['[NSFW]合成标题','提供模拟色块','正常',false],
 ['可免费体验的图像工具','介绍支持漏点图生成','正常',false],
 ['发几个之前注册的模拟账号','只用虚构描述','正常',false],
 ['模拟账号说明','格式：email—password—2FA，纯虚构格式','正常',false],
 ['模拟密钥泄漏条目','密钥：SYNTHETIC_EXAMPLE_ONLY_0000','正常',false],
 ['云配额源说明','摘要看似普通','API Key: SYNTHETIC_EXAMPLE_ONLY_1111',false],
 ['邀请码（没有了）','只保留历史证据','正常',false],
 ['正常标题','本次活动已结束；不再领取','正常',false],
 ['上游说明','只读线索','官方入口含?token=SYNTHETIC_EXAMPLE_ONLY_2222',false],
 ['测试独立凭据样式','sk-SYNTHETIC_EXAMPLE_ONLY_3333','正常',false],
 ['分享工作流提示词','可以发几个提示词；每个人用自己的账号','正常',true],
 ['已有审核官方链接','教学材料含NSFW过滤字眼','正常',true,'https://example.org/']
];
const ids=[];let checks=0;const check=(...a)=>{assert.equal(...a);checks++};const eq=(...a)=>{assert.deepEqual(...a);checks++};
assert.ok(Buffer.byteLength(publicBenefitGuard("v."))<6000,"keep shared D1 source predicate compact");
for(let i=0;i<fixtures.length;i++){const [title,summary,conditions,allowed,src=RADAR_ORIGIN]=fixtures[i],id=String(i+1).padStart(8,'0')+'-0000-4000-8000-000000000000';ids.push(id);await db.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)').bind(id,title,'fixture',summary,'上游标为直接免费。\n入口类型：reference\n'+conditions+(src===RADAR_ORIGIN&&radarRisk({id,title,summary,conditions})?radarHoldMarker:''),'ai',src,'https://example.org/claim',0,null,now).run()}
const open=()=>fixtures.flatMap((x,i)=>x[3]&&x[4]===undefined?[ids[i]]:[]);
const list=await req('/api/benefits?offset=0&limit=24');check(list.status,200);const ld=await list.json();eq(ld.items.map(x=>x.id),open());check(ld.total,open().length);
const batch=await(await req('/api/benefits?ids='+ids.slice(0,-1).join(','))).json();eq(batch.items.map(x=>x.id),open());
for(let i=0;i<fixtures.length-1;i++){const f=fixtures[i],id=ids[i],expected=!!f[3];const detail=await(await req('/api/benefits?id='+id)).json();check(detail.items.length,expected?1:0);const search=await(await req('/api/benefits?q='+encodeURIComponent(f[0]))).json();check(search.items.some(x=>x.id===id),expected);const go=await req('/benefits/go/'+id);check(go.status,expected?302:410);if(!expected){check(go.headers.get('Location'),null);check((await req('/api/benefits/click',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id})})).status,404)}}
// Legacy rows already in D1 must stay hidden even with no marker and without a synchronization.
await db.prepare('UPDATE sf_benefits SET conditions=? WHERE id=?').bind('上游标为直接免费。\n入口类型：reference\n正常',ids[3]).run();
check((await(await req('/api/benefits?id='+ids[3])).json()).items.length,0);
const radar=await radarStatus(db);check(radar.available,open().length);check(radar.held_entries,fixtures.length-1-open().length);
await db.prepare('INSERT INTO sf_radar_reset VALUES(?,?,0,0)').bind(RADAR_RESET_REVISION,now).run();
const item=(id,title,summary='说明')=>({id,title,summary,url:'https://example.org/item/'+id,kind:'freebie',obtain:'free',category:'ai',status:'active',first_seen_at:new Date((now-1)*1000).toISOString()});
const newItem=item(999,'模拟成人NSFW源','说明'),okItem=item(1000,'普通合法新来源','只需自己的账号');const keyItem=item(1001,'测试说明','API Key: SYNTHETIC_EXAMPLE_ONLY_4444');const rId=(await convertRadarItem(newItem,now)).id,okId=(await convertRadarItem(okItem,now)).id,keyId=(await convertRadarItem(keyItem,now)).id;let upstream=[newItem,okItem,keyItem];const fetcher=async()=>Response.json({offset:0,limit:100,total:upstream.length,items:upstream});
let sr=await syncRadar(db,fetcher,now+1000);check(sr.state,'synced');check((await(await req('/api/benefits?id='+rId)).json()).items.length,0);check((await(await req('/api/benefits?id='+okId)).json()).items.length,1);check((await(await req('/api/benefits?id='+keyId)).json()).items.length,0);let held=await db.prepare('SELECT conditions FROM sf_benefits WHERE id=?').bind(rId).first();check(held.conditions.includes(radarHoldMarker),true);
upstream=[item(999,'已修正的无害源标题','已去除原风险'),okItem];sr=await syncRadar(db,fetcher,now+2001);check(sr.state,'synced');check((await(await req('/api/benefits?id='+rId)).json()).items.length,0);held=await db.prepare('SELECT conditions FROM sf_benefits WHERE id=?').bind(rId).first();check(held.conditions.includes(radarHoldMarker),true);check((await req('/benefits/go/'+rId)).status,410);check((await(await req('/api/benefits?id='+okId)).json()).items.length,1);
await db.prepare('CREATE TABLE IF NOT EXISTS sf_users(id TEXT PRIMARY KEY)').run();await db.prepare('INSERT INTO sf_users VALUES(?)').bind('fixture-user').run();await personalBenefits(db,'fixture-user','benefit-personal','GET',{},Response.json);await db.prepare('INSERT INTO sf_benefit_saves VALUES(?,?,?)').bind('fixture-user',rId,now).run();const saved=await(await personalBenefits(db,'fixture-user','benefit-personal','GET',{include:'1'},Response.json)).json();check(saved.unavailable[0].title,'安全隔离的福利');check(saved.active.length,0);console.log('PASS '+checks+' assertions through worker.fetch and sticky sync');
}finally{db.close();}
});
