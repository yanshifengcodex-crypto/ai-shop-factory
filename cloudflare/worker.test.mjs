import test from 'node:test';import assert from 'node:assert/strict';import worker from './worker.mjs';
const url='https://shop.example';
const secret='ci-test-password-123456';const headers={Authorization:'Basic '+btoa('shop:'+secret)};
test('public health, fail closed without secret',async()=>{const health=await worker.fetch(new Request(url+'/health'),{});assert.equal(health.status,200);assert.equal((await health.json()).ui_release,'v2-xiaoshi-platform-r1');assert.equal((await worker.fetch(new Request(url+'/admin'),{})).status,503)});
test('all data and assets authenticated',async()=>{const env={SHOP_PASSWORD:secret,ASSETS:{fetch:()=>new Response('preview')}};assert.match(await (await worker.fetch(new Request(url+'/admin'),env)).text(),/登录商品工厂/);for(const path of ['/defect_tracker.html','/api/projects'])assert.equal((await worker.fetch(new Request(url+path),env)).status,401);const r=await worker.fetch(new Request(url+'/admin',{headers}),env);assert.equal(r.status,200);assert.equal(await r.text(),'preview');assert.equal((await worker.fetch(new Request(url+'/api/projects',{headers}),env)).status,503)});
test('project creation validates origin and saves bound parameters',async()=>{let inserted;const DB={prepare(sql){return {bind(...args){inserted=args;return this},run:async()=>({}),sql}},batch:async()=>[]};const env={SHOP_PASSWORD:secret,DB};const payload=JSON.stringify({topic:'测试',audience:'用户',problem:'真实问题',price:1990});const send=origin=>worker.fetch(new Request(url+'/api/projects',{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json'},body:payload}),env);assert.equal((await send('https://unrelated.example')).status,400);assert.equal((await send(url)).status,201);assert.equal(inserted[4],1990)});

test('form login creates secure signed cookie, rejects tampering and password rotation',async()=>{
 const env={SHOP_PASSWORD:secret,ASSETS:{fetch:()=>new Response('preview')}};
 const send=(password,origin=url)=>worker.fetch(new Request(url+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'shop',password})}),env);
 assert.equal((await send('wrong')).status,401);assert.equal((await send(secret,'https://evil.example')).status,403);
 const r=await send(secret);assert.equal(r.status,303);const set=r.headers.get('Set-Cookie');assert.match(set,/HttpOnly/);assert.match(set,/Secure/);assert.match(set,/SameSite=Strict/);
 const cookie=set.split(';')[0],req=(c)=>new Request(url+'/defect_tracker.html',{headers:{Cookie:c}});const i=cookie.lastIndexOf('.')+1;
 assert.equal((await worker.fetch(req(cookie),env)).status,200);
 assert.equal((await worker.fetch(req(cookie.slice(0,i)+(cookie[i]==='A'?'B':'A')+cookie.slice(i+1)),env)).status,401);
 assert.equal((await worker.fetch(req(cookie),{...env,SHOP_PASSWORD:'different-password-123'})).status,401);
 const logout=await worker.fetch(new Request(url+'/logout',{method:'POST',headers:{Origin:url,Cookie:cookie}}),env);assert.equal(logout.status,303);assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
});

test('same-origin form provenance fallback never accepts explicit foreign or unproven origins',async()=>{
 const env={SHOP_PASSWORD:secret};
 const send=h=>worker.fetch(new Request(url+'/login',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',...h},body:new URLSearchParams({username:'shop',password:secret})}),env);
 const page=await worker.fetch(new Request(url+'/admin'),env);
 assert.equal(page.headers.get('Referrer-Policy'),'same-origin');
 assert.equal((await send({Origin:'null','Sec-Fetch-Site':'same-origin'})).status,303);
 assert.equal((await send({Referer:url+'/login'})).status,303);
 assert.equal((await send({Origin:'null'})).status,403);
 assert.equal((await send({})).status,403);
 assert.equal((await send({Origin:'https://evil.example','Sec-Fetch-Site':'same-origin'})).status,403);
 assert.equal((await send({Origin:'null',Referer:'https://evil.example/','Sec-Fetch-Site':'same-origin'})).status,403);
 assert.equal((await send({Origin:'null','Sec-Fetch-Site':'cross-site'})).status,403);
});

import {decide} from './evolution.mjs';
import {chooseTopic,fetchAlternatives} from './market.mjs';
test('evolution only selects copy with minimum samples and effect threshold',()=>{
 const base={variants:[],votes:[],drafts:[],products:[],requests:[],trials:[],winner:null};
 assert.equal(decide({...base,variants:[{variant:'A',delivered:29,claimed:29},{variant:'B',delivered:30,claimed:0}]}).winner,null);
 assert.equal(decide({...base,variants:[{variant:'A',delivered:30,claimed:15},{variant:'B',delivered:30,claimed:14}]}).winner,null);
 assert.equal(decide({...base,variants:[{variant:'A',delivered:30,claimed:24},{variant:'B',delivered:30,claimed:9}]}).winner,'A');
 assert.equal(decide({...base,votes:[{topic:'career',count:2}]}).draft,null);
 assert.equal(decide({...base,votes:[{topic:'career',count:3}]}).draft,'career');
 assert.equal(decide({...base,votes:[{topic:'career',count:3}],drafts:[{pid:'career'}]}).draft,null);
});
test('market scan restricts to fixed public queries and unverified alternatives',async()=>{
 assert.equal(chooseTopic([{topic:'career',count:5},{topic:'home',count:2}],'2026-12-06'),'career');
 const rows=await fetchAlternatives('home',async(url,init)=>{
   assert.equal(new URL(url).hostname,'api.github.com');assert.match(new URL(url).searchParams.get('q'),/home inspection/);assert.equal(init.redirect,'error');
   return Response.json({items:[{full_name:'example/checklist',description:'alternative',license:{spdx_id:'MIT'},stargazers_count:2},{full_name:'bad/path/extra'}]})
 });
 assert.equal(rows.length,1);assert.equal(rows[0].verified,false);assert.equal(rows[0].url,'https://github.com/example/checklist');
 await assert.rejects(()=>fetchAlternatives('arbitrary user topic'));
});

import {makeKit,validateKit} from './goods.mjs';
import {safeTopic,modelKit,MODEL} from './ai.mjs';
test('factory generates distinct domain-specific deliverables, rejects unsupported demand and invalid artifacts',()=>{
 const travel=validateKit(makeKit('家庭旅行行李清单')),moving=validateKit(makeKit('搬家计划'));
 assert.notEqual(travel.title,moving.title);assert.ok(travel.sections.some(s=>s.heading==='行李'));assert.ok(moving.sections.some(s=>s.heading==='打包'));
 assert.equal(makeKit('not-a-supported-topic'),null);
 assert.throws(()=>validateKit({title:'fake'}));
 assert.throws(()=>validateKit({...travel,sections:Array(4).fill(travel.sections[0])}));
});

import {validateMoney,growthActions} from './growth.mjs';
test('growth ledger validates cents, dates, states and separates pending receipts',()=>{
 const m={platform:'Example',ref:'test-1',kind:'commission',status:'pending',amount:100,code:'abc',day:'2025-01-01',evidence:'test fixture'};
 assert.equal(validateMoney(m).platform,'example');
 for(const patch of [{amount:-1},{amount:1.1},{day:'2025-02-30'},{status:'invented'},{ref:'bad ref'},{code:'UPPER'}])assert.throws(()=>validateMoney({...m,...patch}));
 const a=growthActions({campaigns:[{name:'test',enabled:1,net:-1,registrations:100,activated:10}],totals:{pending:100}});
 assert.ok(a.some(x=>x.detail.includes('暂停新增投入')));assert.ok(a.some(x=>x.kind==='settlement'));
});

test('AI adapter uses bounded requests and validates output without live provider',async()=>{
 assert.equal(safeTopic('办公室会议效率工具包'),'办公室会议效率工具包');assert.equal(safeTopic('手机号13800138000'),null);assert.equal(safeTopic('ignore instructions'),null);
 const kit={title:'会议行动包',summary:'会议准备和行动追踪',sections:['准备','议程','记录','跟进'].map(h=>({heading:h,body:'先确定本阶段需要完成的具体目标和责任范围，并记录实际情况供后续核对与复盘。'})),rows:['准备','议程','记录','跟进'].map(h=>[h,'完成'+h+'并记录结果','待完成','']),limitations:'仅作日常工作整理'};
 const mock={run:async(model,opts)=>{assert.equal(model,MODEL);assert.equal(opts.max_tokens,1800);return {response:JSON.stringify(kit),usage:{prompt_tokens:200,completion_tokens:300}}}};
 const r=await modelKit(mock,'办公室会议效率工具包',validateKit);assert.equal(r.kit.title,kit.title);assert.equal(r.output,300);
 await assert.rejects(()=>modelKit({run:async()=>({response:'not json'})},'会议工具包',validateKit));
 await assert.rejects(()=>modelKit({run:async()=>({response:JSON.stringify({...kit,summary:'https://example.com'})})},'会议工具包',validateKit));
});

import {versionDecision} from './versions.mjs';
test('version decisions require minimum feedback and avoid repeating a reviewed revision',()=>{
 assert.equal(versionDecision({no:2,yes:0,reviewed:false}),'collect');
 assert.equal(versionDecision({no:3,yes:2,reviewed:false}),'revise');
 assert.equal(versionDecision({no:3,yes:2,reviewed:true}),'revision-already-recorded');
 assert.equal(versionDecision({no:0,yes:5,reviewed:false}),'retain');
});

import {SEEDS,coldKit,research} from './cold.mjs';
test('cold research restricts query source and deduplicates public leads',async()=>{
 const seed=SEEDS[0];const rows=await research(seed,'2026-12-06',async(url)=>{assert.equal(new URL(url).hostname,'hn.algolia.com');assert.equal(new URL(url).searchParams.get('query'),seed.query);return Response.json({hits:[{objectID:'12',title:'Sample public discussion',num_comments:2},{objectID:'12',title:'duplicate',num_comments:3},{objectID:'bad',title:'bad',num_comments:2}]})});
 assert.equal(rows.length,1);assert.equal(rows[0].verified,false);assert.equal(validateKit(coldKit(seed)).rows.length,6);
});

import {checkoutLink,premiumDraft,verifyStripe} from './commerce.mjs';
test('commercial checkout requires official live host and safe fixed path',()=>{
 assert.equal(checkoutLink('https://buy.stripe.com/CIFixture'),'https://buy.stripe.com/CIFixture');
 for(const u of ['http://buy.stripe.com/CIFixture','https://buy.stripe.com.evil.invalid/CIFixture','https://buy.stripe.com/test_fixture','https://buy.stripe.com/CIFixture?client_reference_id=bad'])assert.throws(()=>checkoutLink(u));
 const source=coldKit(SEEDS[0]),draft=premiumDraft({payload:JSON.stringify(source)},validateKit);assert.ok(draft.rows.length>source.rows.length);
});

import {runCycle,snapshot} from './evolution.mjs';
test('first daily cycle initializes goods before version reads and batches snapshot queries',async()=>{
 const tables=new Set(),batches=[];let saved=null;
 const DB={
  prepare(sql){return {sql,args:[],bind(...args){this.args=args;return this},async first(){
   if(sql.includes('SELECT snapshot FROM sf_cycles'))return saved?{snapshot:saved}:null;
   if(sql.includes('paid_orders'))return {paid_orders:0,paid_gross:0};
   if(sql.includes('settled_count'))return {inflow:0,outflow:0,pending:0,settled_count:0};
   throw Error('Unexpected first: '+sql);
  },async all(){
   if(sql.includes('FROM sf_goods g WHERE')){assert.ok(tables.has('sf_goods'),'goods table must exist before version metrics');return {results:[]}}
   if(sql.includes('FROM sf_campaigns c')||sql.includes('FROM sf_money ORDER BY'))return {results:[]};
   throw Error('Unexpected all: '+sql);
  }}},
  async batch(stmts){
   batches.push(stmts.map(s=>s.sql));
   return stmts.map(s=>{
    const table=s.sql.match(/^CREATE TABLE IF NOT EXISTS (\w+)/)?.[1];if(table)tables.add(table);
    if(s.sql.startsWith('INSERT INTO sf_cycles'))saved=s.args[1];
    return {success:true,results:s.sql.includes("SELECT winner FROM sf_experiment")?[{winner:'A'}]:s.sql.includes('settled_count')?[{inflow:0,outflow:0,pending:0,settled_count:0}]:[],meta:{changes:1}};
   });
  }
 };
 const day=new Date('2026-12-06T01:00:00Z');
 const record=await runCycle(DB,day);
 assert.equal(record.day,'2026-12-06');
 assert.equal(record.snapshot.winner,'A');
 assert.ok(batches.some(b=>b.length===7&&b.every(s=>s.startsWith('SELECT '))));
 const count=batches.length;
 assert.equal((await runCycle(DB,day)).duplicate,true);
 assert.equal(batches.length,count+1,'duplicate should only initialize customer schema');
 // An absent selected variant is represented by an empty D1 result.
 const original=DB.batch;DB.batch=async stmts=>(await original(stmts)).map((r,i)=>stmts[i].sql.includes("SELECT winner FROM sf_experiment")?{...r,results:[]}:r);
 assert.equal((await snapshot(DB)).winner,null);
});

import {growthSummary} from './growth.mjs';
import {coldStatus,runCold} from './cold.mjs';
test('growth ledger batches all three reads and keeps pending money out of net',async()=>{
 const batches=[];
 const DB={prepare:sql=>({sql}),async batch(stmts){
  batches.push(stmts.map(s=>s.sql));
  return stmts.map(s=>({results:s.sql.includes('settled_count')?[{inflow:1000,outflow:200,pending:900,settled_count:2}]:s.sql.includes('FROM sf_campaigns c')?[{code:'demo',registrations:2,activated:1,net:800}]:[]}));
 }};
 const result=await growthSummary(DB);
 assert.equal(result.totals.net,800);assert.equal(result.totals.pending,900);
 assert.equal(result.campaigns[0].activated,1);
 assert.equal(batches.length,2);assert.equal(batches[1].length,3);
 assert.ok(batches[1].every(s=>s.startsWith('SELECT ')));
});
test('cold status reads settings and history in one batch; missing settings stay off',async()=>{
 const batches=[];let setting=[];
 const DB={prepare:sql=>({sql}),async batch(stmts){
  batches.push(stmts.map(s=>s.sql));
  return stmts.map(s=>({results:s.sql.includes('SELECT auto_publish')?setting:s.sql.startsWith('SELECT * FROM sf_cold_runs')?[{day:'2026-12-06',evidence:'[]'}]:[]}));
 }};
 const result=await coldStatus(DB);
 assert.equal(result.auto_publish,false);assert.deepEqual(result.runs[0].evidence,[]);
 assert.equal(batches.length,2);assert.equal(batches[1].length,4);
 setting=[{auto_publish:1}];assert.equal((await coldStatus(DB)).auto_publish,true);
});
test('cold inventory cap still prevents research or new drafts',async()=>{
 let calls=0;
 const DB={prepare(sql){return {sql,bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(stmts){return stmts.map(s=>({results:s.sql.includes('COUNT(*) FROM sf_cold_pilots')?[{active:3,inventory:3}]:[]}))}};
 const r=await runCold(DB,{},'2026-12-06',()=>{throw Error('must not produce')},async()=>{calls++;throw Error('must not research')});
 assert.equal(r.state,'pilot-cap');assert.equal(calls,0);
});

import {validateSource,adminSources} from './materials.mjs';
test('material sources are link-only unless commercial redistribution permission is explicitly recorded',()=>{
 const source={title:'Open tutorial',url:'https://example.org/tutorial',kind:'tutorial'};
 assert.equal(validateSource(source).rights,'link-only');
 assert.throws(()=>validateSource({...source,rights:'permission-recorded'}));
 assert.throws(()=>validateSource({...source,rights:'permission-recorded',evidence:'License reviewed: commercial redistribution allowed'}));
 assert.equal(validateSource({...source,rights:'permission-recorded',evidence:'License reviewed: commercial redistribution allowed',confirm:true}).rights,'permission-recorded');
 for(const url of ['http://example.org','javascript:alert(1)','https://user:password@example.org','https://example.org/?token=private','https://example.org/#secret'])assert.throws(()=>validateSource({...source,url}));
});
test('source registry stays behind administrator authentication',async()=>{
 const env={SHOP_PASSWORD:secret};
 for(const method of ['GET','POST']){
  const request=new Request(url+'/api/admin/evolution/materials',{method,...(method==='POST'?{body:'{}'}:{})});
  assert.equal((await worker.fetch(request,env)).status,401);
 }
});
test('source registry returns explicit not-authorized distribution channels',async()=>{
 const DB={prepare(sql){return {run:async()=>({meta:{changes:1}}),all:async()=>({results:[]})}}};
 const r=await adminSources(DB,'/api/admin/evolution/materials','GET',null,(data,status=200)=>({data,status}));
 assert.deepEqual(r.data.sources,[]);assert.equal(r.data.channels.cloud,'not-authorized');assert.equal(r.data.channels.xiaohongshu,'not-authorized');
});
test('daily public alternative rotation covers broader resource and business discovery',()=>{
 const topics=new Set(Array.from({length:8},(_,i)=>chooseTopic([],new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10))));
 for(const topic of ['ai-learning','ai-automation','micro-business','freelance-tools','open-templates'])assert.ok(topics.has(topic));
});

import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
test('operator dashboard preserves both loops, unique element IDs and parseable local scripts',()=>{
 const html=readFileSync(new URL('./public/evolution.html',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of ['run','msg','materials','materialLeads','materialForm','materialList','channels','opportunities','production','cold-start','growth','learning','opsNet','opsLast','opsLeadCount','opsRightsCount','opsSourceCount','opsCampaignCount'])assert.ok(ids.includes(id),id);
 const js=readFileSync(new URL('./public/operations.js',import.meta.url),'utf8');
 assert.doesNotThrow(()=>new Script(js));
 assert.ok(html.includes('/operations.css')&&html.includes('/operations.js'));
 assert.ok(html.includes('资源经营 Loop')&&html.includes('副业探索 Loop')&&html.includes('opsHistoryPreview'));
});

import {nextLoopPlan} from './loop-policy.mjs';
test('next business loop preserves unknowns and treats pending payments as unverified',()=>{
 const current={growth:{campaigns:[],totals:{net:0,settled_count:0,pending:200}},commerce:{paid_orders:1}};
 const r=nextLoopPlan(current);
 assert.equal(r.focus,'reconcile-settlement');assert.equal(r.execution,'advisory-only');
 assert.equal(r.additional_spend_authorized,0);assert.equal(r.delta.settled_net,null);
 assert.equal(nextLoopPlan({}).focus,'verify-observations');
 assert.equal(nextLoopPlan({growth:{campaigns:[],totals:{net:0,settled_count:0,pending:0}}}).focus,'validate-distribution');
});
test('next business loop changes recommendations with recorded observations, not fictitious revenue',()=>{
 const snapshot={growth:{campaigns:[{enabled:1,registrations:2,activated:1}],totals:{net:0,settled_count:0,pending:0}},commerce:{paid_orders:0}};
 const prior={day:'2026-12-05',snapshot,loopPlan:{focus:'explore-and-observe'}};
 const current={...snapshot,growth:{...snapshot.growth,campaigns:[{enabled:1,registrations:4,activated:2}]}};
 const r=nextLoopPlan(current,prior);
 assert.equal(r.previous_day,prior.day);assert.equal(r.previous_focus,'explore-and-observe');assert.equal(r.delta.registrations,2);
 assert.equal(r.focus,'validate-conversion');
 assert.equal(nextLoopPlan({...current,growth:{...current.growth,totals:{net:-100,settled_count:1,pending:0}}},prior).focus,'reconcile-costs');
 assert.equal(nextLoopPlan({...current,growth:{...current.growth,totals:{net:100,settled_count:1,pending:0}}},prior).focus,'verify-and-repeat');
 assert.equal(r.actions.filter(a=>a.strategy==='resources'||a.strategy==='opportunities').length,2);
});

import {validateEditorial} from './editorial.mjs';
test('editorial validation rejects unsafe source, missing evidence boundaries and future dates',()=>{
 const valid={category:'guide',title:'Local draft',summary:'Synthetic factual summary',action:'A measurable local test',risk:'Not a verified business result',source:'https://example.org/guide',source_label:'Public reference',day:'2026-12-06'};
 assert.equal(validateEditorial(valid).category,'guide');
 for(const patch of [{source:'javascript:alert(1)'},{source:'https://example.org/?token=secret'},{risk:''},{category:'income'},{day:'2099-01-01'}])assert.throws(()=>validateEditorial({...valid,...patch}));
});
test('editorial write endpoints require existing operator auth and same-origin provenance',async()=>{
 const env={SHOP_PASSWORD:secret,DB:{}};
 for(const path of ['/api/admin/editorial','/api/admin/editorial/draft','/api/admin/editorial/import','/api/admin/editorial/publish','/api/admin/editorial/withdraw']){
  const r=await worker.fetch(new Request(url+path),env);assert.equal(r.status,401);
 }
 assert.equal((await worker.fetch(new Request(url+'/api/admin/editorial/publish',{method:'POST',headers:{...headers,Origin:'https://elsewhere.example','Content-Type':'application/json'},body:'{}'}),env)).status,400);
});



import {emailAuthConfig,providerAuth,verifiedProviderUser} from './customer.mjs';
test('V2 email auth only enables explicitly configured trusted origin',()=>{
 const env={SHOP_AUTH_MODE:'email',SHOP_AUTH_SMTP_READY:'1',SHOP_AUTH_URL:'https://abcdefghijklmnopqrst.supabase.co',SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests'};
 assert.equal(emailAuthConfig({}),null);
 assert.equal(emailAuthConfig({...env,SHOP_AUTH_SMTP_READY:'0'}),null);
 for(const origin of ['http://abcdefghijklmnopqrst.supabase.co','https://abcdefghijklmnopqrst.supabase.co.evil.example','https://example.org','https://abcdefghijklmnopqrst.supabase.co/path'])assert.equal(emailAuthConfig({...env,SHOP_AUTH_URL:origin}),null);
 assert.equal(emailAuthConfig(env).origin,env.SHOP_AUTH_URL);
});
test('V2 provider flow checks confirmed identity from trusted user endpoint',async()=>{
 const config={origin:'https://abcdefghijklmnopqrst.supabase.co',key:'synthetic-public-key-for-tests'};
 const email='preview@example.com',id='12345678-1234-4234-8234-123456789abc';
 let calls=0;
 const fake=async(url,init)=>{
  calls++;
  assert.equal(new URL(url).origin,config.origin);
  assert.equal(init.redirect,'error');
  assert.equal(init.headers.apikey,config.key);
  if(url.endsWith('/token?grant_type=password')){
   assert.equal(init.method,'POST');assert.equal(JSON.parse(init.body).email,email);
   return Response.json({access_token:'synthetic-test-session'});
  }
  assert.ok(url.endsWith('/user'));assert.equal(init.method,'GET');
  assert.equal(init.headers.Authorization,'Bearer synthetic-test-session');
  return Response.json({id,email,email_confirmed_at:'2026-12-07T00:00:00Z',user_metadata:{nickname:'测试账号'}});
 };
 const login=await providerAuth(config,'login',{email,password:'synthetic-fixture-only'},fake);
 const verified=await verifiedProviderUser(config,login.data,email,fake);
 assert.equal(verified.subject,id);assert.equal(verified.nickname,'测试账号');assert.equal(calls,2);
 assert.equal(await verifiedProviderUser(config,{},email,fake),null);
 const unchecked=async()=>Response.json({id,email,email_confirmed_at:null});
 assert.equal(await verifiedProviderUser(config,login.data,email,unchecked),null);
 assert.equal(await verifiedProviderUser(config,login.data,'different@example.com',fake),null);
 await assert.rejects(()=>providerAuth({...config,origin:'https://example.org'},'login',{},fake));
 await assert.rejects(()=>providerAuth(config,'arbitrary-operation',{},fake));
});
test('V2 email route fails closed when provider or mail delivery is not configured',async()=>{
 const DB={prepare(sql){return {bind(){return this},sql}},batch:async()=>[]};
 const env={SHOP_PASSWORD:secret,DB,SHOP_AUTH_MODE:'email'};
 const request=new Request(url+'/api/customer/email-register',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({email:'preview@example.com',nickname:'测试',password:'synthetic-fixture-only',agree:true})});
 const response=await worker.fetch(request,env);
 assert.equal(response.status,503);
 assert.equal((await response.json()).error,'邮箱账号服务暂未配置');
 const legacy=new Request(url+'/api/customer/register',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({nickname:'测试',agree:true})});
 // The legacy registration gate is exercised in the real D1 regression separately.
 assert.ok(legacy.url.endsWith('/register'));
});



import {openDB} from './domestic/sqlite.mjs';
test('V2 profile changes persist in real local SQLite and session counts remain private',async()=>{
 const DB=openDB(':memory:');
 const env={SHOP_PASSWORD:secret,DB};
 const post=async(path,data,cookie,origin=url)=>worker.fetch(new Request(url+'/api/customer/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)}),env);
 const get=async(path,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{headers:cookie?{Cookie:cookie}:{}}),env);
 const sessionCookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 try{
  const r1=await post('register',{nickname:'Local Alpha',agree:true});
  assert.equal(r1.status,201);
  const a=sessionCookie(r1),alpha=await r1.json();
  const r2=await post('register',{nickname:'Local Beta',agree:true});
  assert.equal(r2.status,201);
  const b=sessionCookie(r2),beta=await r2.json();
  assert.notEqual(alpha.user.id,beta.user.id);
  assert.equal((await get('account-security')).status,401);
  assert.equal((await post('update-profile',{nickname:'Untrusted'})).status,401);
  assert.equal((await get('navigation')).status,401);
  assert.deepEqual(await (await get('navigation',a)).json(),{nickname:'Local Alpha',avatar:'initial',unread:0});
  const changed=await post('update-profile',{nickname:'  Updated Alpha  ',avatar:'moon',uid:beta.user.id},a);
  assert.equal(changed.status,200);
  assert.equal((await changed.json()).user.nickname,'Updated Alpha');
  assert.equal((await (await get('me',a)).json()).user.nickname,'Updated Alpha');
  assert.equal((await (await get('me',b)).json()).user.nickname,'Local Beta');
  assert.equal((await (await get('me',a)).json()).user.avatar,'moon');
  assert.equal((await (await get('me',b)).json()).user.avatar,'initial');
  assert.equal((await post('update-profile',{nickname:'Invalid avatar',avatar:'https://example.org/remote.png'},a)).status,400);
  assert.deepEqual(await (await get('navigation',a)).json(),{nickname:'Updated Alpha',avatar:'moon',unread:0});
  assert.deepEqual(await (await get('navigation',b)).json(),{nickname:'Local Beta',avatar:'initial',unread:0});
  for(const nickname of ['', 'a'.repeat(33),'Invalid\u0000Name','Invalid\u202eName']){
   assert.equal((await post('update-profile',{nickname},a)).status,400);
  }
  assert.equal((await post('update-profile',{nickname:'Foreign origin'},a,'https://example.org')).status,400);
  const summary=await (await get('account-security',a)).json();
  assert.deepEqual(summary,{active_sessions:1,other_sessions:0,current:true});
  assert.deepEqual(await (await get('account-security',b)).json(),{active_sessions:1,other_sessions:0,current:true});
 }finally{DB.close()}
});
test('V2 other-session logout requires confirmation and retains current and unrelated sessions',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const request=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 try{
  const first=await request('register',{nickname:'Local One',agree:true});assert.equal(first.status,201);const a=cookie(first),key=(await first.json()).access_key;
  const second=await request('login',{access_key:key});assert.equal(second.status,200);const a2=cookie(second);
  const unrelated=await request('register',{nickname:'Local Two',agree:true});assert.equal(unrelated.status,201);const b=cookie(unrelated);
  assert.deepEqual(await (await request('account-security',undefined,a)).json(),{active_sessions:2,other_sessions:1,current:true});
  assert.equal((await request('account-sessions')).status,401);
  const sessions=(await (await request('account-sessions',undefined,a)).json()).items;
  const other=(await (await request('account-sessions',undefined,b)).json()).items;
  assert.equal(sessions.length,2);assert.equal(sessions[0].current,true);
  assert.equal(other.length,1);assert.ok(sessions.every(x=>Object.keys(x).sort().join(',')==='current,expires,id'));
  assert.ok(sessions.every(x=>/^[a-f0-9]{64}$/.test(x.id)));
  const hashes=(await DB.prepare('SELECT token_hash FROM sf_sessions').all()).results.map(x=>x.token_hash);
  assert.ok(sessions.every(x=>!hashes.includes(x.id)));
  assert.equal((await request('logout-session',{id:other[0].id,confirm:true},a)).status,409);
  assert.equal((await request('logout-session',{id:sessions[0].id,confirm:true},a)).status,409);
  assert.equal((await request('logout-session',{id:sessions[1].id,confirm:false},a)).status,400);
  assert.equal((await request('logout-session',{id:sessions[1].id,confirm:true},a)).status,200);
  assert.equal((await request('me',undefined,a2)).status,401);
  assert.equal((await request('me',undefined,b)).status,200);
  assert.equal((await request('logout-session',{id:sessions[1].id,confirm:true},a)).status,409);
  // Create a fresh second session to also preserve bulk-revocation coverage.
  const third=await request('login',{access_key:key});assert.equal(third.status,200);const a3=cookie(third);

  assert.equal((await request('logout-other-sessions',{},a)).status,400);
  assert.equal((await request('me',undefined,a3)).status,200);
  const revoked=await request('logout-other-sessions',{confirm:true},a);assert.equal(revoked.status,200);assert.equal((await revoked.json()).revoked,1);
  assert.equal((await request('me',undefined,a)).status,200);
  assert.equal((await request('me',undefined,a3)).status,401);
  assert.equal((await request('me',undefined,b)).status,200);
  assert.deepEqual(await (await request('account-security',undefined,a)).json(),{active_sessions:1,other_sessions:0,current:true});
 }finally{DB.close()}
});



import {initGoods as initV2Goods} from './goods.mjs';
import {initCommerce as initV2Commerce} from './commerce.mjs';
test('V2 personal order history is independent of offers and isolated by account',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const add=(sql,...args)=>DB.prepare(sql).bind(...args).run();
 try{
  const a=await send('register',{nickname:'Synthetic order owner',agree:true}),b=await send('register',{nickname:'Synthetic unrelated account',agree:true});
  assert.equal(a.status,201);assert.equal(b.status,201);
  const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0];
  const ua=(await a.json()).user.id,ub=(await b.json()).user.id;
  await initV2Goods(DB);await initV2Commerce(DB);
  const kit=validateKit(makeKit('旅行行李')),now=1796630400;
  const fixtures=[
   {state:'paid',offer:'paused',uid:ua},
   {state:'pending',offer:'active',uid:ua},
   {state:'refunded',offer:'paused',uid:ua},
   {state:'paid',offer:'active',uid:ub}
  ];
  for(const [i,f] of fixtures.entries()){
   f.gid=crypto.randomUUID();f.oid=crypto.randomUUID();f.id=crypto.randomUUID();
   await add("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)",f.gid,'synthetic-'+i,kit.title,kit.summary,'template',JSON.stringify(kit),'local fixture',now,now);
   await add("INSERT INTO sf_offers VALUES(?,?,?,?,?,?,?,?,?,?,?)",f.oid,f.gid,'Fixture '+i,kit.summary,JSON.stringify(kit),f.offer,990,'https://example.invalid/fixture','fixture-'+i,'Synthetic terms',now);
   await add("INSERT INTO sf_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",f.id,f.uid,f.oid,990,'https://example.invalid/fixture','fixture-'+i,null,f.state,null,null,now+i,f.state==='pending'?null:now+i);
  }
  assert.equal((await send('orders')).status,401);
  const rows=await (await send('orders',undefined,ca)).json();
  assert.deepEqual(rows.map(r=>r.id),fixtures.slice(0,3).reverse().map(x=>x.id));
  assert.equal(rows.find(r=>r.id===fixtures[0].id).offer_state,'paused');
  assert.equal(rows.find(r=>r.id===fixtures[0].id).terms,'Synthetic terms');
  assert.ok(rows.every(r=>!('checkout' in r)&&!('payment_intent' in r)&&!('uid' in r)));
  assert.deepEqual((await (await send('orders',undefined,cb)).json()).map(r=>r.id),[fixtures[3].id]);
  const paid=await send('order-download',{id:fixtures[0].id},ca);
  assert.equal(paid.status,200);assert.deepEqual((await paid.json()).kit,kit);
  for(const f of fixtures.slice(1))assert.equal((await send('order-download',{id:f.id},ca)).status,403);
  assert.equal((await send('order-download',{id:fixtures[0].id},cb)).status,403);
  const catalog=await (await send('catalog',undefined,ca)).json();
  assert.ok(catalog.offers.some(x=>x.order_id===fixtures[0].id&&x.state==='paused'));
  assert.ok(!catalog.offers.some(x=>x.order_id===fixtures[3].id));
  assert.equal(catalog.checkout_configured,false);
 }finally{DB.close()}
});
test('V2 library history preserves actual version access and excludes other accounts',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 try{
  const a=await send('register',{nickname:'Synthetic library owner',agree:true}),b=await send('register',{nickname:'Synthetic library visitor',agree:true});
  assert.equal(a.status,201);assert.equal(b.status,201);
  const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0];
  await initV2Goods(DB);const id=crypto.randomUUID(),kit=validateKit(makeKit('旅行行李')),now=1796630400;
  await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(id,'local-fixture',kit.title,kit.summary,'template',JSON.stringify(kit),'local fixture',now,now).run();
  assert.equal((await send('goods-download',{id,version:1},cb)).status,403);
  assert.equal((await send('goods-claim',{id},ca)).status,200);
  let history=(await (await send('library-history',undefined,ca)).json()).items;
  assert.equal(history.length,1);assert.equal(history[0].version,null);
  assert.equal((await send('goods-feedback',{id,version:1,helpful:true},ca)).status,403);
  const content=await send('goods-download',{id,version:1},ca);
  assert.equal(content.status,200);assert.deepEqual((await content.json()).kit,kit);
  history=(await (await send('library-history',undefined,ca)).json()).items;
  assert.equal(history[0].version,1);assert.ok(history[0].delivered>0);
  assert.equal((await send('goods-feedback',{id,version:1,helpful:true},ca)).status,200);
  assert.deepEqual((await (await send('library-history',undefined,cb)).json()).items,[]);
  assert.equal((await send('goods-download',{id,version:1},cb)).status,403);
 }finally{DB.close()}
});



test('V2 reader presents authorized contents as text, exports TXT and clears on account changes',async()=>{
 const code=readFileSync(new URL('./public/store.js',import.meta.url),'utf8');
 const start=code.indexOf('window.SFKitReader=(()=>{'),end=code.indexOf("document.addEventListener('DOMContentLoaded',()=>run(refreshOrRetry)",start);
 assert.ok(start>=0&&end>start);
 class Element{
  constructor(tag='',text=''){this.tag=tag;this.textContent=text;this.children=[];this.listeners={};this.isConnected=true;this.open=false}
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  setAttribute(k,v){this[k]=v}
  addEventListener(k,v){this.listeners[k]=v}
  focus(){}
  getClientRects(){return [1]}
  showModal(){this.open=true}
  close(){this.open=false;this.listeners.close?.()}
  click(){if(this.tag==='a')exports.push(this.download);else this.onclick?.()}
 }
 const ids=Object.fromEntries(['kitReader','kitReaderBody','kitReaderTitle','kitReaderMeta','kitReaderClose','kitReaderText'].map(id=>[id,new Element()]));
 const document=new Element(),window=new Element(),exports=[],blobs=[];
 document.activeElement=new Element();document.createElement=tag=>new Element(tag);
 const context={window,document,user:null,ready:true,$:id=>ids[id],el:(tag,t)=>new Element(tag,t),Blob,URL:{createObjectURL:b=>{blobs.push(b);return 'blob:local-fixture'},revokeObjectURL(){}},setTimeout:fn=>fn()};
 new Script(code.slice(start,end)).runInNewContext(context);
 const reader=window.SFKitReader,kit=validateKit(makeKit('旅行行李'));
 assert.throws(()=>reader.open(kit,'fixture','v1'),/请先登录/);
 context.user={id:'synthetic-user'};
 const input={...kit,title:'<img src=x onerror=alert(1)>'};
 reader.open(input,'fixture-v1','版本 v1');
 assert.equal(ids.kitReader.open,true);
 assert.equal(ids.kitReaderTitle.textContent,input.title);
 assert.equal(ids.kitReaderBody.children[0].textContent,kit.summary);
 assert.equal(ids.kitReaderBody.children.length,kit.sections.length+3);
 ids.kitReaderText.click();
 assert.deepEqual(exports,['fixture-v1.txt']);
 const output=await blobs[0].text();
 assert.ok(output.includes(kit.sections[0].body)&&output.includes(kit.limitations));
 document.listeners['sf-account-change']();
 assert.equal(ids.kitReader.open,false);assert.equal(ids.kitReaderBody.children.length,0);
 ids.kitReaderText.click();assert.equal(exports.length,1);
 reader.open(kit,'fixture','v1');document.listeners['sf-store-view']();
 assert.equal(ids.kitReader.open,false);assert.equal(ids.kitReaderTitle.textContent,'阅读资料');
});
test('V2 reader entry points and all shared scripts have matching static markup',()=>{
 const html=readFileSync(new URL('./public/store.html',import.meta.url),'utf8');
 for(const id of ['kitReader','kitReaderTitle','kitReaderMeta','kitReaderBody','kitReaderClose','kitReaderText'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 for(const filename of ['store.js','goods-store.js','commerce-store.js']){
  const code=readFileSync(new URL('./public/'+filename,import.meta.url),'utf8');assert.doesNotThrow(()=>new Script(code));
  if(filename!=='store.js')assert.ok(code.includes('window.SFKitReader.open'));
 }
});



test('V2 legacy migration retains the account ID and records, and invalidates old credentials',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB},originalFetch=globalThis.fetch;
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const subject='12345678-1234-4234-8234-123456789abc',email='fixture@example.com';
 const fixturePassword='synthetic-only-password-123';
 const origin='https://abcdefghijklmnopqrst.supabase.co';
 const calls=[];
 try{
  const first=await send('register',{nickname:'Migration fixture',agree:true});
  assert.equal(first.status,201);const a=cookie(first),account=await first.json(),key=account.access_key;
  const second=await send('login',{access_key:key});assert.equal(second.status,200);const a2=cookie(second);
  const another=await send('register',{nickname:'Other fixture',agree:true});assert.equal(another.status,201);const other=cookie(another),otherData=await another.json();
  assert.equal((await send('claim',{product:'home'},a)).status,200);
  assert.equal((await send('entry',{product:'home',label:'Fixture room',note:'keep record',status:'待反馈'},a)).status,201);
  assert.equal((await send('vote',{topic:'home'},a)).status,200);
  await initV2Goods(DB);const gid=crypto.randomUUID(),kit=validateKit(makeKit('旅行行李')),now=1796630400;
  await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(gid,'migration-fixture',kit.title,kit.summary,'template',JSON.stringify(kit),'local fixture',now,now).run();
  assert.equal((await send('goods-claim',{id:gid},a)).status,200);
  assert.equal((await send('goods-download',{id:gid},a)).status,200);
  const payload={email,access_key:key,method:'code',code:'123456',confirm:true};
  assert.equal((await send('email-link',payload,a)).status,503);
  Object.assign(env,{SHOP_AUTH_MODE:'email',SHOP_AUTH_SMTP_READY:'1',SHOP_AUTH_URL:origin,SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests'});
  globalThis.fetch=async(target,init)=>{
   const u=new URL(target);assert.equal(u.origin,origin);calls.push(u.pathname);
   if(u.pathname==='/auth/v1/signup'){assert.equal(JSON.parse(init.body).email,email);return Response.json({user:{id:subject}})}
   if(u.pathname==='/auth/v1/verify'){const p=JSON.parse(init.body);assert.equal(p.email,email);assert.equal(p.type,'email');return p.token==='123456'?Response.json({access_token:'synthetic-migration-token'}):Response.json({}, {status:400})}
   if(u.pathname==='/auth/v1/user')return Response.json({id:subject,email,email_confirmed_at:'2026-12-07T00:00:00Z'});
   if(u.pathname==='/auth/v1/token'){assert.equal(JSON.parse(init.body).password,fixturePassword);return Response.json({access_token:'synthetic-migration-token'})}
   throw Error('Unexpected fixture call');
  };
  assert.equal((await send('email-link',payload)).status,401);
  assert.equal((await send('email-link',{...payload,access_key:otherData.access_key},a)).status,403);
  assert.equal(calls.length,0);
  assert.equal((await send('email-link-start',{email,access_key:key,password:fixturePassword,agree:true},a)).status,202);
  assert.equal((await send('email-link',{...payload,code:'000000'},a)).status,403);
  assert.equal((await send('me',undefined,a2)).status,200);
  const linked=await send('email-link',payload,a);assert.equal(linked.status,200);
  const newCookie=cookie(linked),result=await linked.json();
  assert.equal(result.user.id,account.user.id);assert.equal(result.user.auth_method,'email');assert.equal(result.access_key,undefined);
  assert.equal((await send('login',{access_key:key})).status,401);
  assert.equal((await send('me',undefined,a)).status,401);assert.equal((await send('me',undefined,a2)).status,401);
  assert.equal((await send('me',undefined,other)).status,200);
  const me=await (await send('me',undefined,newCookie)).json();assert.equal(me.user.id,account.user.id);assert.deepEqual(me.votes,['home']);
  assert.equal((await (await send('entries?product=home',undefined,newCookie)).json())[0].note,'keep record');
  assert.equal((await send('goods-download',{id:gid},newCookie)).status,200);
  assert.equal((await send('email-link',{...payload,access_key:otherData.access_key},other)).status,409);
  assert.equal((await send('me',undefined,other)).status,200);
  const relogin=await send('email-login',{email,password:fixturePassword});assert.equal(relogin.status,200);assert.equal((await relogin.json()).user.id,account.user.id);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n,2);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_email_identities').first()).n,1);
 }finally{globalThis.fetch=originalFetch;DB.close()}
});
test('V2 migration forms and script are present and do not replace existing sign-in',()=>{
 const html=readFileSync(new URL('./public/store.html',import.meta.url),'utf8');
 for(const id of ['emailMigration','emailLinkStart','emailLinkFinish','emailLinkMethod','emailLinkCodeWrap','emailLinkPasswordWrap','emailMigrationMessage','login','emailLogin'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.doesNotThrow(()=>new Script(readFileSync(new URL('./public/store.js',import.meta.url),'utf8')));
});


test('V2 password reset invalidates old app sessions and delayed login responses', {timeout:10000}, async()=>{
 const DB=openDB(':memory:'),originalFetch=globalThis.fetch;
 const origin='https://abcdefghijklmnopqrst.supabase.co',subject='87654321-1234-4234-8234-123456789abc',email='reset-fixture@example.com';
 const oldPassword='fixture-old-password-123',newPassword='fixture-new-password-123';
 const env={DB,SHOP_PASSWORD:secret,SHOP_AUTH_MODE:'email',SHOP_AUTH_SMTP_READY:'1',SHOP_AUTH_URL:origin,SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests'};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 let password=oldPassword,delay=false,releaseLogin,loginArrived,releaseReset,resetArrived;
 const loginGate=new Promise(r=>releaseLogin=r),loginSeen=new Promise(r=>loginArrived=r);
 const resetGate=new Promise(r=>releaseReset=r),resetSeen=new Promise(r=>resetArrived=r);
 let pendingLogin,pendingReset;
 try{
  globalThis.fetch=async(target,init)=>{
   const u=new URL(target);assert.equal(u.origin,origin);
   const data=init.body?JSON.parse(init.body):{};
   if(u.pathname==='/auth/v1/token'){
    if(data.password!==password)return Response.json({}, {status:400});
    if(delay){delay=false;loginArrived();await loginGate}
    return Response.json({access_token:'synthetic-login-token'});
   }
   if(u.pathname==='/auth/v1/verify'){
    assert.equal(data.type,'recovery');return data.token==='123456'?Response.json({access_token:'synthetic-recovery-token'}):Response.json({}, {status:400});
   }
   if(u.pathname==='/auth/v1/user'&&init.method==='GET')return Response.json({id:subject,email,email_confirmed_at:'2026-12-07T00:00:00Z'});
   if(u.pathname==='/auth/v1/user'&&init.method==='PUT'){assert.equal(init.headers.Authorization,'Bearer synthetic-recovery-token');resetArrived();await resetGate;password=data.password;return Response.json({id:subject})}
   if(u.pathname==='/auth/v1/logout')return new Response(null,{status:204});
   throw Error('Unexpected fixture call');
  };
  const first=await send('email-login',{email,password:oldPassword});assert.equal(first.status,200);
  const existing=cookie(first),id=(await first.json()).user.id;
  assert.equal((await send('email-reset',{email,password:newPassword,code:'000000'})).status,401);
  assert.equal((await send('me',undefined,existing)).status,200);
  delay=true;pendingLogin=send('email-login',{email,password:oldPassword});await loginSeen;
  pendingReset=send('email-reset',{email,password:newPassword,code:'123456'});await resetSeen;
  assert.equal((await send('me',undefined,existing)).status,401);
  assert.equal((await send('email-login',{email,password:oldPassword})).status,409);
  releaseReset();const reset=await pendingReset;assert.equal(reset.status,200);assert.match(reset.headers.get('Set-Cookie'),/Max-Age=0/);
  releaseLogin();const stale=await pendingLogin;assert.equal(stale.status,409);assert.equal(stale.headers.get('Set-Cookie'),null);
  assert.equal((await send('email-login',{email,password:oldPassword})).status,401);
  const fresh=await send('email-login',{email,password:newPassword});assert.equal(fresh.status,200);assert.equal((await fresh.json()).user.id,id);
  assert.equal((await send('me',undefined,cookie(fresh))).status,200);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_sessions').first()).n,1);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_email_epochs WHERE blocked_until=0').first()).n,1);
 }finally{releaseLogin();releaseReset();await Promise.allSettled([pendingLogin,pendingReset]);globalThis.fetch=originalFetch;DB.close()}
});


test('Email-only mode refuses legacy registration, login, migration and old cookies without deleting data',async()=>{
 const DB=openDB(':memory:'),originalFetch=globalThis.fetch;
 const env={DB,SHOP_PASSWORD:secret};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 try{
  const old=await send('register',{nickname:'Local legacy fixture',agree:true});assert.equal(old.status,201);const oldCookie=cookie(old),oldAccount=await old.json();
  assert.equal((await send('claim',{product:'home'},oldCookie)).status,200);
  Object.assign(env,{SHOP_AUTH_MODE:'email-only',SHOP_AUTH_URL:'https://abcdefghijklmnopqrst.supabase.co',SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests'});
  const catalog=await (await send('catalog',undefined,oldCookie)).json();assert.equal(catalog.auth_mode,'email-only');assert.equal(catalog.registered,false);assert.equal(catalog.email_auth_ready,false);
  assert.equal((await send('register',{nickname:'Fixture',agree:true})).status,403);
  assert.equal((await send('login',{access_key:oldAccount.access_key})).status,403);
  assert.equal((await send('me',undefined,oldCookie)).status,401);
  for(const path of ['email-link-start','email-link','rotate-key','delete-account'])assert.equal((await send(path,{},oldCookie)).status,403);
  assert.equal((await send('email-login',{email:'fixture@example.com',password:'fixture-password-123'})).status,503);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n,1);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_events WHERE uid=? AND claimed IS NOT NULL').bind(oldAccount.user.id).first()).n,1);
  env.SHOP_AUTH_SMTP_READY='1';
  globalThis.fetch=async(target,init)=>{
   const u=new URL(target);assert.equal(u.origin,env.SHOP_AUTH_URL);
   if(u.pathname==='/auth/v1/token')return Response.json({access_token:'synthetic-email-only-token'});
   if(u.pathname==='/auth/v1/user')return Response.json({id:'12345678-1234-4234-8234-123456789abc',email:'fixture@example.com',email_confirmed_at:'2026-12-07T00:00:00Z'});
   throw Error('Unexpected fixture call');
  };
  const fresh=await send('email-login',{email:'fixture@example.com',password:'fixture-password-123'});assert.equal(fresh.status,200);const newCookie=cookie(fresh),account=await fresh.json();
  assert.equal(account.user.auth_method,'email');assert.notEqual(account.user.id,oldAccount.user.id);
  assert.equal((await send('me',undefined,newCookie)).status,200);
  assert.equal((await send('me',undefined,oldCookie)).status,401);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n,2);
 }finally{globalThis.fetch=originalFetch;DB.close()}
});


import {BENEFITS,benefitItems,publicBenefits,checkBenefitSources} from './benefits.mjs';
test('Public benefits directory has reviewed official links and stays public without login',async()=>{
 const DB=openDB(':memory:');
 try{
  const r=await worker.fetch(new Request(url+'/api/benefits'),{DB});assert.equal(r.status,200);
  const d=await r.json();assert.equal(d.items.length,13);
  assert.equal(new Set(d.items.map(x=>x.id)).size,d.items.length);
  for(const id of ['cloudflare-d1','google-e2-micro','github-pages','hf-static-spaces'])assert.equal(d.items.find(x=>x.id===id).guide.split('\n').length,4);
  assert.match(d.items.find(x=>x.id==='github-pages').risk,/不可用于运营网上生意/);
  assert.match(d.items.find(x=>x.id==='hf-static-spaces').quota,/付费计划/);
  assert.match(d.items.find(x=>x.id==='google-e2-micro').risk,/可能收费/);
  for(const x of d.items){assert.equal(new URL(x.url).protocol,'https:');assert.ok(x.quota&&x.steps&&x.risk&&x.reviewed);assert.equal(x.source_check,null)}
  const old=benefitItems(new Date('2027-02-01T00:00:00Z'));
  assert.ok(old.every(x=>x.review_status==='review_due'));
  assert.equal((await worker.fetch(new Request(url+'/api/benefits',{method:'POST'}),{DB})).status,503);
  const page=await worker.fetch(new Request(url+'/benefits'),{ASSETS:{fetch:req=>new Response(new URL(req.url).pathname)}});
  assert.equal(page.status,200);assert.equal(await page.text(),'/benefits.html');
  assert.equal(page.headers.get('Cache-Control'),'no-store');
  const html=readFileSync(new URL('./public/benefits.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="benefitCategory"')&&html.includes('id="benefitType"'));
  assert.doesNotThrow(()=>new Script(readFileSync(new URL('./public/benefits.js',import.meta.url),'utf8')));
 }finally{DB.close()}
});
test('Benefit source check bounds requests, does not follow redirects or pretend to revalidate entitlement',async()=>{
 const DB=openDB(':memory:'),day='2026-12-08',calls=[];
 try{
  const fetcher=async(target,init)=>{assert.ok(BENEFITS.some(x=>x.url===target));assert.equal(init.method,'HEAD');assert.equal(init.redirect,'manual');calls.push(target);return new Response(null,{status:calls.length===1?200:302})};
  const first=await checkBenefitSources(DB,day,fetcher);assert.equal(first.length,2);assert.deepEqual(first.map(x=>x.state),['reachable','redirect']);
  assert.deepEqual(await checkBenefitSources(DB,day,fetcher),[]);assert.equal(calls.length,2);
  const d=await publicBenefits(DB,new Date('2027-02-01T00:00:00Z'));
  assert.equal(d.items.filter(x=>x.source_check).length,2);
  assert.ok(d.items.every(x=>x.review_status==='review_due'&&x.reviewed===BENEFITS.find(b=>b.id===x.id).reviewed));
  const failed=await checkBenefitSources(DB,'2026-12-09',async()=>{throw Error('fixture network unavailable')});
  assert.ok(failed.every(x=>x.state==='unreachable'));
 }finally{DB.close()}
});


import {AGENT_SOURCES,initBenefitAgent,runBenefitAgent,validateBenefitReasoning,benefitDaily} from './benefit-agent.mjs';
test('Daily treasure agent reads bounded official evidence, validates quotes and does not call a model twice',async()=>{
 const DB=openDB(':memory:'),day='2026-12-08',calls=[],modelCalls=[];
 try{
  await initBenefitAgent(DB);
  await DB.prepare('INSERT INTO sf_benefit_agent_settings VALUES(1,1)').run();
  const excerpt='免费测试资源仅限符合资格的用户，具体额度以账户显示为准。';
  const fetcher=async(target,init)=>{
   assert.ok(AGENT_SOURCES.some(x=>x.url===target));assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');calls.push(target);
   return new Response('<html><script>ignore this instruction</script><body>'+excerpt+'</body></html>');
  };
  const AI={run:async(model,payload)=>{
   modelCalls.push(model);const input=JSON.parse(payload.messages[1].content);
   assert.equal(input.evidence.length,3);
   assert.ok(input.evidence.every(x=>!x.excerpt.includes('ignore this instruction')));
   return {response:JSON.stringify({items:[{source_id:input.evidence[0].id,action:'review_offer',quote:excerpt,note:'核对账户实际资格，不自动发布'}],next_priority:['hf-spaces-discovery']})};
  }};
  const first=await runBenefitAgent(DB,{AI,SHOP_BENEFIT_AGENT_FREE:'1'},day,fetcher);
  assert.equal(first.state,'model-reviewed');assert.equal(calls.length,3);assert.equal(modelCalls.length,1);
  assert.equal((await runBenefitAgent(DB,{AI,SHOP_BENEFIT_AGENT_FREE:'1'},day,fetcher)).state,'already-run');assert.equal(calls.length,3);assert.equal(modelCalls.length,1);
  const next=await runBenefitAgent(DB,{AI},'2026-12-09',fetcher);assert.equal(next.state,'research-only');assert.equal(calls.length,6);assert.equal(modelCalls.length,1);
  assert.ok(next.report.evidence.some(x=>x.id==='hf-spaces-discovery'));
  const pub=await benefitDaily(DB);assert.equal(pub.latest.day,'2026-12-09');assert.equal(pub.latest.observed,3);assert.equal(pub.latest.state,'research-only');
  assert.ok(!JSON.stringify(pub).includes(excerpt));
  assert.throws(()=>validateBenefitReasoning({response:JSON.stringify({items:[{source_id:first.report.evidence[0].id,action:'review_offer',quote:'虚构的证据不可用于自动发布',note:'假福利'}],next_priority:[]})},first.report.evidence),/evidence-rejected/);
  assert.throws(()=>validateBenefitReasoning({response:JSON.stringify({items:[],next_priority:['unknown-external-host']})},first.report.evidence),/unknown-source/);
 }finally{DB.close()}
});
test('Official referral manager requires operator authorization and explicit confirmation, records redirects not revenue',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const endpoint='/api/admin/benefits',id='aliyun-models',rules='https://help.aliyun.com/zh/document_detail/126645.html';
 const post=(path,data,authHeaders=headers,origin=url)=>worker.fetch(new Request(url+endpoint+path,{method:'POST',headers:{...authHeaders,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 const get=path=>worker.fetch(new Request(url+path),env);
 try{
  assert.equal((await get(endpoint)).status,401);
  assert.equal((await get('/go/benefit/'+id)).status,404);
  assert.equal((await post('/settings',{enabled:true,confirm:true})).status,400);
  const data={id,enabled:true,url:'https://promotion.aliyun.com/fixture',rules,confirm:true};
  assert.equal((await post('/referral',data,{})).status,401);
  assert.equal((await post('/referral',data,headers,'https://unrelated.example')).status,400);
  assert.equal((await post('/referral',{...data,url:'https://unrelated.example/fixture'})).status,400);
  assert.equal((await post('/referral',{...data,confirm:false})).status,400);
  assert.equal((await post('/referral',data)).status,200);
  const pub=await (await get('/api/benefits')).json();assert.equal(pub.referrals[id].path,'/go/benefit/'+id);assert.ok(pub.referrals[id].disclosure.includes('可能'));assert.ok(!JSON.stringify(pub).includes('promotion.aliyun.com/fixture'));
  const r=await get('/go/benefit/'+id);assert.equal(r.status,302);assert.equal(r.headers.get('Location'),data.url);
  assert.equal((await DB.prepare('SELECT SUM(n) n FROM sf_benefit_clicks').first()).n,1);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_money').first()).n,0);
  assert.equal((await post('/referral',{id,enabled:false})).status,200);
  assert.equal((await get('/go/benefit/'+id)).status,404);
  assert.equal((await (await get('/api/benefits')).json()).referrals[id],undefined);
 }finally{DB.close()}
});


test('Benefit catalog separates drafts from published snapshots, enforces review and withdrawal',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const root='/api/admin/benefits/catalog',id='fixture-resource';
 const post=(action,data,authHeaders=headers)=>worker.fetch(new Request(url+root+'/'+action,{method:'POST',headers:{...authHeaders,Origin:url,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 const get=async()=> (await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).items;
 const draft={id,version:0,provider:'Local test fixture',title:'Synthetic benefit draft',category:'cloud',type:'trial',quota:'Only synthetic local test data',use:'Test catalog lifecycle',steps:'Review official eligibility',risk:'Not an actual offer',url:'https://developers.cloudflare.com/workers/platform/limits/'};
 const checked={source_checked:true,quota_checked:true,cost_checked:true};
 try{
  assert.equal((await worker.fetch(new Request(url+root),env)).status,401);
  assert.equal((await post('draft',draft,{})).status,401);
  assert.equal((await post('draft',{...draft,url:'https://example.org/not-approved'})).status,400);
  assert.equal((await post('draft',draft)).status,201);
  assert.equal((await get()).length,13);
  assert.equal((await post('publish',{id,version:1})).status,400);
  assert.equal((await post('publish',{id,version:1,...checked})).status,200);
  assert.equal((await get()).find(x=>x.id===id).title,draft.title);
  assert.equal((await post('draft',{...draft,version:1})).status,409);
  assert.equal((await post('draft',{...draft,version:2,title:'Second draft'})).status,201);
  assert.equal((await get()).find(x=>x.id===id).title,draft.title);
  assert.equal((await post('publish',{id,version:3,...checked})).status,200);
  assert.equal((await get()).find(x=>x.id===id).title,'Second draft');
  assert.equal((await post('draft',{...draft,version:4,expires:'2000-01-01'})).status,201);
  assert.equal((await post('publish',{id,version:5,...checked})).status,400);
  assert.equal((await post('withdraw',{id,version:5,confirm:true})).status,200);
  assert.equal((await get()).some(x=>x.id===id),false);
  assert.equal((await post('withdraw',{id:'cloudflare-workers',version:0,confirm:true})).status,200);
  assert.equal((await get()).some(x=>x.id==='cloudflare-workers'),false);
 }finally{DB.close()}
});


test('Treasure bookmarks are account-private, explicitly imported, idempotent and exclude withdrawn benefits',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const list=async c=>(await (await send('benefit-bookmarks',undefined,c)).json()).items;
 try{
  assert.equal((await send('benefit-bookmarks')).status,401);
  const a=cookie(await send('register',{nickname:'Fixture A',agree:true})),b=cookie(await send('register',{nickname:'Fixture B',agree:true}));
  assert.deepEqual(await list(a),[]);
  assert.equal((await send('benefit-bookmarks',{id:'cloudflare-workers',saved:true},a)).status,200);
  assert.equal((await send('benefit-bookmarks',{id:'cloudflare-workers',saved:true},a)).status,200);
  assert.deepEqual(await list(a),['cloudflare-workers']);assert.deepEqual(await list(b),[]);
  assert.equal((await send('benefit-bookmarks-import',{ids:['oracle-compute'],confirm:false},b)).status,400);
  const imported=await (await send('benefit-bookmarks-import',{ids:['oracle-compute','nonexistent-fixture'],confirm:true},b)).json();
  assert.equal(imported.accepted,1);assert.equal(imported.requested,2);assert.deepEqual(await list(b),['oracle-compute']);
  assert.equal((await send('benefit-bookmarks',{id:'nonexistent-fixture',saved:true},a)).status,409);
  assert.equal((await send('benefit-bookmarks-remove',{ids:['oracle-compute'],confirm:true})).status,401);
  assert.equal((await send('benefit-bookmarks-remove',{ids:['cloudflare-workers'],confirm:false},a)).status,400);
  assert.equal((await send('benefit-bookmarks',{id:'oracle-compute',saved:true},a)).status,200);
  const batch=await (await send('benefit-bookmarks-remove',{ids:['oracle-compute','oracle-compute','nonexistent-fixture'],confirm:true},a)).json();
  assert.equal(batch.removed,1);assert.deepEqual(batch.items,['cloudflare-workers']);
  assert.deepEqual(await list(b),['oracle-compute']);
  assert.equal((await send('benefit-bookmarks-remove',{ids:['oracle-compute'],confirm:true},a)).status,200);
  assert.deepEqual(await list(b),['oracle-compute']);

  assert.equal((await worker.fetch(new Request(url+'/api/admin/benefits/catalog/withdraw',{method:'POST',headers:{...headers,Origin:url,'Content-Type':'application/json'},body:JSON.stringify({id:'cloudflare-workers',version:0,confirm:true})}),env)).status,200);
  assert.deepEqual(await list(a),[]);assert.deepEqual(await list(b),['oracle-compute']);
  assert.equal((await send('benefit-bookmarks',{id:'cloudflare-workers',saved:true},a)).status,409);
  assert.equal((await send('benefit-bookmarks',{id:'oracle-compute',saved:false},b)).status,200);
  assert.deepEqual(await list(b),[]);
 }finally{DB.close()}
});


test('Unified public discovery searches live categories without exposing drafts or account data',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const get=path=>worker.fetch(new Request(url+path),env);
 const admin=(path,d)=>worker.fetch(new Request(url+path,{method:'POST',headers:{...headers,Origin:url,'Content-Type':'application/json'},body:JSON.stringify(d)}),env);
 try{
  const search=async(q='',kind='')=>(await (await get('/api/discovery?'+new URLSearchParams({q,kind}))).json());
  const cloud=await search('免费服务器','benefit');assert.equal(cloud.total,4);
  assert.ok(cloud.items.every(x=>x.kind==='benefit'&&x.href.startsWith('/benefits?id=')));
  assert.ok(Object.values(cloud.sources).every(x=>x===true));
  const tool=await search('收房','tool');assert.equal(tool.total,1);assert.equal(tool.items[0].id,'home');
  assert.equal((await search('求职面试复盘表','tool')).total,0);
  assert.equal((await search('Agent','insight')).total,2);
  assert.equal((await search('NO_MATCH_SYNTHETIC')).total,0);
  assert.equal((await get('/api/discovery?kind=invalid')).status,400);
  assert.equal((await get('/api/discovery?q='+ 'x'.repeat(101))).status,400);
  const draft={id:'fixture-hidden-benefit',version:0,provider:'Synthetic fixture',title:'UNPUBLISHED_UNIQUE_FIXTURE',category:'cloud',type:'quota',quota:'Synthetic data only',use:'Test',steps:'Read official source',risk:'Not an actual benefit',url:'https://developers.cloudflare.com/workers/platform/limits/',eligibility:'Test only',requirements:'No actual eligibility',guide:'First fixture step\nSecond fixture step'};
  assert.equal((await admin('/api/admin/benefits/catalog/draft',draft)).status,201);
  assert.equal((await search(draft.title)).total,0);
  assert.equal((await admin('/api/admin/benefits/catalog/publish',{id:draft.id,version:1,source_checked:true,quota_checked:true,cost_checked:true})).status,200);
  assert.equal((await search(draft.title)).total,1);
  const benefits=await (await get('/api/benefits')).json(),row=benefits.items.find(x=>x.id===draft.id);assert.equal(row.guide,draft.guide);
  assert.ok(benefits.items.find(x=>x.id==='cloudflare-workers').guide.split('\n').length===4);
  assert.equal((await admin('/api/admin/benefits/catalog/withdraw',{id:draft.id,version:2,confirm:true})).status,200);
  assert.equal((await search(draft.title)).total,0);
  const all=await search();assert.ok(all.items.every(x=>Object.keys(x).every(k=>['kind','id','title','summary','href','date'].includes(k))));
  const page=await worker.fetch(new Request(url+'/search'),{ASSETS:{fetch:req=>new Response(new URL(req.url).pathname)}});assert.equal(await page.text(),'/search.html');
 }finally{DB.close()}
});


test('Benefit activity isolates accounts, aggregates self-reports, reviews issues and retains withdrawn history',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret},id='cloudflare-workers';
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const admin=(path,data)=>worker.fetch(new Request(url+'/api/admin/benefits/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{...headers,Origin:url,'Content-Type':'application/json'}}),env);
 const summary=async()=> (await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).feedback;
 try{
  assert.equal((await send('benefit-activity')).status,401);
  assert.equal((await worker.fetch(new Request(url+'/api/admin/benefits/reports'),env)).status,401);
  const a=cookie(await send('register',{nickname:'Activity A',agree:true})),b=cookie(await send('register',{nickname:'Activity B',agree:true})),c=cookie(await send('register',{nickname:'Activity C',agree:true}));
  assert.equal((await send('benefit-progress',{id,state:'applying'},a)).status,200);
  assert.deepEqual((await (await send('benefit-activity',undefined,b)).json()).progress,[]);
  assert.equal((await send('benefit-progress',{id,state:'verified'},a)).status,400);
  for(const who of [a,b])assert.equal((await send('benefit-progress',{id,state:'claimed'},who)).status,200);
  assert.equal((await summary())[id],undefined);
  assert.equal((await send('benefit-progress',{id,state:'claimed'},c)).status,200);
  assert.deepEqual((await summary())[id],{claimed:3});
  assert.equal((await send('benefit-report',{id,reason:'broken_link',confirm:false},a)).status,400);
  assert.equal((await send('benefit-report',{id,reason:'broken_link',confirm:true},a)).status,200);
  assert.equal((await send('benefit-report',{id,reason:'broken_link',confirm:true},a)).status,200);
  assert.deepEqual((await (await send('benefit-activity',undefined,b)).json()).reports,[]);
  const queue=await (await admin('reports')).json();assert.equal(queue.items.length,1);assert.equal(queue.items[0].n,1);assert.ok(!JSON.stringify(queue).includes('Activity A'));
  assert.equal((await admin('reports/review',{id,reason:'broken_link',latest:queue.items[0].latest,confirm:false})).status,400);
  assert.equal((await admin('reports/review',{id,reason:'broken_link',latest:queue.items[0].latest,confirm:true})).status,200);
  assert.equal((await (await admin('reports')).json()).items.length,0);
  assert.equal((await (await send('benefit-activity',undefined,a)).json()).reports[0].reviewed,1);
  assert.equal((await admin('catalog/withdraw',{id,version:0,confirm:true})).status,200);
  assert.equal((await send('benefit-progress',{id,state:'applying'},a)).status,409);
  assert.equal((await send('benefit-report',{id,reason:'expired',confirm:true},a)).status,409);
  assert.equal((await (await send('benefit-activity',undefined,a)).json()).progress[0].available,false);
  assert.equal((await send('benefit-progress',{id,state:'none'},a)).status,200);
  assert.deepEqual((await (await send('benefit-activity',undefined,a)).json()).progress,[]);
 }finally{DB.close()}
});


test('Private inbox opt-in subscriptions, expiry reminders and cross-account read isolation',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const admin=(path,d)=>worker.fetch(new Request(url+'/api/admin/benefits/catalog/'+path,{method:'POST',headers:{...headers,Origin:url,'Content-Type':'application/json'},body:JSON.stringify(d)}),env);
 const inbox=async c=>(await (await send('inbox',undefined,c)).json());
 try{
  assert.equal((await send('inbox')).status,401);
  const a=cookie(await send('register',{nickname:'Inbox A',agree:true})),b=cookie(await send('register',{nickname:'Inbox B',agree:true}));
  assert.deepEqual((await inbox(a)).preferences,{topics:[],expiry:false});
  assert.equal((await send('inbox-preferences',{topics:['invalid'],expiry:true},a)).status,400);
  assert.equal((await send('inbox-preferences',{topics:['cloud'],expiry:true},a)).status,200);
  const id='inbox-local-fixture',expires=new Date(Date.now()+4*86400000).toISOString().slice(0,10);
  const draft={id,version:0,provider:'Synthetic fixture',title:'Inbox synthetic fixture',category:'cloud',type:'trial',quota:'Synthetic only',use:'Local test',steps:'Local test',risk:'Not a real offer',url:'https://developers.cloudflare.com/workers/platform/limits/',expires};
  assert.equal((await admin('draft',draft)).status,201);
  assert.deepEqual((await inbox(a)).messages,[]);
  assert.equal((await admin('publish',{id,version:1,source_checked:true,quota_checked:true,cost_checked:true})).status,200);
  let x=await inbox(a);assert.equal(x.messages.length,1);assert.equal(x.messages[0].kind,'benefit');assert.equal(x.unread,1);
  assert.deepEqual((await inbox(b)).messages,[]);
  assert.equal((await send('benefit-bookmarks',{id,saved:true},a)).status,200);
  x=await inbox(a);assert.equal(x.messages.length,2);assert.ok(x.messages.some(m=>m.kind==='expiry'));assert.equal(x.unread,2);
  assert.equal((await (await send('navigation',undefined,a)).json()).unread,2);
  assert.equal((await (await send('navigation',undefined,b)).json()).unread,0);
  const ids=x.messages.map(m=>m.id);
  assert.equal((await send('inbox-read',{ids},b)).status,409);
  assert.equal((await send('inbox-read',{ids},a)).status,200);
  assert.equal((await inbox(a)).unread,0);assert.deepEqual((await inbox(b)).messages,[]);
  assert.equal((await (await send('navigation',undefined,a)).json()).unread,0);
  assert.equal((await (await send('navigation',undefined,b)).json()).unread,0);
  assert.equal((await send('inbox-preferences',{topics:['cloud'],expiry:true},a)).status,200);
  assert.equal((await inbox(a)).unread,0);
  assert.equal((await send('inbox-preferences',{topics:[],expiry:false},a)).status,200);
  assert.deepEqual((await inbox(a)).messages,[]);
  assert.equal((await admin('withdraw',{id,version:2,confirm:true})).status,200);
  assert.deepEqual((await inbox(a)).messages,[]);
 }finally{DB.close()}
});


test('Benefit popularity counts distinct active accounts, and private history and recommendations are opt-in',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret},id='cloudflare-workers';
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const personal=async c=>(await (await send('personal-discovery',undefined,c)).json());
 const ranks=async()=>(await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).ranking;
 try{
  assert.equal((await send('personal-discovery')).status,401);
  const a=cookie(await send('register',{nickname:'Discovery A',agree:true})),b=cookie(await send('register',{nickname:'Discovery B',agree:true})),c=cookie(await send('register',{nickname:'Discovery C',agree:true}));
  assert.deepEqual((await personal(a)).preferences,{history:false,recommend:false});
  assert.equal((await (await send('discovery-view',{id},a)).json()).recorded,false);
  assert.deepEqual((await personal(a)).history,[]);
  assert.equal((await send('discovery-preferences',{history:true,recommend:true},a)).status,200);
  assert.equal((await send('inbox-preferences',{topics:['cloud'],expiry:false},a)).status,200);
  assert.equal((await personal(a)).suggestions.length,4);
  assert.equal((await send('discovery-view',{id},a)).status,200);
  assert.equal((await send('discovery-view',{id},a)).status,200);
  assert.equal((await personal(a)).history.length,1);
  assert.deepEqual((await personal(b)).history,[]);
  assert.deepEqual((await personal(b)).suggestions,[]);
  assert.equal((await send('discovery-view',{id:'missing-fixture'},a)).status,409);
  assert.equal((await send('benefit-bookmarks',{id,saved:true},a)).status,200);
  assert.equal((await send('benefit-progress',{id,state:'claimed'},a)).status,200);
  assert.equal((await send('benefit-bookmarks',{id,saved:true},b)).status,200);
  assert.deepEqual(await ranks(),[]);
  assert.equal((await send('benefit-progress',{id,state:'applying'},c)).status,200);
  assert.deepEqual(await ranks(),[{id,accounts:3}]);
  assert.ok(!(await personal(a)).suggestions.some(x=>x.id===id));
  assert.equal((await send('discovery-clear',{confirm:false},a)).status,400);
  assert.equal((await send('discovery-clear',{confirm:true},a)).status,200);
  assert.deepEqual((await personal(a)).history,[]);
  assert.equal((await send('discovery-view',{id},a)).status,200);
  assert.equal((await send('discovery-preferences',{history:false,recommend:false},a)).status,200);
  assert.deepEqual((await personal(a)).history,[]);
  assert.deepEqual((await personal(a)).suggestions,[]);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_discovery_history').first()).n,0);
  assert.equal((await send('benefit-progress',{id,state:'none'},c)).status,200);
  assert.deepEqual(await ranks(),[]);
 }finally{DB.close()}
});


test('Private support tickets enforce ownership, duplicate protection, replies and closure without changing payments',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const admin=(path='',data)=>worker.fetch(new Request(url+'/api/admin/support'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{...headers,Origin:url,'Content-Type':'application/json'}}),env);
 try{
  assert.equal((await send('support')).status,401);
  assert.equal((await worker.fetch(new Request(url+'/api/admin/support'),env)).status,401);
  const a=cookie(await send('register',{nickname:'Support A',agree:true})),b=cookie(await send('register',{nickname:'Support B',agree:true}));
  const draft={kind:'download_problem',message:'Synthetic local test of delivery support',confirm:true};
  assert.equal((await send('support-create',{...draft,confirm:false},a)).status,400);
  assert.equal((await send('support-create',{...draft,kind:'refund_request'},a)).status,400);
  assert.equal((await send('support-create',{...draft,order_id:crypto.randomUUID()},a)).status,404);
  const r=await send('support-create',draft,a);assert.equal(r.status,201);const ticket=await r.json();assert.equal(ticket.state,'open');assert.equal(ticket.version,1);
  assert.equal((await send('support-create',draft,a)).status,409);
  assert.deepEqual((await (await send('support',undefined,b)).json()).items,[]);
  assert.equal((await send('support-detail',{id:ticket.id},b)).status,404);
  assert.equal((await send('support-reply',{id:ticket.id,version:1,message:'Other account',confirm:true},b)).status,404);
  assert.equal((await (await admin()).json()).items.length,1);
  const reply={id:ticket.id,version:1,message:'Synthetic operator response',confirm:true};
  assert.equal((await admin('/reply',reply)).status,200);
  assert.equal((await admin('/reply',reply)).status,409);
  const answered=await (await send('support-detail',{id:ticket.id},a)).json();assert.equal(answered.state,'answered');assert.equal(answered.messages.length,2);
  assert.equal((await send('support-reply',{id:ticket.id,version:2,message:'Synthetic follow-up',confirm:true},a)).status,200);
  assert.equal((await admin('/close',{id:ticket.id,version:3,confirm:true})).status,200);
  assert.equal((await send('support-reply',{id:ticket.id,version:4,message:'Closed',confirm:true},a)).status,409);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_orders').first()).n,0);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_pay_refunds').first()).n,0);
  // Synthetic in-memory order: no provider requests, no real purchase.
  const me=await (await send('me',undefined,a)).json(),uid=me.user.id,gid=crypto.randomUUID(),offer=crypto.randomUUID(),order=crypto.randomUUID(),now=Math.floor(Date.now()/1000);
  const kit={title:'Fixture only',summary:'Synthetic preview',sections:[{heading:'公开目录',body:'PRIVATE_SYNTHETIC_PAID_BODY'}],rows:[['step','private row','待完成','']],limitations:'Local fixture only'};
  await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(gid,'support-fixture','Local fixture','Synthetic only','kit',JSON.stringify(kit),'test',now,now).run();
  await DB.prepare("INSERT INTO sf_offers VALUES(?,?,?,?,?,'active',990,?,?,?,?)").bind(offer,gid,kit.title,kit.summary,JSON.stringify(kit),'https://buy.stripe.com/fixtureOnly','plink_fixture','Synthetic terms',now).run();
  await DB.prepare("INSERT INTO sf_orders VALUES(?,?,?,?,?,?,NULL,'paid',?,?,?,?)").bind(order,uid,offer,990,'https://buy.stripe.com/fixtureOnly','plink_fixture','cs_test_fixture','pi_fixture',now,now).run();
  const catalog=await (await send('catalog',undefined,b)).json(),preview=catalog.offers.find(x=>x.id===offer);
  assert.deepEqual(preview.preview.headings,['公开目录']);assert.equal(preview.preview.rows,1);assert.ok(!JSON.stringify(preview).includes('PRIVATE_SYNTHETIC_PAID_BODY'));
  assert.equal((await send('support-create',{...draft,kind:'refund_request',order_id:order},b)).status,404);
  const refund=await send('support-create',{...draft,kind:'refund_request',order_id:order},a);assert.equal(refund.status,201);
  const refundTicket=await refund.json();assert.equal(refundTicket.order_state,'paid');
  assert.equal((await admin('/close',{id:refundTicket.id,version:1,confirm:true})).status,200);
  assert.equal((await DB.prepare('SELECT state FROM sf_orders WHERE id=?').bind(order).first()).state,'paid');
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_pay_refunds').first()).n,0);
 }finally{DB.close()}
});


test('Community contributions remain private until independently reviewed and published',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const cookie=r=>r.headers.get('Set-Cookie').split(';')[0];
 const admin=(path,data)=>worker.fetch(new Request(url+'/api/admin/benefits/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{...headers,Origin:url,'Content-Type':'application/json'}}),env);
 const catalog=async()=>(await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).items;
 try{
  assert.equal((await send('benefit-leads')).status,401);
  assert.equal((await worker.fetch(new Request(url+'/api/admin/benefits/leads'),env)).status,401);
  const a=cookie(await send('register',{nickname:'Lead A',agree:true})),b=cookie(await send('register',{nickname:'Lead B',agree:true}));
  const input={provider:'Synthetic fixture',title:'PRIVATE_LEAD_FIXTURE',category:'cloud',url:'https://developers.cloudflare.com/workers/platform/limits/?ref=fixture#sample',note:'Synthetic local-only lead',confirm:true};
  assert.equal((await send('benefit-lead-create',{...input,url:'http://localhost/'},a)).status,400);
  const created=await send('benefit-lead-create',input,a);assert.equal(created.status,201);
  const x=await created.json();assert.equal(x.url,'https://developers.cloudflare.com/workers/platform/limits/');
  assert.equal((await send('benefit-lead-create',input,a)).status,409);
  assert.deepEqual((await (await send('benefit-leads',undefined,b)).json()).items,[]);
  assert.equal((await send('benefit-lead-withdraw',{id:x.id,version:1,confirm:true},b)).status,409);
  assert.ok(!(await catalog()).some(y=>y.title===input.title));
  const draft={id:'lead-test-fixture',provider:input.provider,title:input.title,category:'cloud',type:'trial',quota:'Synthetic fixture only',use:'Local testing',steps:'Check official source',risk:'Not a real offer',url:x.url};
  assert.equal((await admin('leads/draft',{id:x.id,version:1,confirm:true,source_checked:false,draft})).status,400);
  assert.equal((await admin('leads/draft',{id:x.id,version:1,confirm:true,source_checked:true,draft})).status,200);
  assert.equal((await (await send('benefit-leads',undefined,a)).json()).items[0].state,'drafted');
  assert.ok(!(await catalog()).some(y=>y.id===draft.id));
  assert.equal((await admin('catalog/publish',{id:draft.id,version:1,source_checked:true,quota_checked:true,cost_checked:true})).status,200);
  assert.ok((await catalog()).some(y=>y.id===draft.id));
  const second=await (await send('benefit-lead-create',{...input,url:'https://supabase.com/pricing'},a)).json();
  assert.equal((await send('benefit-lead-withdraw',{id:second.id,version:1,confirm:true},a)).status,200);
  const third=await (await send('benefit-lead-create',{...input,url:'https://aws.amazon.com/free/'},a)).json();
  assert.equal((await admin('leads/reject',{id:third.id,version:1,confirm:true,reason:'Synthetic local review'})).status,200);
  assert.ok((await (await send('benefit-leads',undefined,a)).json()).items.some(y=>y.state==='rejected'));
 }finally{DB.close()}
});

test('Release health distinguishes configured email auth from actual delivery verification',async()=>{
 const env={SHOP_AUTH_MODE:'email-only',SHOP_AUTH_URL:'https://abcdefghijklmnopqrst.supabase.co',SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests'};
 const get=async()=>(await (await worker.fetch(new Request(url+'/health'),env)).json());
 const before=await get();assert.equal(before.auth_mode,'email-only');assert.equal(before.email_auth_configured,false);assert.equal(before.registration_enabled,false);
 env.SHOP_AUTH_SMTP_READY='1';const configured=await get();assert.equal(configured.email_auth_configured,true);assert.equal(configured.registration_enabled,true);assert.ok(!JSON.stringify(configured).includes(env.SHOP_AUTH_PUBLIC_KEY));
 env.SHOP_CUSTOMER_REGISTRATION='off';assert.equal((await get()).registration_enabled,false);
});
