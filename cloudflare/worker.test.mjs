import test from 'node:test';import assert from 'node:assert/strict';import worker from './worker.mjs';
const url='https://shop.example';
const secret='ci-test-password-123456';const headers={Authorization:'Basic '+btoa('shop:'+secret)};
test('retired visual assets return public 404 without administrator redirect',async()=>{for(const file of ["design-v1.css","design-v4.css","store.css","desk-illustration.svg","approved-hero.webp","approved-ops-hero.webp","approved-thumbs.webp","v4-book.webp","v4-brand.webp","v4-hero.webp","v4-video.webp","v4-workflow.webp","waikuai-art-crop.webp","waikuai-hero.svg"]){for(const method of ['GET','HEAD']){const response=await worker.fetch(new Request(url+'/'+file,{method}),{});assert.equal(response.status,404,file);assert.equal(response.headers.get('Location'),null,file)}}});
test('public health, fail closed without secret',async()=>{const health=await worker.fetch(new Request(url+'/health'),{});assert.equal(health.status,200);const h=await health.json();assert.equal(h.ui_release,'v8-independent-r17');assert.equal(h.publication_transport_revision,3);assert.equal(h.opportunity_feedback_revision,1);assert.equal((await worker.fetch(new Request(url+'/admin'),{})).status,503)});
test('all data and assets authenticated',async()=>{const env={SHOP_PASSWORD:secret,ASSETS:{fetch:()=>new Response('preview')}};assert.match(await (await worker.fetch(new Request(url+'/admin'),env)).text(),/登录经营工作台/);for(const path of ['/defect_tracker.html','/api/projects'])assert.equal((await worker.fetch(new Request(url+path),env)).status,401);const r=await worker.fetch(new Request(url+'/admin',{headers}),env);assert.equal(r.status,200);assert.equal(await r.text(),'preview');assert.equal((await worker.fetch(new Request(url+'/api/projects',{headers}),env)).status,503)});
test('project creation validates origin and saves bound parameters',async()=>{let inserted;const DB={prepare(sql){return {bind(...args){inserted=args;return this},run:async()=>({}),sql}},batch:async()=>[]};const env={SHOP_PASSWORD:secret,DB};const payload=JSON.stringify({topic:'测试',audience:'用户',problem:'真实问题',price:1990});const send=origin=>worker.fetch(new Request(url+'/api/projects',{method:'POST',headers:{...headers,Origin:origin,'Content-Type':'application/json'},body:payload}),env);assert.equal((await send('https://unrelated.example')).status,400);assert.equal((await send(url)).status,201);assert.equal(inserted[4],1990)});

test('operator login rejects tampering, password rotation and reuse after logout',async t=>{
 const DB=openDB(':memory:');t.after(()=>DB.close());
 const env={SHOP_PASSWORD:secret,DB,ASSETS:{fetch:()=>new Response('preview')}};
 const send=(password,origin=url)=>worker.fetch(new Request(url+'/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'shop',password})}),env);
 assert.equal((await send('wrong')).status,401);assert.equal((await send(secret,'https://evil.example')).status,403);
 const r=await send(secret);assert.equal(r.status,303);const set=r.headers.get('Set-Cookie');assert.match(set,/HttpOnly/);assert.match(set,/Secure/);assert.match(set,/SameSite=Strict/);
 const cookie=set.split(';')[0],req=(c)=>new Request(url+'/defect_tracker.html',{headers:{Cookie:c}});const i=cookie.lastIndexOf('.')+1;
 assert.equal((await worker.fetch(req(cookie),env)).status,200);
 assert.equal((await worker.fetch(req(cookie.slice(0,i)+(cookie[i]==='A'?'B':'A')+cookie.slice(i+1)),env)).status,401);
 assert.equal((await worker.fetch(req(cookie),{...env,SHOP_PASSWORD:'different-password-123'})).status,401);
 const other=(await send(secret)).headers.get('Set-Cookie').split(';')[0];
 const logout=await worker.fetch(new Request(url+'/logout',{method:'POST',headers:{Origin:url,Cookie:cookie}}),env);assert.equal(logout.status,303);assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
 assert.equal((await worker.fetch(req(cookie),env)).status,401);
 assert.equal((await worker.fetch(req(other),env)).status,200);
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
 assert.equal((await worker.fetch(new Request(url+'/api/admin/editorial/publish',{method:'POST',headers:{...headers,Origin:'https://elsewhere.example','Content-Type':'application/json'},body:'{}'}),env)).status,403);
});



import {emailAuthConfig,providerAuth,verifiedProviderUser,emailDeletionConfig,retryEmailDeletions} from './customer.mjs';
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
  assert.equal(init.redirect,'manual');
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
 const redirected=await providerAuth(config,'signup',{},async()=>Response.redirect('https://example.org',302));
 assert.deepEqual(redirected,{ok:false,status:503,data:{error_code:'provider_redirect'}});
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
  const changed=await post('update-profile',{nickname:'  Updated Alpha  ',uid:beta.user.id},a);
  assert.equal(changed.status,200);
  assert.equal((await changed.json()).user.nickname,'Updated Alpha');
  assert.equal((await (await get('me',a)).json()).user.nickname,'Updated Alpha');
  assert.equal((await (await get('me',b)).json()).user.nickname,'Local Beta');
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
  assert.equal((await request('logout-other-sessions',{},a)).status,400);
  assert.equal((await request('me',undefined,a2)).status,200);
  const revoked=await request('logout-other-sessions',{confirm:true},a);assert.equal(revoked.status,200);assert.equal((await revoked.json()).revoked,1);
  assert.equal((await request('me',undefined,a)).status,200);
  assert.equal((await request('me',undefined,a2)).status,401);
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
    assert.equal(data.type,'recovery');return data.token==='01234567'?Response.json({access_token:'synthetic-recovery-token'}):Response.json({}, {status:400});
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
  pendingReset=send('email-reset',{email,password:newPassword,code:'01234567'});await resetSeen;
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

import {validateBenefit,recordBenefitClick,adminBenefits} from './benefits.mjs';
test('benefits require verified source, HTTPS, valid expiry and promotion disclosure',()=>{
 const t=1800000000,d={title:'CI fixture',provider:'Example',summary:'Test only',conditions:'Test only',category:'cloud',source:'https://example.com/official',claim:'https://example.com/claim',reviewed:true,promoted:false,expires:t+3600};
 assert.equal(validateBenefit(d,t).expires,t+3600);
 for(const patch of [{source:'javascript:alert(1)'},{claim:'http://example.com'},{reviewed:false},{category:'invalid'},{expires:t},{promoted:true},{claim:'https://user:pass@example.com'}])assert.throws(()=>validateBenefit({...d,...patch},t));
 assert.equal(validateBenefit({...d,promoted:true,promotion_confirmed:true},t).promoted,1);
});
test('benefits public route and admin isolation',async()=>{
 const env={SHOP_PASSWORD:secret,ASSETS:{fetch:r=>new Response(new URL(r.url).pathname)}};
 assert.equal(await (await worker.fetch(new Request(url+'/benefits'),env)).text(),'/benefits.html');
 assert.equal((await worker.fetch(new Request(url+'/api/benefits'),env)).status,503);
 assert.equal((await worker.fetch(new Request(url+'/api/admin/benefits'),env)).status,401);
 assert.equal(await (await worker.fetch(new Request(url+'/admin/benefits',{headers}),env)).text(),'/benefits.html');
 assert.equal((await worker.fetch(new Request(url+'/api/admin/benefits',{headers}),env)).status,503);
});

test('benefits SQLite lifecycle: create, read, edit, expire, withdraw, isolate admin',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const get=(path,h={})=>worker.fetch(new Request(url+path,{headers:h}),env);
 const post=(path,data,h=headers,origin=url)=>worker.fetch(new Request(url+path,{method:'POST',headers:{...h,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 const d={title:'Synthetic CI offer',provider:'Example',summary:'Fixture',conditions:'No real offer',category:'cloud',source:'https://example.com/official',claim:'https://example.com/claim',reviewed:true,promoted:false,expires:Math.floor(Date.now()/1000)+3600};
 const list=async()=> (await (await get('/api/benefits')).json()).items;
 try{
  assert.deepEqual(await list(),[]);
  assert.equal((await post('/api/admin/benefits/save',d,{})).status,401);
  assert.equal((await post('/api/admin/benefits/save',d,headers,'https://foreign.example')).status,403);
  assert.equal((await post('/api/admin/benefits/save',{...d,reviewed:false})).status,400);
  const created=await post('/api/admin/benefits/save',d);assert.equal(created.status,201);
  const {id}=await created.json();assert.equal((await list())[0].id,id);
  assert.equal((await post('/api/admin/benefits/save',{...d,id,title:'Edited fixture',promoted:true,promotion_confirmed:true})).status,200);
  assert.equal((await list())[0].title,'Edited fixture');assert.equal((await list())[0].promoted,1);
  assert.equal((await post('/api/admin/benefits/status',{id,active:false})).status,200);assert.deepEqual(await list(),[]);
  assert.equal((await get('/benefits/go/'+id)).status,410);
  assert.equal((await post('/api/admin/benefits/status',{id,active:true})).status,400);
  assert.equal((await post('/api/admin/benefits/status',{id,active:true,reviewed:true,promotion_confirmed:false})).status,400);
  assert.equal((await post('/api/admin/benefits/status',{id,active:true,reviewed:true,promotion_confirmed:true})).status,200);assert.equal((await list()).length,1);
  const jump=await get('/benefits/go/'+id+'?next=https://foreign.example');assert.equal(jump.status,302);assert.equal(jump.headers.get('Location'),'https://example.com/claim');assert.equal(jump.headers.get('Cache-Control'),'no-store');
  await DB.prepare('UPDATE sf_benefits SET expires=0 WHERE id=?').bind(id).run();
  assert.deepEqual(await list(),[]);
  assert.equal((await get('/benefits/go/'+id)).status,410);
  assert.equal((await post('/api/admin/benefits/status',{id,active:true,reviewed:true,promotion_confirmed:true})).status,409);
  assert.equal((await (await get('/api/admin/benefits',headers)).json()).items.length,1);
 }finally{DB.close()}
});

test('personal benefit records use current account, persist across sessions, and cannot mark withdrawn resources',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const post=(path,data,h={})=>worker.fetch(new Request(url+path,{method:'POST',headers:{Origin:url,'Content-Type':'application/json',...h},body:JSON.stringify(data)}),env);
 const get=(path,h={})=>worker.fetch(new Request(url+path,{headers:h}),env);
 const reg=async(nickname)=>{const r=await post('/api/customer/register',{nickname,agree:true});assert.equal(r.status,201);const d=await r.json();return {cookie:r.headers.get('Set-Cookie').split(';')[0],id:d.user.id,key:d.access_key}};
 const mine=async(c)=>{const r=await get('/api/customer/benefit-personal',{Cookie:c});assert.equal(r.status,200);return r.json()};
 try{
  const a=await reg('Benefits Alpha'),b=await reg('Benefits Beta');
  const d={title:'Synthetic offer',provider:'Example',summary:'Test fixture',conditions:'No actual offer',category:'ai',source:'https://example.com',claim:'https://example.com/claim',reviewed:true,promoted:false};
  const offer=await post('/api/admin/benefits/save',d,headers);assert.equal(offer.status,201);const {id}=await offer.json();
  assert.equal((await get('/api/customer/benefit-personal')).status,401);
  assert.equal((await post('/api/customer/benefit-save',{id,enabled:true,uid:b.id},{Cookie:a.cookie})).status,200);
  assert.equal((await post('/api/customer/benefit-save',{id,enabled:true},{Cookie:a.cookie})).status,200);
  assert.equal((await post('/api/customer/benefit-mark',{id,enabled:true},{Cookie:a.cookie})).status,200);
  assert.deepEqual(await mine(a.cookie),{saved:[id],marked:[id],unavailable:[]});
  assert.deepEqual(await mine(b.cookie),{saved:[],marked:[],unavailable:[]});
  const login=await post('/api/customer/login',{access_key:a.key});assert.equal(login.status,200);
  const newCookie=login.headers.get('Set-Cookie').split(';')[0];assert.deepEqual(await mine(newCookie),{saved:[id],marked:[id],unavailable:[]});
  assert.equal((await post('/api/admin/benefits/status',{id,active:false},headers)).status,200);
  assert.equal((await post('/api/customer/benefit-mark',{id,enabled:true},{Cookie:b.cookie})).status,404);
  assert.equal((await post('/api/customer/benefit-save',{id,enabled:false},{Cookie:newCookie})).status,200);
  const history=await mine(a.cookie);
  assert.deepEqual(history.saved,[]);assert.deepEqual(history.marked,[id]);
  assert.equal(history.unavailable.length,1);assert.equal(history.unavailable[0].id,id);
  assert.equal(history.unavailable[0].active,0);assert.equal(history.unavailable[0].claim,undefined);
  assert.equal(history.unavailable[0].source,undefined);
  assert.deepEqual(await mine(b.cookie),{saved:[],marked:[],unavailable:[]});
  assert.equal((await post('/api/customer/benefit-mark',{id,enabled:true},{Cookie:a.cookie})).status,404);
  assert.equal((await post('/api/customer/benefit-mark',{id,enabled:false},{Cookie:a.cookie})).status,200);
  assert.deepEqual(await mine(a.cookie),{saved:[],marked:[],unavailable:[]});
 }finally{DB.close()}
});

test('benefit outbound events are aggregate, bounded and unavailable when withdrawn',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const post=(path,data,h={},origin=url)=>worker.fetch(new Request(url+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...h},body:JSON.stringify(data)}),env);
 const get=(path,h={})=>worker.fetch(new Request(url+path,{headers:h}),env);
 try{
  const d={title:'Synthetic click fixture',provider:'Example',summary:'Test only',conditions:'No real offer',category:'cloud',source:'https://example.com/official',claim:'https://example.com/claim',reviewed:true,promoted:true,promotion_confirmed:true};
  const created=await post('/api/admin/benefits/save',d,headers);assert.equal(created.status,201);const {id}=await created.json();
  assert.equal((await get('/api/benefits/click')).status,405);
  assert.equal((await post('/api/benefits/click',{id},{},'https://foreign.example')).status,403);
  assert.equal((await post('/api/benefits/click',{id:'invalid'})).status,400);
  assert.equal((await post('/api/benefits/click',{id:crypto.randomUUID()})).status,404);
  for(let i=0;i<2;i++)assert.equal((await post('/api/benefits/click',{id,uid:'ignored',destination:'https://foreign.example'})).status,200);
  const summary=async()=> (await (await get('/api/admin/benefits',headers)).json()).items[0];
  assert.equal((await summary()).clicks_30d,2);
  assert.equal((await get('/api/admin/benefits')).status,401);
  assert.equal((await (await get('/api/benefits')).json()).items[0].clicks_30d,undefined);
  await DB.prepare('UPDATE sf_benefit_click_days SET clicks=10000 WHERE bid=?').bind(id).run();
  assert.equal((await post('/api/benefits/click',{id})).status,429);
  assert.equal((await summary()).clicks_30d,10000);
  await post('/api/admin/benefits/status',{id,active:false},headers);
  assert.equal((await post('/api/benefits/click',{id})).status,404);
  assert.equal((await summary()).clicks_30d,10000);
  assert.equal((await post('/api/admin/benefits/status',{id,active:true,reviewed:true,promotion_confirmed:true},headers)).status,200);
  await DB.prepare('UPDATE sf_benefits SET expires=0 WHERE id=?').bind(id).run();
  assert.equal((await post('/api/benefits/click',{id})).status,404);
 }finally{DB.close()}
});

test('discovery pages and static assets remain public with security headers',async()=>{
 const env={ASSETS:{fetch:r=>new Response(new URL(r.url).pathname)}};
 for(const p of ['/search','/favorites','/search?q=AI']){
  const r=await worker.fetch(new Request(url+p),env);
  assert.equal(r.status,200);assert.equal(await r.text(),'/explore.html');
  assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.match(r.headers.get('Content-Security-Policy'),/script-src 'self'/);
 }
 for(const p of ['/explore.css','/explore.js']){
  const r=await worker.fetch(new Request(url+p),env);assert.equal(r.status,200);assert.equal(await r.text(),p);
 }
});

test('benefits pagination retains old records and can publish beyond historical capacity',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const get=(path,h={})=>worker.fetch(new Request(url+path,{headers:h}),env);
 const post=(path,data,h=headers)=>worker.fetch(new Request(url+path,{method:'POST',headers:{...h,Origin:url,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 const d={title:'Pagination fixture',provider:'Example',summary:'Synthetic test',conditions:'No real offer',category:'cloud',source:'https://example.com',claim:'https://example.com/claim',reviewed:true,promoted:false};
 try{
  const first=await post('/api/admin/benefits/save',d);assert.equal(first.status,201);const {id}=await first.json();
  const ts=Math.floor(Date.now()/1000),stmts=[];
  for(let i=0;i<201;i++)stmts.push(DB.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),'Archived '+i,'Example','Test','Test','cloud','https://example.com','https://example.com/claim',0,null,ts-i,0));
  for(let i=0;i<stmts.length;i+=50)await DB.batch(stmts.slice(i,i+50));
  const last=await post('/api/admin/benefits/save',{...d,title:'New resource after archive'});assert.equal(last.status,201);
  const page1=await (await get('/api/admin/benefits',headers)).json();assert.equal(page1.items.length,200);assert.equal(page1.next_offset,200);
  const page2=await (await get('/api/admin/benefits?offset=200',headers)).json();assert.equal(page2.items.length,3);assert.equal(page2.next_offset,null);
  assert.equal(new Set([...page1.items,...page2.items].map(x=>x.id)).size,203);
  const publicPage=await (await get('/api/benefits')).json();assert.equal(publicPage.items.length,2);assert.equal(publicPage.next_offset,null);
  const direct=await (await get('/api/benefits?id='+id)).json();assert.equal(direct.items[0].id,id);
  assert.equal((await get('/api/benefits?offset=-1')).status,400);
  assert.equal((await get('/api/admin/benefits?offset=1.5',headers)).status,400);
  await DB.prepare('UPDATE sf_benefits SET active=1').run();
  const a=await (await get('/api/benefits')).json();const b=await (await get('/api/benefits?offset='+a.next_offset)).json();
  assert.equal(a.items.length,200);assert.equal(b.items.length,3);assert.equal(new Set([...a.items,...b.items].map(x=>x.id)).size,203);
  const filtered=await (await get('/api/benefits?q=Archived%200&category=cloud')).json();const expected=Array.from({length:201},(_,i)=>String(i)).filter(i=>i.includes('0')).map(i=>'Archived '+i).sort();assert.deepEqual(filtered.items.map(x=>x.title).sort(),expected);
  const separated=await (await get('/api/benefits?q=Archived%20Example%20Test&category=cloud')).json();assert.equal(separated.items.length,200);assert.equal(separated.next_offset,200);
  const separatedTail=await (await get('/api/benefits?q=Archived%20Example%20Test&category=cloud&offset=200')).json();assert.equal(separatedTail.items.length,1);assert.equal(separatedTail.next_offset,null);
  assert.equal((await get('/api/benefits?category=invalid')).status,400);
  const reg=await post('/api/customer/register',{nickname:'Old resource owner',agree:true},{});assert.equal(reg.status,201);const cookie=reg.headers.get('Set-Cookie').split(';')[0];
  const old=b.items[0].id;assert.equal((await post('/api/customer/benefit-save',{id:old,enabled:true},{Cookie:cookie})).status,200);
  const personal=await (await get('/api/customer/benefit-personal?include=1',{Cookie:cookie})).json();assert.deepEqual(personal.saved,[old]);assert.equal(personal.active[0].id,old);assert.equal((await get('/api/customer/benefit-personal?include=1')).status,401);
 }finally{DB.close()}
});

test('benefit click bursts are bounded while current claim navigation stays usable',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB},t=1800000000,json=(data,status=200)=>Response.json(data,{status});
 const d={title:'Burst fixture',provider:'Example',summary:'Test',conditions:'Test only',category:'cloud',source:'https://example.com',claim:'https://example.com/claim',reviewed:true,promoted:false};
 try{
  const created=await adminBenefits(DB,'/api/admin/benefits/save','POST',d,json,t);assert.equal(created.status,201);const {id}=await created.json();
  assert.equal((await recordBenefitClick(DB,{id},json,t)).status,200);
  await DB.prepare('UPDATE sf_benefit_click_minutes SET clicks=120 WHERE bid=? AND minute=?').bind(id,Math.floor(t/60)).run();
  assert.equal((await recordBenefitClick(DB,{id},json,t)).status,429);
  assert.equal((await worker.fetch(new Request(url+'/benefits/go/'+id),env)).status,302);
  assert.equal((await recordBenefitClick(DB,{id},json,t+60)).status,200);
  const rows=await adminBenefits(DB,'/api/admin/benefits','GET',null,json,t+60);assert.equal((await rows.json()).items[0].clicks_30d,2);
 }finally{DB.close()}
});

test('email account deletion reauthenticates, revokes sessions and retries safely',async()=>{
 const DB=openDB(':memory:'),originalFetch=globalThis.fetch;
 const origin='https://abcdefghijklmnopqrst.supabase.co',subject='87654321-1234-4234-8234-123456789abc',email='delete-fixture@example.com',password='fixture-password-123';
 const adminKey='eyJhbGciOiJIUzI1NiJ9.'+btoa(JSON.stringify({role:'service_role'})).replace(/=+$/,'')+'.synthetic-signature';
 const env={DB,SHOP_PASSWORD:secret,SHOP_AUTH_MODE:'email',SHOP_AUTH_SMTP_READY:'1',SHOP_AUTH_URL:origin,SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests',SHOP_AUTH_DELETE_READY:'1',SHOP_AUTH_SERVICE_ROLE_KEY:adminKey};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 let failDelete=true,deleteCalls=0;
 try{
  assert.equal(emailDeletionConfig({...env,SHOP_AUTH_DELETE_READY:'0'}),null);
  assert.equal(emailDeletionConfig({...env,SHOP_AUTH_SERVICE_ROLE_KEY:env.SHOP_AUTH_PUBLIC_KEY}),null);
  globalThis.fetch=async(target,init)=>{
   const u=new URL(target);assert.equal(u.origin,origin);
   const d=init.body?JSON.parse(init.body):{};
   if(u.pathname==='/auth/v1/token')return d.password===password?Response.json({access_token:'synthetic-token'}):Response.json({}, {status:400});
   if(u.pathname==='/auth/v1/user')return Response.json({id:subject,email,email_confirmed_at:'2026-12-07T00:00:00Z'});
   if(u.pathname==='/auth/v1/logout')return new Response(null,{status:204});
   if(u.pathname==='/auth/v1/admin/users/'+subject){deleteCalls++;assert.equal(init.method,'DELETE');assert.equal(init.headers.Authorization,'Bearer '+adminKey);assert.equal(d.should_soft_delete,false);return failDelete?Response.json({}, {status:503}):Response.json({})}
   throw Error('Unexpected fixture call');
  };
  const first=await send('email-login',{email,password});assert.equal(first.status,200);const ca=first.headers.get('Set-Cookie').split(';')[0],uid=(await first.json()).user.id;
  const second=await send('email-login',{email,password});assert.equal(second.status,200);const cb=second.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await send('delete-account',{email,password,confirm:'NO'},ca)).status,400);
  assert.equal((await send('delete-account',{email,password:'wrong',confirm:'DELETE'},ca)).status,403);
  assert.equal(deleteCalls,0);assert.equal((await send('me',undefined,cb)).status,200);
  const staged={...env,SHOP_AUTH_MODE:'legacy',SHOP_AUTH_SMTP_READY:'0'};
  const stagedDelete=(path,h)=>worker.fetch(new Request(url+path,{method:'POST',body:JSON.stringify({email,password,confirm:'DELETE'}),headers:{Origin:url,'Content-Type':'application/json',Cookie:ca,...h}}),staged);
  assert.equal((await stagedDelete('/api/customer/delete-account')).status,503);
  assert.equal((await stagedDelete('/api/admin/email-check/delete-account')).status,401);
  assert.equal((await stagedDelete('/api/admin/email-check/delete-account',{...headers,Origin:'https://evil.example'})).status,403);
  const accepted=await stagedDelete('/api/admin/email-check/delete-account',headers);assert.equal(accepted.status,202);assert.equal((await accepted.json()).completed,false);
  assert.match(accepted.headers.get('Set-Cookie'),/Max-Age=0/);
  assert.equal((await send('me',undefined,ca)).status,401);assert.equal((await send('me',undefined,cb)).status,401);
  assert.equal((await send('email-login',{email,password})).status,409);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users WHERE id=?').bind(uid).first()).n,1);
  failDelete=false;await retryEmailDeletions(DB,staged);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users WHERE id=?').bind(uid).first()).n,0);
  const record=await DB.prepare('SELECT * FROM sf_email_deletions').first();assert.ok(record.completed);assert.equal(record.subject,null);assert.equal(record.uid,null);
  assert.equal((await send('email-login',{email,password})).status,409);assert.equal(deleteCalls,2);
  await retryEmailDeletions(DB,env);assert.equal(deleteCalls,2);
 }finally{globalThis.fetch=originalFetch;DB.close()}
});
test('customer order pagination and deep links remain owner scoped beyond fifty orders',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const kit=validateKit(makeKit('旅行行李')),now=1796630400;
 try{
  const a=await send('register',{nickname:'Order owner',agree:true}),b=await send('register',{nickname:'Other',agree:true});
  const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0],uid=(await a.json()).user.id;
  await initV2Goods(DB);await initV2Commerce(DB);
  const ids=[];
  for(let i=0;i<51;i++){const gid=crypto.randomUUID(),oid=crypto.randomUUID(),id=crypto.randomUUID();ids.push(id);
   await DB.batch([DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(gid,'pagination-order-'+i,kit.title,kit.summary,'template',JSON.stringify(kit),'local fixture',now,now),DB.prepare('INSERT INTO sf_offers VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(oid,gid,'Order '+i,kit.summary,JSON.stringify(kit),'paused',990,'https://example.invalid/fixture','fixture-'+i,'Synthetic terms',now),DB.prepare('INSERT INTO sf_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,uid,oid,990,'https://example.invalid/fixture','fixture-'+i,null,'paid',null,null,now+i,now+i)]);
  }
  const first=await send('orders',undefined,ca);assert.equal(first.headers.get('X-Next-Offset'),'50');assert.equal((await first.json()).length,50);
  const next=await send('orders?offset=50',undefined,ca);assert.equal(next.headers.get('X-Next-Offset'),null);assert.deepEqual((await next.json()).map(x=>x.id),[ids[0]]);
  assert.deepEqual((await (await send('orders?id='+ids[0],undefined,ca)).json()).map(x=>x.id),[ids[0]]);
  assert.deepEqual(await (await send('orders?id='+ids[0],undefined,cb)).json(),[]);

  assert.equal((await send('orders?offset=-1',undefined,ca)).status,400);
  assert.equal((await (await send('catalog',undefined,ca)).json()).order_count,51);
  await DB.prepare("UPDATE sf_offers SET state='active'").run();
  const shop1=await (await send('offers')).json();assert.equal(shop1.items.length,50);assert.equal(shop1.next_offset,50);
  const shop2=await (await send('offers?offset=50')).json();assert.equal(shop2.items.length,1);assert.equal(shop2.next_offset,null);
  assert.deepEqual((await (await send('offers',undefined,ca)).json()).items,[]);
  assert.equal((await send('offers?offset=-1')).status,400);
  const admin=async(query='')=>worker.fetch(new Request(url+'/api/admin/commerce'+query,{headers}),env);
  const admin1=await (await admin()).json();assert.equal(admin1.offers.length,50);assert.equal(admin1.next.offers,50);
  const admin2=await (await admin('?offers=50')).json();assert.equal(admin2.offers.length,1);assert.equal(admin2.next.offers,null);
  assert.equal((await admin('?orders=-1')).status,400);
 }finally{DB.close()}
});

test('side-business starter tools save real private budget and validation records',async()=>{
 const DB=openDB(':memory:'),env={SHOP_PASSWORD:secret,DB};
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 try{
  const reg=await send('register',{nickname:'Starter',agree:true});assert.equal(reg.status,201);const ca=reg.headers.get('Set-Cookie').split(';')[0];
  const other=await send('register',{nickname:'Other',agree:true});const cb=other.headers.get('Set-Cookie').split(';')[0];
  const catalog=await (await send('catalog')).json();assert.ok(catalog.products.some(x=>x.id==='sidebudget'&&x.free));assert.ok(catalog.products.some(x=>x.id==='sidecheck'&&x.free));
  for(const product of ['sidebudget','sidecheck'])assert.equal((await send('claim',{product},ca)).status,200);
  assert.equal((await send('entry',{product:'sidebudget',label:'模型预算',note:'测试',planned:10000,actual:2500},ca)).status,201);
  assert.equal((await send('entry',{product:'sidecheck',label:'访谈目标用户',note:'待验证',status:'待验证'},ca)).status,201);
  const money=await (await send('entries?product=sidebudget',undefined,ca)).json();assert.equal(money[0].actual,2500);assert.equal(money[0].planned,10000);
  const checks=await (await send('entries?product=sidecheck',undefined,ca)).json();assert.equal(checks[0].status,'待验证');
  assert.equal((await send('entry',{product:'sidecheck',label:'invalid',note:'',status:'not-a-status'},ca)).status,400);
  assert.equal((await send('claim',{product:'sidebudget'},cb)).status,200);
  assert.deepEqual(await (await send('entries?product=sidebudget',undefined,cb)).json(),[]);
  assert.equal((await send('remove-entry',{product:'sidebudget',id:money[0].id},cb)).status,404);
  assert.equal((await send('remove-entry',{product:'sidebudget',id:money[0].id},ca)).status,200);
 }finally{DB.close()}
});

test('email acceptance is admin-only, same-origin and leaves public registration mode unchanged',async()=>{
 const DB=openDB(':memory:'),originalFetch=globalThis.fetch;let calls=0;
 const env={DB,SHOP_PASSWORD:secret,SHOP_AUTH_URL:'https://abcdefghijklmnopqrst.supabase.co',SHOP_AUTH_PUBLIC_KEY:'synthetic-public-key-for-tests',ASSETS:{fetch:req=>new Response(new URL(req.url).pathname)}};
 const send=(path,h={},data)=>worker.fetch(new Request(url+path,{headers:{...h,...(data?{'Content-Type':'application/json'}:{})},...(data?{method:'POST',body:JSON.stringify(data)}:{})}),env);
 const payload={email:'fixture@example.com',nickname:'Test',password:'fixture-password-123',agree:true};
 try{
  globalThis.fetch=async(target,init)=>{calls++;assert.equal(new URL(target).pathname,'/auth/v1/signup');assert.equal(JSON.parse(init.body).email,payload.email);return Response.json({id:'synthetic-unconfirmed'})};
  assert.equal((await send('/api/admin/email-check/email-register',{Origin:url},payload)).status,401);
  assert.equal((await send('/api/admin/email-check/email-register',{...headers,Origin:'https://evil.example'},payload)).status,403);
  assert.equal((await send('/api/admin/email-check/other',{...headers,Origin:url},payload)).status,405);
  assert.equal((await send('/api/customer/email-register',{Origin:url},payload)).status,503);
  assert.equal(calls,0);
  assert.match(await (await send('/admin/email-check')).text(),/登录经营工作台/);
  assert.equal((await send('/admin/email-check.js')).status,401);
  assert.equal(await (await send('/admin/email-check',headers)).text(),'/email-check.html');
  assert.equal(await (await send('/admin/email-check.js',headers)).text(),'/email-check.js');
  const r=await send('/api/admin/email-check/email-register',{...headers,Origin:url},payload);assert.equal(r.status,202);assert.equal((await r.json()).accepted,true);assert.equal(calls,1);
  const catalog=await (await send('/api/customer/catalog')).json();assert.equal(catalog.auth_mode,'legacy');assert.equal(catalog.email_auth_ready,false);
 }finally{globalThis.fetch=originalFetch;DB.close()}
});


test('SideDo task search ranks exact results before aliases and excludes unrelated entries',()=>{
 const src=readFileSync(new URL('./public/explore.js',import.meta.url),'utf8');
 const start=src.indexOf('// Task-oriented search:'),end=src.indexOf('// End task-oriented search.');
 assert.ok(start>=0&&end>start);
 const score=new Script(src.slice(start,end)+'\nsearchScore').runInNewContext({});
 const item=(title,summary='',extra='')=>({title,summary,extra});
 assert.ok(score(item('复盘'),'复盘')>score(item('实践总结'),'复盘'));
 assert.ok(score(item('客户文件交付'),'网盘')>0);
 assert.ok(score(item('成本预算'),'副业成本预算表')>0);
 assert.ok(score(item('FREE HOSTING'),'免费服务器')>0);
 assert.ok(score(item('部署教程','支持域名'),'部署 域名')>0);
 assert.equal(score(item('部署教程'),'部署 域名'),-1);
 assert.equal(score(item('AI 学习课程'),'报价'),-1);
 assert.equal(score(item('任意内容'),' '),0);
 assert.match(src,/已连接的目录暂无匹配；部分目录未完成读取/);
 new Script(src);
});
test('SideDo home goal links resolve to public content and first practice states cost and stop criteria',()=>{
 const home=readFileSync(new URL('./public/store.html',import.meta.url),'utf8');
 const notes=readFileSync(new URL('./public/insights.html',import.meta.url),'utf8');
 const section=home.match(/<section[^>]*id="task-start"[^>]*>[\s\S]*?<\/section>/)?.[0];
 assert.ok(section);
 assert.match(section,/href="\/insights\?article=intel-1#intel-1"/);
 assert.match(section,/href="\/benefits"/);
 assert.match(section,/href="\/search\?q=%E5%A4%8D%E7%9B%98"/);
 assert.match(home,/href="\/resources">查看全部资料/);
 const article=notes.match(/<article[^>]*id="intel-1"[^>]*>[\s\S]*?<\/article>/)?.[0];
 assert.ok(article);
 for(const label of ['适合谁','第一份交付物','预算边界','完成标准','继续或暂停','尚无收入验证'])assert.ok(article.includes(label),label);
});
test('SideDo guest resource intent is an exact public ID and not an automatic claim',()=>{
 const goods=readFileSync(new URL('./public/goods-store.js',import.meta.url),'utf8');
 const store=readFileSync(new URL('./public/store.js',import.meta.url),'utf8');
 const branch=goods.match(/if\(!d\.registered\)\{focus=g\.id;[\s\S]*?;return\}/)?.[0];
 assert.ok(branch);
 const id='12345678-1234-1234-1234-123456789abc';
 const context={d:{registered:false},g:{id},focus:'',filter:'new',search:{value:'old'},URL,location:{origin:'https://shop.example'},history:{replaceState(_a,_b,u){context.target=u.href}},document:{dispatchEvent(e){context.event=e}},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail}}};
 new Script('(function(){'+branch+';throw Error("unexpected fallthrough")})()').runInNewContext(context);
 assert.equal(context.focus,id);assert.equal(context.filter,'all');assert.equal(context.search.value,'');
 assert.equal(context.target,'https://shop.example/resources?kit='+id);
 assert.equal(context.event.type,'sf-login-required');assert.equal(context.event.detail.view,'goods');
 const restore=store.split('\n').find(l=>l.startsWith("if(location.pathname==='/resources'&&location.hash==='#my'"));
 assert.ok(restore);
 for(const [pathname,hash,search,expected] of [['/resources','#my','?kit='+id,'goods'],['/resources','#my','?kit=bad',null],['/account','#my','?kit='+id,null],['/resources','#goods','?kit='+id,null]]){
  const c={location:{pathname,hash,search},URLSearchParams,resumeView:null};
  new Script(restore).runInNewContext(c);assert.equal(c.resumeView,expected);
 }
 new Script(goods);new Script(store);
});

test('research agents can submit private material and benefit drafts but cannot publish or inspect the queue',async()=>{
 const DB=openDB(':memory:'),token='local-test-research-secret-1234567890',env={SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:token,DB};
 const send=(path,data,auth=token)=>worker.fetch(new Request(url+path,{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json',Origin:url},body:JSON.stringify(data)}),env);
 const get=path=>worker.fetch(new Request(url+path),env);
 const id=crypto.randomUUID(),kit=validateKit(makeKit('旅行行李')),draft={id,kit,state:'review-required',published:false};
 const benefit={id:'local-test-benefit',title:'Synthetic benefit',provider:'Fixture',summary:'Local test only',conditions:'Eligibility remains unverified',category:'cloud',source:'https://example.org/terms',claim:'https://example.org/start',expires:null,promoted:false,reviewed:false,state:'review-required',published:false,missing:['eligibility'],evidence:['https://example.org/terms']};
 try{
  assert.equal((await send('/api/research/material-draft',draft,'invalid')).status,401);
  assert.equal((await send('/api/research/material-draft',{...draft,published:true})).status,400);
  assert.equal((await send('/api/research/material-draft',draft)).status,201);
  assert.equal((await send('/api/research/material-draft',draft)).status,200);
  assert.equal((await send('/api/research/material-draft',{...draft,kit:{...kit,title:'Changed draft'}})).status,409);
  assert.equal((await DB.prepare('SELECT state FROM sf_goods WHERE id=?').bind(id).first()).state,'draft');
  for(const patch of [{reviewed:true},{promoted:true},{published:true},{source:'http://example.org'},{evidence:['javascript:alert(1)']}])assert.equal((await send('/api/research/benefit-draft',{...benefit,...patch})).status,400);
  assert.equal((await send('/api/research/benefit-draft',benefit)).status,201);
  assert.equal((await send('/api/research/benefit-draft',benefit)).status,200);
  assert.equal((await send('/api/research/benefit-draft',{...benefit,title:'Changed draft'})).status,409);
  assert.equal((await get('/api/admin/benefits/drafts')).status,401);
  assert.equal((await send('/api/research/benefits/drafts',{})).status,404);
  assert.equal((await send('/api/research/material-publish',{id})).status,404);
  assert.equal((await send('/api/admin/goods/publish',{id,original:true,quality:true,claims:true,platform:true})).status,401);
  assert.deepEqual((await (await get('/api/benefits')).json()).items,[]);
  const catalog=await (await get('/api/customer/catalog')).json();
  assert.ok(Array.isArray(catalog.goods));assert.ok(!catalog.goods.some(g=>g.id===id));
  const queue=await adminBenefits(DB,'/api/admin/benefits/drafts','GET',null,(d,status=200)=>Response.json(d,{status}));
  const row=(await queue.json()).items[0];assert.equal(row.id,benefit.id);assert.equal(row.reviewed,false);assert.equal(row.published,false);assert.deepEqual(row.missing,['eligibility']);
 }finally{DB.close()}
});

test('retired daily intelligence retains historical receipts and cannot produce new editorial from its old cron',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret,SHOP_DAILY_INTEL:'1'};
 try{
  const status=async()=>await (await worker.fetch(new Request(url+'/api/editorial/daily-status'),env)).json();
  assert.equal((await status()).enabled,false);assert.equal((await status()).schedule_utc,null);
  await DB.prepare("INSERT INTO sf_daily_intel_runs(day,state,started,finished,checked,candidates,published,detail) VALUES('2026-12-01','published',1,2,2,1,1,'[]')").run();
  await worker.scheduled({cron:'17 0 * * *',scheduledTime:Date.now()},env);
  const a=await status();assert.equal(a.mode,'archived-read-only');assert.equal(a.runs.length,1);assert.equal(a.runs[0].published,1);
  const content=await (await worker.fetch(new Request(url+'/api/editorial'),env)).json();assert.deepEqual(content.items,[]);
 }finally{DB.close()}
});
test('scheduled account maintenance prunes expired limits and sessions without old content generation',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret},now=Math.floor(Date.now()/1000);
 try{
  const {initCustomers}=await import('./customer.mjs');await initCustomers(DB);
  await DB.prepare("INSERT INTO sf_users(id,nickname,key_hash,created) VALUES('ci-user','CI fixture','ci-hash',?)").bind(now).run();
  await DB.prepare("INSERT INTO sf_sessions(token_hash,uid,expires) VALUES('expired','ci-user',?),('valid','ci-user',?)").bind(now-1,now+10000).run();
  await DB.prepare("INSERT INTO sf_limits(k,n,expires) VALUES('expired',1,?),('valid',1,?)").bind(now-172801,now+10000).run();
  await worker.scheduled({cron:'0 1 * * *',scheduledTime:now*1000},env);
  assert.deepEqual((await DB.prepare('SELECT token_hash FROM sf_sessions').all()).results.map(x=>x.token_hash),['valid']);
  assert.deepEqual((await DB.prepare('SELECT k FROM sf_limits').all()).results.map(x=>x.k),['valid']);
  assert.equal((await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sf_ai_runs'").all()).results.length,0);
 }finally{DB.close()}
});
test('unknown cron cannot invoke retired autonomous operating cycle',async()=>{
 const DB=openDB(':memory:');
 try{
  await worker.scheduled({cron:'obsolete',scheduledTime:Date.now()},{DB,SHOP_PASSWORD:secret});
  const tables=(await DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results;
  assert.equal(tables.length,0);
 }finally{DB.close()}
});

test('model agent editorial import accepts only unpublished pinned-source drafts and cannot publish',async()=>{
 const DB=openDB(':memory:'),token='local-test-agent-research-token-1234567890',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:token};
 const source='https://github.com/example/project/blob/'+'a'.repeat(40)+'/README.md';
 const draft={state:'review-required',published:false,verified_revenue:null,source,source_line:3,category:'guide',title:'原创文件整理实践指南',summary:'公开索引中的工具线索，实际需求与许可仍待核对。',action:'用三份虚构文件测试目录、版本和打开方法，记录耗时与错误。',risk:'真实许可与成本尚未核对；不承诺收入。',day:new Date().toISOString().slice(0,10)};
 const send=(payload,auth=token)=>worker.fetch(new Request(url+'/api/research/editorial-draft',{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(payload)}),env);
 try{
  assert.equal((await send(draft,'wrong')).status,401);
  for(const patch of [{published:true},{verified_revenue:123},{source:'https://example.org/readme'},{source_line:0},{state:'published'}])assert.equal((await send({...draft,...patch})).status,400);
  const accepted=await send(draft);assert.equal(accepted.status,201);
  assert.equal((await send(draft)).status,409);
  const row=await DB.prepare('SELECT * FROM sf_editorial').first();
  assert.equal(row.state,'draft');assert.match(row.source_label,/第3行/);
  assert.deepEqual((await (await worker.fetch(new Request(url+'/api/editorial'),env)).json()).items,[]);
 }finally{DB.close()}
});

import {importInbox,pullSkillInbox,validateInbox} from './skill-inbox.mjs';
test('real Skill manifest imports into three private D1-compatible queues and operator review publishes',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_INBOX:'1'};
 const now=Date.now()-86400000,day=new Date(now+8*3600000).toISOString().slice(0,10);
 const pack={"schema_version":1,"day":"2026-12-09","state":"review-required","published":false,"editorial":[{"state":"review-required","published":false,"verified_revenue":null,"category":"guide","title":"别让副业网站和定时任务悄悄停摆","summary":"GitHub 免费资源清单提供监控工具线索；Better Stack 官方将免费可观测性定位于个人项目，Healthchecks.io 的 Hobbyist 计划提供20个任务。适合已发布个人网站或定时脚本的开发者练习，不能把个人免费计划视作收费客户项目的商用许可。","action":"先用自有测试项目列出网页HTTP状态、关键内容与任务成功回执。准备正常、漏跑、失败、无回执四组虚构样例，分别记录实际判断；在获得授权的监控账号内验证通知和恢复。预计准备30–60分钟，观察至少一个任务周期；符合免费资格时新增软件成本可为0。若无法可靠区分失败或没有维护责任人，暂停投入。","risk":"四组本地样例已通过，不代表第三方监控告警已验证。账户、地区、绑卡与商业许可仍待核实；心跳地址不得公开。未验证实际购买意愿和收益。","source":"https://github.com/ripienaar/free-for-dev/blob/5296e2a37363855a9d3842467482a5670bc0c5e0/README.md"}],"benefits":[{"id":"better-stack-personal-monitoring","title":"Better Stack 个人监控练习","provider":"Better Stack","category":"software","summary":"适合自有个人测试网站的可用性监控、任务心跳与状态页练习。","conditions":"官方定价将免费可观测性定位于个人项目；Uptime 产品页列出3分钟检查。不要把个人免费计划视作商业项目许可，账号、绑卡、续费、地区及具体额度尚待核对。","source":"https://betterstack.com/pricing?region=us_east","claim":"https://betterstack.com/uptime","expires":null,"reviewed":false,"promoted":false,"state":"review-required","published":false,"missing":["实际开户、绑卡及续费条件","地区与商业使用限制","实际监控及告警"],"evidence":["https://betterstack.com/uptime","https://betterstack.com/pricing?region=us_east"]},{"id":"healthchecks-hobbyist","title":"Healthchecks.io 定时任务监控","provider":"Healthchecks.io","category":"software","summary":"用于发现定时任务是否漏跑或超时，适合验证小型自动化工作流。","conditions":"Hobbyist 免费计划支持20个任务、每任务100条日志。付费计划与免费条件以官方为准；开户绑卡、地区及具体商业适用性待核实，未测试实际告警。","source":"https://healthchecks.io/pricing/","claim":"https://healthchecks.io/","expires":null,"reviewed":false,"promoted":false,"state":"review-required","published":false,"missing":["开户及绑卡、续费条件","地区与实际商业使用条件","真实告警测试"],"evidence":["https://healthchecks.io/docs/faq/","https://healthchecks.io/about/"]}],"material":{"id":"182d342d-b2e0-4e74-a063-c39863473380","state":"review-required","published":false,"kit":{"title":"轻量网站与任务监控验收表","summary":"面向个人网站和自动化脚本维护者，用虚构样例区分成功、失败、漏跑和无回执，建立可重复验证的监控交付清单。","sections":[{"heading":"先定义监控对象","body":"只选择有权测试的个人网站和一项固定间隔的本地任务。列出预期状态、关键产物、运行间隔、宽限时间与处理责任人。已有设备且符合免费计划时，预计新增软件成本为0，准备30–60分钟，另需观察一个运行周期。"},{"heading":"可复制字段模板","body":"复制 CSV 表头：任务,间隔分钟,宽限分钟,最近回执距今分钟,回执状态,预期判断,实际判断。可另加处理人、恢复时间和证据。心跳链接属于私密凭据，不提交仓库。"},{"heading":"四组虚构样例","body":"正常：30分钟间隔、5分钟宽限、10分钟前成功；漏跑：40分钟前成功；失败：5分钟前明确失败；无回执：未知。判断顺序为无回执→未验证，失败→失败待调查，超出间隔加宽限→超时待调查，其余成功→正常。前一轮实际本地样例4/4通过。"},{"heading":"验证工具与告警","body":"参考 https://betterstack.com/pricing?region=us_east 和 https://healthchecks.io/pricing/ 。只在授权测试账号验证真实通知、时间、恢复与误报。Better Stack 个人免费计划不等于免费商用，实际账号尚未操作。"},{"heading":"验收与停止","body":"正常、失败、超时、无回执四类必须可区分，告警实际到达并可恢复，成功回执对应真实产物。免费条件不适用、无法可靠告警或没有人负责处理时暂停，不对客户保证零故障。"}],"rows":[["正常样例","30/5/10分钟，success，预期正常","本地样例通过","非线上告警"],["漏跑样例","30/5/40分钟，success，预期超时待调查","本地样例通过","非线上告警"],["失败样例","30/5/5分钟，failed，预期失败待调查","本地样例通过","非线上告警"],["无回执样例","30/5/未知，unknown，预期未验证","本地样例通过","非线上告警"],["真实验证","在授权测试账户检查通知及恢复","待完成",""],["经营复盘","记录实际成本、维护责任和需求","待完成",""]],"limitations":"原创监控验收表，仅四组本地合成样例通过。未测试第三方监控账户或真实告警，不承诺商业收益、零故障或免费商用；部署前核对价格、许可、地区、隐私及授权。"}}};
 pack.day=day;
 const raw=JSON.stringify(pack);
 const get=path=>worker.fetch(new Request(url+path),env);
 const json=(v,status=200)=>Response.json(v,{status});
 try{
  const r=await importInbox(DB,day,raw,now);
  assert.deepEqual(r,{day,state:'stored-draft',editorial:1,benefits:2,materials:1,skipped:0});
  assert.equal((await importInbox(DB,day,raw,now)).duplicate,true);
  assert.equal((await importInbox(DB,day,JSON.stringify({...pack,editorial:[]}),now)).state,'changed-after-import');
  const status=await (await get('/api/editorial/skill-status')).json();assert.equal(status.runs[0].editorial,1);
  assert.deepEqual((await (await get('/api/editorial')).json()).items,[]);
  assert.deepEqual((await (await get('/api/benefits')).json()).items,[]);
  assert.equal((await get('/api/admin/benefits/drafts')).status,401);
  const candidate=pack.benefits[0];
  const approve={id:candidate.id,decision:'approve',note:'本地测试夹具，审核字段与状态联调，不代表真实运营审核。',source_checked:true,conditions_checked:true,rights_checked:true,quality_checked:true,resolved:candidate.missing};
  assert.equal((await adminBenefits(DB,'/api/admin/benefits/drafts/review','POST',{...approve,resolved:[]},json)).status,400);
  const published=await adminBenefits(DB,'/api/admin/benefits/drafts/review','POST',approve,json);assert.equal(published.status,201);
  assert.equal((await adminBenefits(DB,'/api/admin/benefits/drafts/review','POST',approve,json)).status,409);
  assert.equal((await (await get('/api/benefits')).json()).items.length,1);
  const row=await DB.prepare('SELECT id FROM sf_editorial').first();
  const {adminEditorial}=await import('./editorial.mjs');
  assert.equal((await adminEditorial(DB,'/api/admin/editorial/publish','POST',{id:row.id,source_checked:true,claims_checked:true,rights_checked:true,quality_checked:true},json)).status,200);
  assert.equal((await (await get('/api/editorial')).json()).items.length,1);
  const {adminGoods}=await import('./goods.mjs');
  const material=await DB.prepare('SELECT id,version FROM sf_goods').first();
  assert.equal((await adminGoods(DB,'/api/admin/goods/publish','POST',{...material,original:true,quality:true,claims:true,platform:true},json)).status,200);
  assert.equal((await DB.prepare('SELECT state FROM sf_goods').first()).state,'published');
  assert.throws(()=>validateInbox({...pack,published:true},day,now));
  assert.throws(()=>validateInbox({...pack,benefits:[{...candidate,promoted:true}]},day,now));
  assert.throws(()=>validateInbox({...pack,benefits:[{...candidate,claim:'https://example.org/?ref=third-party'}]},day,now));
 }finally{DB.close()}
});
test('Skill cron retries a missing repository file and imports only fixed repository paths',async()=>{
 const DB=openDB(':memory:'),now=Date.now(),env={SHOP_SKILL_INBOX:'1'};
 try{
  let seen=[];
  const empty=async endpoint=>{seen.push(endpoint);return new Response('not found',{status:404})};
  const first=await pullSkillInbox(DB,env,now,empty);assert.equal(first.runs.length,2);assert.ok(first.runs.every(x=>x.state==='missing'));
  assert.ok(seen.every(x=>/^https:\/\/raw\.githubusercontent\.com\/yanshifengcodex-crypto\/ai-shop-factory\/main\/docs\/ops-agent\/inbox\/\d{4}-\d{2}-\d{2}\.json$/.test(x)));
  const next=await pullSkillInbox(DB,env,now,async endpoint=>Response.json({schema_version:1,day:endpoint.slice(-15,-5),state:'review-required',published:false,editorial:[],benefits:[],material:null}));
  assert.ok(next.runs.every(x=>x.state==='no-qualified-content'));
 }finally{DB.close()}
});

test('operator Skill manual sync requires authorization and same-origin confirmation',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_INBOX:'off'};
 const path='/api/admin/skill-inbox/sync';
 const send=(headers,data)=>worker.fetch(new Request(url+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)}),env);
 try{
  assert.equal((await send({Origin:url},{confirm:true})).status,401);
  assert.equal((await send({Authorization:'Bearer not-an-operator',Origin:url},{confirm:true})).status,401);
  assert.equal((await send({...headers,Origin:'https://unrelated.example'},{confirm:true})).status,403);
  assert.equal((await send({...headers,Origin:url},{confirm:false})).status,400);
  const ok=await send({...headers,Origin:url},{confirm:true});assert.equal(ok.status,200);assert.equal((await ok.json()).state,'disabled');
  assert.equal((await worker.fetch(new Request(url+path,{headers}),env)).status,405);
 }finally{DB.close()}
});
test('Skill review UI is admin-gated and source code has no automatic approval',()=>{
 const src=readFileSync(new URL('./public/benefits.js',import.meta.url),'utf8');
 new Script(src);
 const html=readFileSync(new URL('./public/benefits.html',import.meta.url),'utf8');
 for(const id of ['skillSyncNow','skillSyncStatus','skillBenefitDrafts','skillBenefitMore'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(src,/if\(admin\)\{\s*\$\('skillBenefitMore'\)/);
 assert.match(src,/form\.reportValidity\(\)/);
 assert.match(src,/payload\.resolved=resolved\.filter/);
 assert.match(src,/check\.required=true/);
});

import {RELEASE as REVIEWED_SKILL_RELEASE,applyReviewedRelease,reviewedReleaseStatus} from './reviewed-skill-release.mjs';
test('explicitly reviewed Skill release installs exactly one original article, two documented benefits and one material',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_INBOX:'1',SHOP_SKILL_RELEASE:REVIEWED_SKILL_RELEASE},now=Date.parse('2026-12-09T09:40:00Z');
 try{
  assert.equal((await applyReviewedRelease(DB,{...env,SHOP_SKILL_RELEASE:undefined},now)).state,'disabled');
  assert.equal((await applyReviewedRelease(DB,env,Date.parse('2026-12-11T09:40:00Z'))).state,'outside-review-window');
  assert.equal((await applyReviewedRelease(DB,env,now)).state,'applied');
  const receipt=await reviewedReleaseStatus(DB);assert.equal(receipt.id,REVIEWED_SKILL_RELEASE);
  const status=await (await worker.fetch(new Request(url+'/api/editorial/skill-status'),env)).json();
  assert.equal(status.runs[0].state,'stored-draft');
  assert.equal(status.runs[0].editorial,1);assert.equal(status.runs[0].benefits,2);assert.equal(status.runs[0].materials,1);
  assert.equal(status.reviewed_release.id,REVIEWED_SKILL_RELEASE);
  const article=(await (await worker.fetch(new Request(url+'/api/editorial'),env)).json()).items[0];
  assert.equal(article.title,'别让副业网站和定时任务悄悄停摆');
  assert.equal(article.source_label,'多鱼 Skill · 文档核验');
  const benefits=(await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).items;
  assert.equal(benefits.length,2);assert.ok(benefits.every(x=>!x.promoted&&x.conditions.includes('未测试')));
  const material=await DB.prepare("SELECT * FROM sf_goods WHERE id=?").bind('182d342d-b2e0-4e74-a063-c39863473380').first();assert.equal(material.state,'published');assert.equal(material.title,'轻量网站与任务监控验收表');
  const reviews=(await DB.prepare('SELECT * FROM sf_benefit_draft_reviews').all()).results;assert.equal(reviews.length,2);assert.ok(reviews.every(x=>x.note.includes('未实测')));
  await DB.prepare("UPDATE sf_editorial SET state='withdrawn' WHERE id=?").bind(article.id).run();
  await DB.prepare("UPDATE sf_benefits SET active=0 WHERE id=?").bind(benefits[0].id).run();
  await DB.prepare("UPDATE sf_goods SET state='withdrawn' WHERE id=?").bind(material.id).run();
  assert.equal((await applyReviewedRelease(DB,env,now)).state,'already-applied');
  assert.equal((await (await worker.fetch(new Request(url+'/api/editorial'),env)).json()).items.length,0);
  assert.equal((await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).items.length,1);
  assert.equal((await DB.prepare("SELECT state FROM sf_goods WHERE id=?").bind(material.id).first()).state,'withdrawn');
 }finally{DB.close()}
});
test('reviewed release never publishes an edited or rejected draft',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_SKILL_INBOX:'1',SHOP_SKILL_RELEASE:REVIEWED_SKILL_RELEASE},now=Date.parse('2026-12-09T09:40:00Z');
 try{
  const raw=readFileSync(new URL('../docs/ops-agent/inbox/2026-12-09.json',import.meta.url),'utf8');
  assert.equal((await importInbox(DB,'2026-12-09',raw,now)).state,'stored-draft');
  await DB.prepare("UPDATE sf_editorial SET summary='运营已经修改原始草稿'").run();
  assert.equal((await applyReviewedRelease(DB,env,now)).state,'blocked-edited-or-reviewed');
  assert.equal((await reviewedReleaseStatus(DB)),null);
  assert.equal((await DB.prepare("SELECT COUNT(*) AS n FROM sf_editorial WHERE state='published'").first()).n,0);
 }finally{DB.close()}
});

import {importMaterialInbox,pullMaterialInbox,validateMaterialInbox,materialRecoveryDays} from './material-inbox.mjs';
import {materialArchive} from './goods.mjs';
test('actual V1.2 material mining package records five sources, two private drafts and provenance; existing rights are not overwritten',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T10:30:00Z'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'};
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8'),pack=JSON.parse(raw);
 try{
  const j=(v,status=200)=>Response.json(v,{status});
  await adminSources(DB,'/api/admin/evolution/materials','POST',{...pack.sources[0],rights:'permission-recorded',confirm:true,evidence:'本地测试专用授权记录，不代表真实第三方许可'},j);
  const r=await importMaterialInbox(DB,pack.day,raw,now);
  assert.deepEqual(r,{day:pack.day,state:'stored-draft',sources:5,materials:2,awaiting_files:0,skipped:0});
  assert.equal((await importMaterialInbox(DB,pack.day,raw,now)).duplicate,true);
  assert.equal((await importMaterialInbox(DB,pack.day,JSON.stringify({...pack,materials:[]}),now)).state,'changed-after-import');
  const source=await DB.prepare('SELECT rights,evidence FROM sf_material_sources WHERE url=?').bind(pack.sources[0].url).first();
  assert.equal(source.rights,'permission-recorded');assert.match(source.evidence,/本地测试/);
  const status=await (await worker.fetch(new Request(url+'/api/editorial/material-status'),env)).json();
  assert.equal(status.schema_version,2);assert.equal(status.runs[0].sources,5);assert.equal(status.runs[0].materials,2);
  const get=path=>worker.fetch(new Request(url+path,{headers}),env);
  const goods=await (await get('/api/admin/goods')).json();assert.equal(goods.goods.length,2);assert.ok(goods.goods.every(g=>g.state==='draft'&&g.skill_evidence.sources.length>0));
  const cat=await (await worker.fetch(new Request(url+'/api/customer/catalog'),env)).json();
  assert.equal(cat.goods.length,0);
  assert.equal((await worker.fetch(new Request(url+'/api/admin/goods'),env)).status,401);
  assert.throws(()=>validateMaterialInbox({...pack,sources:[{...pack.sources[0],rights:'permission-recorded'}]},pack.day));
  assert.throws(()=>validateMaterialInbox({...pack,materials:[{...pack.materials[0],sources:['https://example.invalid/unregistered']}]},pack.day));
  assert.throws(()=>validateMaterialInbox({...pack,published:true},pack.day));
  assert.throws(()=>validateMaterialInbox({...pack,materials:[pack.materials[0],pack.materials[0]]},pack.day));
 }finally{DB.close()}
});
test('material file metadata remains awaiting-file and cannot pass file review without actual upload',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T10:30:00Z'),day='2026-12-09',env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'};
 // Synthetic metadata fixture: it deliberately does not claim any actual stored file.
 const source='https://example.invalid/fixture.pdf',sha256='a'.repeat(64);
 const pack={schema_version:2,day,state:'review-required',published:false,sources:[{title:'本地测试文件来源',url:source,kind:'tutorial',rights:'link-only',state:'review-required',evidence:'本地测试夹具，不代表真实资源或授权'}],materials:[],collections:[{published:false,state:'downloaded-review-required',commercial_clearance:false,sha256,title:'本地测试文件',authors:'Fixture',source,license:'Fixture only',license_url:'https://example.invalid/terms',category:'fixture',bytes:2048,pages:1}]};
 try{
  const r=await importMaterialInbox(DB,day,JSON.stringify(pack),now);
  assert.equal(r.awaiting_files,1);
  const file=await DB.prepare('SELECT state,stored FROM sf_library WHERE sha256=?').bind(sha256).first();
  assert.equal(file.state,'awaiting-file');assert.equal(file.stored,null);
  const review=await worker.fetch(new Request(url+'/api/admin/library/review',{method:'POST',headers:{...headers,Origin:url,'Content-Type':'application/json'},body:JSON.stringify({sha256,rights_checked:true,quality_checked:true,attribution_checked:true,note:'本地测试夹具，不允许未上传文件进入交付审核'})}),env);
  assert.equal(review.status,409);
  assert.throws(()=>validateMaterialInbox({...pack,collections:[{...pack.collections[0],commercial_clearance:true}]},day));
 }finally{DB.close()}
});
test('material cron checks only its fixed repository path and admin sync rejects anonymous writes',async()=>{
 const DB=openDB(':memory:'),now=Date.now(),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'};
 try{
  const seen=[];
  const r=await pullMaterialInbox(DB,env,now,async endpoint=>{seen.push(endpoint);return new Response('',{status:404})});
  assert.ok(r.runs.every(x=>x.state==='missing'));
  assert.ok(seen.every(x=>/^https:\/\/raw\.githubusercontent\.com\/yanshifengcodex-crypto\/ai-shop-factory\/main\/docs\/ops-agent\/material-inbox\/\d{4}-\d{2}-\d{2}\.json$/.test(x)));
  const anonymous=await worker.fetch(new Request(url+'/api/admin/material-inbox/sync',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:'{"confirm":true}'}),env);
  assert.equal(anonymous.status,401);
 }finally{DB.close()}
});
test('real approved kit ZIP downloads include guide, CSV, version manifest, valid ZIP headers and account access control',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret},now=Date.parse('2026-12-09T10:30:00Z');
 const pack=JSON.parse(readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8')),material=pack.materials[0];
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 try{
  await importMaterialInbox(DB,pack.day,JSON.stringify(pack),now);
  const a=await send('register',{nickname:'Synthetic ZIP owner',agree:true}),b=await send('register',{nickname:'Synthetic ZIP visitor',agree:true});
  assert.equal(a.status,201);assert.equal(b.status,201);const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0];
  const {adminGoods}=await import('./goods.mjs');const j=(v,status=200)=>Response.json(v,{status});
  assert.equal((await adminGoods(DB,'/api/admin/goods/publish','POST',{id:material.id,version:1,original:true,quality:true,claims:true,platform:true},j)).status,200);
  const payload={id:material.id,version:1,format:'zip'};
  assert.equal((await send('goods-download',payload)).status,401);
  assert.equal((await send('goods-download',payload,ca)).status,403);
  assert.equal((await send('goods-claim',{id:material.id},ca)).status,200);
  assert.equal((await send('goods-download',payload,cb)).status,403);
  const response=await send('goods-download',payload,ca);assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/zip');
  const bytes=new Uint8Array(await response.arrayBuffer()),view=new DataView(bytes.buffer),decoder=new TextDecoder(),names=[],contents={};let pos=0;
  const {crc32}=await import('node:zlib');
  while(view.getUint32(pos,true)===0x04034b50){
   const len=view.getUint16(pos+26,true),extra=view.getUint16(pos+28,true),size=view.getUint32(pos+18,true),name=decoder.decode(bytes.slice(pos+30,pos+30+len)),start=pos+30+len+extra,data=bytes.slice(start,start+size);
   assert.equal(view.getUint32(pos+14,true),crc32(data));names.push(name);contents[name]=decoder.decode(data);pos=start+size;
  }
  assert.deepEqual(names,['guide.md','actions.csv','manifest.json']);
  assert.equal(view.getUint32(pos,true),0x02014b50);assert.equal(view.getUint32(bytes.length-22,true),0x06054b50);assert.equal(view.getUint16(bytes.length-12,true),3);
  assert.ok(contents['guide.md'].includes(material.kit.title));
  assert.ok(contents['actions.csv'].includes('假设A'));
  assert.deepEqual(JSON.parse(contents['manifest.json']).files,['guide.md','actions.csv']);
  assert.equal(JSON.parse(contents['manifest.json']).version,1);
  assert.deepEqual(bytes,materialArchive(material.id,1,material.kit).zip());
 }finally{DB.close()}
});

import {collectPublisherPdf} from './publisher-pdf-pull.mjs';
test('private PDF delivery requires actual verified bytes, explicit version approval and entitlement; revocation blocks every download',async()=>{
 const DB=openDB(':memory:'),files=new Map();
 const storage={isPrivate:async()=>true,put:async(k,v)=>files.set(k,new Uint8Array(v)),head:async k=>files.has(k)?{size:files.get(k).length}:null,get:async k=>files.has(k)?{size:files.get(k).length,body:files.get(k)}:null};
 const env={DB,SHOP_PASSWORD:secret,MATERIAL_FILES:storage},enc=new TextEncoder();
 // Minimal structurally valid one-page synthetic PDF; never used in production.
 let pdf='%PDF-1.4\n%'+('synthetic review fixture '.repeat(60))+'\n',offsets=[0];
 for(const [i,obj] of ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R >>','<< /Length 0 >>\nstream\nendstream'].entries()){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const bytes=enc.encode(pdf),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const admin=(path,d,method='POST',h=headers)=>worker.fetch(new Request(url+'/api/admin/'+path,{method,headers:{...h,Origin:url,'Content-Type':method==='PUT'?'application/pdf':'application/json'},...(method==='GET'?{}:{body:method==='PUT'?d:JSON.stringify(d)})}),env);
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 const gid=crypto.randomUUID(),item={sha256,title:'Synthetic public domain test file',authors:'Synthetic fixture',source:'https://example.invalid/file',license:'Fixture only',license_url:'https://example.invalid/terms',category:'fixture',pages:1,bytes:bytes.length,state:'downloaded-review-required',commercial_clearance:false};
 const attach={gid,version:1,sha256,confirm:true,attribution:'Synthetic author and fixture license only',note:'Synthetic local test review, not a real commercial authorization'};
 const review={sha256,rights_checked:true,quality_checked:true,attribution_checked:true,note:'Synthetic local test of required review state, not a real authorization'};
 const payload={id:gid,version:1,format:'pdf'};
 try{
  assert.equal((await admin('goods/draft',{id:gid,kit:validateKit(makeKit('旅行行李'))})).status,201);
  assert.equal((await admin('library/import',{published:false,review_required:true,materials:[item]})).status,200);
  assert.equal((await admin('library/attach',attach)).status,409);
  assert.equal((await admin('library/review',review)).status,409);
  const bad=new Uint8Array(bytes);bad[30]^=1;
  assert.equal((await admin('library/file/'+sha256,bad,'PUT')).status,400);
  assert.equal((await admin('library/file/'+sha256,bytes,'PUT')).status,200);
  assert.equal((await admin('library/attach',attach)).status,409);
  assert.equal((await admin('library/review',review)).status,200);
  assert.equal((await admin('library/attach',attach,'POST',{})).status,401);
  assert.equal((await admin('library/attach',{...attach,confirm:false})).status,400);
  files.set('review/'+sha256+'.pdf',bad);
  assert.equal((await admin('library/attach',attach)).status,503);
  files.set('review/'+sha256+'.pdf',bytes);
  assert.equal((await admin('library/attach',attach)).status,201);
  assert.equal((await admin('library/attach',attach)).status,409);
  assert.equal((await (await send('catalog')).json()).goods.length,0);
  assert.equal((await admin('goods/publish',{id:gid,version:1,original:true,quality:true,claims:true,platform:true})).status,200);
  const listing=(await (await send('catalog')).json()).goods[0];assert.equal(listing.pdf.title,item.title);assert.equal(listing.pdf.attribution,attach.attribution);assert.ok(!('sha256' in listing.pdf));
  const a=await send('register',{nickname:'Synthetic PDF owner',agree:true}),b=await send('register',{nickname:'Synthetic PDF other',agree:true});
  const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await send('goods-download',payload)).status,401);
  assert.equal((await send('goods-download',payload,ca)).status,403);
  assert.equal((await send('goods-claim',{id:gid},ca)).status,200);
  assert.equal((await send('goods-download',payload,cb)).status,403);
  const got=await send('goods-download',payload,ca);assert.equal(got.status,200);assert.equal(got.headers.get('Content-Type'),'application/pdf');assert.equal(got.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(new Uint8Array(await got.arrayBuffer()),bytes);
  files.set('review/'+sha256+'.pdf',bad);
  assert.equal((await send('goods-download',payload,ca)).status,503);
  files.set('review/'+sha256+'.pdf',bytes);
  assert.equal((await admin('goods/withdraw',{id:gid,version:1,confirm:true})).status,200);
  assert.equal((await send('goods-download',payload,ca)).status,200);
  assert.equal((await admin('library/revoke',{sha256,confirm:true,note:'Synthetic rights withdrawal test with explicit confirmation'})).status,200);
  assert.equal((await send('goods-download',payload,ca)).status,404);
  const history=(await (await send('goods-versions',{id:gid},ca)).json()).versions;assert.ok(history.every(x=>!x.pdf));
  assert.equal((await admin('goods/publish',{id:gid,version:1,original:true,quality:true,claims:true,platform:true})).status,409);
  assert.equal((await send('goods-download',{id:gid,format:'zip'},ca)).status,200);
  assert.equal((await admin('library/review',review)).status,409);
 }finally{DB.close()}
});
test('publisher collection pilot fails closed on missing storage and external redirect, bounded by one attempt per day',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T10:47:00Z');
 try{
  let calls=0;
  const fetcher=async()=>{calls++;return new Response('',{status:302,headers:{Location:'https://example.invalid/unapproved.pdf'}})};
  assert.equal((await collectPublisherPdf(DB,{},now,fetcher)).state,'disabled');
  assert.equal((await collectPublisherPdf(DB,{DB,SHOP_PUBLISHER_PDF_REVIEW:'1'},now,fetcher)).state,'storage-unavailable');
  assert.equal(calls,0);
  const env={DB,SHOP_PUBLISHER_PDF_REVIEW:'1',MATERIAL_FILES:{isPrivate:async()=>true}};
  assert.equal((await collectPublisherPdf(DB,env,now,fetcher)).state,'already-attempted');
  assert.equal((await collectPublisherPdf(DB,env,now+86400000,fetcher)).state,'collection-failed');assert.equal(calls,1);
  assert.equal((await collectPublisherPdf(DB,env,now+86400000,fetcher)).state,'already-attempted');
  const row=await DB.prepare('SELECT state,stored FROM sf_library').first();assert.equal(row.state,'awaiting-file');assert.equal(row.stored,null);
 }finally{DB.close()}
});

test('reviewed cloud-drive links stay private until claim, are version-bound, expire and can stop delivery',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret},id=crypto.randomUUID();
 const admin=(path,d)=>worker.fetch(new Request(url+'/api/admin/goods/'+path,{method:'POST',headers:{...headers,Origin:url,'Content-Type':'application/json'},body:JSON.stringify(d)}),env);
 const send=(path,d,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(d===undefined?{}:{method:'POST',body:JSON.stringify(d)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 // Test-only strings: these are not actual provider links or evidence of an upload.
 const share={id,version:1,provider:'quark',url:'https://pan.quark.cn/s/synthetic-fixture',code:'TEST',sha256:'a'.repeat(64),note:'Synthetic fixture only, not a real upload or authorization',valid_until:Math.floor(Date.now()/1000)+3600,rights_checked:true,readback_checked:true,share_checked:true};
 try{
  assert.equal((await admin('draft',{id,kit:validateKit(makeKit('旅行行李'))})).status,201);
  for(const patch of [{url:'https://pan.quark.cn.example.invalid/s/test'},{url:share.url+'?token=secret'},{readback_checked:false},{valid_until:1},{version:2},{provider:'other'}])assert.ok([400,409].includes((await admin('drive-link',{...share,...patch})).status));
  assert.equal((await admin('drive-link',share)).status,201);
  assert.equal((await admin('drive-link',{...share,sha256:'b'.repeat(64)})).status,409);
  assert.equal((await admin('drive-link',{...share,provider:'baidu',url:'https://pan.baidu.com/s/synthetic-fixture',sha256:'b'.repeat(64)})).status,409);
  assert.equal((await admin('drive-link',{...share,provider:'baidu',url:'https://pan.baidu.com/s/synthetic-fixture'})).status,201);
  assert.equal((await admin('drive-link',{...share,provider:'uc',url:'https://drive.uc.cn/s/synthetic-fixture'})).status,201);
  const catalog=await send('catalog');assert.equal((await catalog.json()).goods.length,0);
  assert.equal((await admin('publish',{id,version:1,original:true,quality:true,claims:true,platform:true})).status,200);
  const publicBody=await (await send('catalog')).text();
  assert.ok(!publicBody.includes(share.url)&&!publicBody.includes('synthetic-fixture')&&!publicBody.includes('"code":"TEST"'));
  assert.equal(JSON.parse(publicBody).goods[0].drive_providers.length,3);
  const a=await send('register',{nickname:'Synthetic drive owner',agree:true}),b=await send('register',{nickname:'Synthetic drive guest',agree:true});
  const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0],request={id,version:1};
  assert.equal((await send('goods-drive',request)).status,401);
  assert.equal((await send('goods-drive',request,ca)).status,403);
  assert.equal((await send('goods-claim',{id},ca)).status,200);
  assert.equal((await send('goods-drive',request,cb)).status,403);
  const delivered=await send('goods-drive',request,ca);assert.equal(delivered.status,200);assert.equal(delivered.headers.get('Cache-Control'),'private, no-store');assert.equal((await delivered.json()).items.length,3);
  assert.equal((await send('goods-drive',{id,version:2},ca)).status,409);
  assert.equal((await admin('drive-revoke',{id,version:1,provider:'quark',confirm:true})).status,200);
  await DB.prepare("UPDATE sf_goods_drive SET valid_until=1 WHERE provider='baidu'").run();
  assert.equal((await (await send('goods-drive',request,ca)).json()).items[0].provider,'uc');
  assert.equal((await admin('drive-revoke',{id,version:1,provider:'uc',confirm:true})).status,200);
  assert.equal((await send('goods-drive',request,ca)).status,404);
  assert.equal((await send('goods-download',{id,format:'zip'},ca)).status,200);
 }finally{DB.close()}
});

test('material transport reports fixed HTTP/read/database stages, retries without publishing',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T10:30:00Z'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'};
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8');
 try{
  const check=async (fetcher,state)=>{
   const r=await pullMaterialInbox(DB,env,now,fetcher);
   assert.equal(r.runs[0].state,state);
   const status=await (await worker.fetch(new Request(url+'/api/editorial/material-status'),env)).json();
   assert.equal(status.runs[0].state,state);
  };
  await check(async()=>{throw Error('private diagnostic detail')},'source-unavailable');
  await check(async()=>new Response('untrusted response',{status:403}),'source-http-403');
  await check(async()=>new Response('rate limit',{status:429}),'source-http-429');
  await check(async()=>new Response('x',{headers:{'Content-Length':'65537'}}),'source-read-error');
  const bad={batch:DB.batch.bind(DB),prepare:sql=>{if(sql.startsWith('INSERT INTO sf_material_sources'))throw Error('private DB detail');return DB.prepare(sql)}};
  const failure=await pullMaterialInbox(bad,env,now,async endpoint=>endpoint.endsWith('2026-12-09.json')?new Response(raw):new Response(null,{status:404}));
  assert.equal(failure.runs[0].state,'db-write-failed');
  assert.equal((await DB.prepare('SELECT state FROM sf_skill_material_runs WHERE day=?').bind('2026-12-09').first()).state,'db-write-failed');
  const good=await pullMaterialInbox(DB,env,now,async endpoint=>endpoint.endsWith('2026-12-09.json')?new Response(raw):new Response(null,{status:404}));
  assert.equal(good.runs[0].state,'stored-draft');assert.equal(good.runs[0].sources,5);assert.equal(good.runs[0].materials,2);
  const catalog=await (await worker.fetch(new Request(url+'/api/customer/catalog'),env)).json();assert.equal(catalog.goods.length,0);
  const duplicate=await pullMaterialInbox(DB,env,now,async()=>new Response(null,{status:404}));
  assert.equal(duplicate.runs[0].duplicate,true);
 }finally{DB.close()}
});

test('independent material cron can run without initializing editorial or PDF collection',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T10:47:00Z');
 // Disabled transport: isolated Cron must return without touching unrelated tables or network.
 try{
  await worker.scheduled({cron:'47 0-15 * * *',scheduledTime:now},{DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'0',SHOP_SKILL_INBOX:'1'});
  const rows=(await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'sf_%'").all()).results;
  assert.equal(rows.length,0);
  const status=await (await worker.fetch(new Request(url+'/api/editorial/material-status'),{DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'})).json();
  assert.equal(status.diagnostics_revision,2);assert.equal(status.independent_schedule_utc,'47 0-15 * * *');
 }finally{DB.close()}
});

test('material transport uses only fixed official alternate on transport/5xx and preserves review gates',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T10:47:00Z'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'};
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8'),seen=[];
 try{
  const result=await pullMaterialInbox(DB,env,now,async (endpoint,options)=>{
   seen.push(endpoint);assert.equal(options.redirect,'error');
   if(endpoint.includes('2026-12-08'))return new Response(null,{status:404});
   if(endpoint.startsWith('https://raw.githubusercontent.com/'))throw Error('test transport outage');
   assert.equal(endpoint,'https://api.github.com/repos/yanshifengcodex-crypto/ai-shop-factory/contents/docs/ops-agent/material-inbox/2026-12-09.json?ref=main');
   assert.equal(options.headers.Accept,'application/vnd.github.raw+json');
   return new Response(raw);
  });
  assert.equal(result.runs[0].state,'stored-draft');
  assert.equal(result.runs[0].sources,5);assert.equal(result.runs[0].materials,2);
  assert.equal(seen.length,3);
  assert.equal((await (await worker.fetch(new Request(url+'/api/customer/catalog'),env)).json()).goods.length,0);
  const duplicate=await pullMaterialInbox(DB,env,now,async endpoint=>{assert.ok(endpoint.includes('2026-12-08'));return new Response(null,{status:404})});
  assert.equal(duplicate.runs[0].duplicate,true);
 }finally{DB.close()}
});
test('published material exposes every approved guide section and action row without login but not private attachments',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret},id=crypto.randomUUID();
 const admin=(path,data)=>worker.fetch(new Request(url+'/api/admin/goods/'+path,{method:'POST',headers:{...headers,Origin:url,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
 const kit=validateKit(makeKit('旅行行李'));
 try{
  assert.equal((await admin('draft',{id,kit})).status,201);
  assert.equal((await worker.fetch(new Request(url+'/p/'+id),env)).status,404);
  assert.equal((await admin('publish',{id,version:1,original:true,quality:true,claims:true,platform:true})).status,200);
  const page=await worker.fetch(new Request(url+'/p/'+id),env);assert.equal(page.status,200);
  const html=await page.text();assert.match(html,/完整实操指南/);
  for(const section of kit.sections){assert.ok(html.includes(section.heading));assert.ok(html.includes(section.body))}
  for(const row of kit.rows)assert.ok(html.includes(row[1]));
  assert.ok(!html.includes('前两节预览'));
  const guest=await worker.fetch(new Request(url+'/api/customer/goods-download',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({id,format:'zip'})}),env);
  assert.equal(guest.status,401);
 }finally{DB.close()}
});

test('bounded material recovery imports an older fixed manifest without publishing or replacing prior success',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-13T04:00:00Z'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'},day='2026-12-09';
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8'),seen=[];
 try{
  assert.equal(materialRecoveryDays(now).length,7);
  const r=await pullMaterialInbox(DB,env,now,async endpoint=>{seen.push(endpoint);return new Response(raw)},day);
  assert.equal(seen.length,1);assert.ok(seen[0].endsWith('/2026-12-09.json'));
  assert.equal(r.runs[0].state,'stored-draft');assert.equal(r.runs[0].sources,5);assert.equal(r.runs[0].materials,2);
  const catalog=await (await worker.fetch(new Request(url+'/api/customer/catalog'),env)).json();assert.equal(catalog.goods.length,0);
  const again=await pullMaterialInbox(DB,env,now,async()=>{throw Error('duplicate should not fetch')},day);
  assert.equal(again.runs[0].duplicate,true);
  for(const invalid of ['2026-12-06','2026-12-14','../2026-12-09','https://example.invalid/x'])await assert.rejects(()=>pullMaterialInbox(DB,env,now,async()=>{throw Error('must not fetch')},invalid),/invalid recovery day/);
  const send=(data,auth=true)=>worker.fetch(new Request(url+'/api/admin/material-inbox/sync',{method:'POST',headers:{...(auth?headers:{}),Origin:url,'Content-Type':'application/json'},body:JSON.stringify(data)}),env);
  assert.equal((await send({confirm:true,day:'../anything'})).status,400);
  assert.equal((await send({confirm:true,day},false)).status,401);
 }finally{DB.close()}
});

test('material attempt evidence distinguishes Cron, failed transport, recovery and duplicate without overwriting receipt',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T13:47:00Z'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1'},day='2026-12-09';
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8');
 const status=async()=>await (await worker.fetch(new Request(url+'/api/editorial/material-status'),env)).json();
 try{
  await pullMaterialInbox(DB,env,now,async()=>{throw Error('synthetic transport error')},day,'cron-independent');
  let d=await status();assert.equal(d.attempt_revision,1);assert.equal(d.attempts.length,1);
  assert.equal(d.attempts[0].trigger,'cron-independent');assert.equal(d.attempts[0].state,'source-unavailable');assert.equal(d.attempts[0].transport,'github-contents');assert.ok(d.attempts[0].finished>=d.attempts[0].started);assert.equal(d.runs[0].state,'source-unavailable');
  await pullMaterialInbox(DB,env,now,async()=>new Response(raw),day,'manual');
  d=await status();assert.equal(d.attempts.length,2);assert.equal(d.attempts.find(x=>x.trigger==='manual').state,'stored-draft');assert.equal(d.runs[0].materials,2);
  const accepted=d.runs[0].checked;
  await pullMaterialInbox(DB,env,now+60000,async()=>{throw Error('should not fetch')},day,'cron-independent');
  d=await status();assert.equal(d.attempts.find(x=>x.trigger==='cron-independent').state,'duplicate');assert.equal(d.runs[0].checked,accepted);assert.equal(d.runs[0].state,'stored-draft');
 }finally{DB.close()}
});

test('deployment snapshot is exact repository bytes and imports pending material without external transport',async()=>{
 const {BUNDLED_MATERIALS}=await import('./material-bundled.mjs');
 const days=Object.keys(BUNDLED_MATERIALS).sort();
 assert.ok(days.length>0&&days.length<=7);
 for(const day of days){
  assert.equal(BUNDLED_MATERIALS[day],readFileSync(new URL('../docs/ops-agent/material-inbox/'+day+'.json',import.meta.url),'utf8'));
  validateMaterialInbox(JSON.parse(BUNDLED_MATERIALS[day]),day);
 }
 const day=days.at(-1),pack=JSON.parse(BUNDLED_MATERIALS[day]),now=Date.parse(day+'T13:47:00Z');
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret,SHOP_SKILL_MATERIAL_INBOX:'1',SHOP_MATERIAL_BUNDLED_RECOVERY:'1'};
 let fetches=0;
 try{
  const result=await pullMaterialInbox(DB,env,now,async()=>{fetches++;throw Error('offline')},day,'cron-independent');
  assert.equal(fetches,0);assert.equal(result.runs[0].state,pack.sources.length+pack.materials.length+pack.collections.length?'stored-draft':'no-qualified-content');
  assert.equal(result.runs[0].sources,pack.sources.length);assert.equal(result.runs[0].materials,pack.materials.length);assert.equal(result.runs[0].awaiting_files,pack.collections.length);
  const status=await (await worker.fetch(new Request(url+'/api/editorial/material-status'),env)).json();
  assert.equal(status.bundled_recovery,true);assert.equal(status.attempts[0].transport,'deployment-bundle');
  assert.equal((await (await worker.fetch(new Request(url+'/api/customer/catalog'),env)).json()).goods.length,0);
  const retry=await pullMaterialInbox(DB,env,now,async()=>{fetches++;throw Error('offline')},day,'manual');
  assert.equal(retry.runs[0].duplicate,true);assert.equal(fetches,0);
  const future=now+86400000,nextDay=new Date(future).toISOString().slice(0,10);
  await pullMaterialInbox(DB,env,future,async()=>{fetches++;return new Response(null,{status:404})},nextDay,'cron-independent');
  assert.equal(fetches,1);
 }finally{DB.close()}
});

import {MATERIAL_RELEASE,applyReviewedMaterialRelease,reviewedMaterialReleaseStatus} from './reviewed-skill-release.mjs';
test('operator-reviewed fixed two material release corrects version and never republishes withdrawn goods',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T15:47:00Z'),day='2026-12-09',env={DB,SHOP_PASSWORD:secret,SHOP_PUBLIC_REFRESH:'1',SHOP_SKILL_MATERIAL_INBOX:'1',SHOP_REVIEWED_MATERIAL_RELEASE:MATERIAL_RELEASE};
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8'),pack=JSON.parse(raw),[a,b]=pack.materials;
 try{
  assert.equal((await applyReviewedMaterialRelease(DB,env,now)).state,'blocked-inbox');
  assert.equal((await importMaterialInbox(DB,day,raw,now)).state,'stored-draft');
  assert.equal((await applyReviewedMaterialRelease(DB,{...env,SHOP_REVIEWED_MATERIAL_RELEASE:undefined},now)).state,'disabled');
  assert.equal((await applyReviewedMaterialRelease(DB,env,Date.parse('2026-12-11T04:00:00Z'))).state,'outside-review-window');
  assert.equal((await applyReviewedMaterialRelease(DB,env,now)).state,'applied');
  const catalog=await (await worker.fetch(new Request(url+'/api/customer/catalog'),env)).json();
  assert.equal(catalog.goods.length,2);
  assert.equal(catalog.goods.find(x=>x.id===a.id).version,1);assert.equal(catalog.goods.find(x=>x.id===b.id).version,2);
  const html=await (await worker.fetch(new Request(url+'/p/'+b.id),env)).text();assert.match(html,/文件字节数相同但 SHA-256 不符/);assert.ok(!html.includes('字节相同但哈希不符'));
  assert.equal((await reviewedMaterialReleaseStatus(DB)).id,MATERIAL_RELEASE);
  await DB.prepare("UPDATE sf_goods SET state='withdrawn' WHERE id=?").bind(a.id).run();
  assert.equal((await applyReviewedMaterialRelease(DB,env,now)).state,'already-applied');
  assert.equal((await worker.fetch(new Request(url+'/p/'+a.id),env)).status,404);
 }finally{DB.close()}
});
test('fixed material release blocks on any modified original draft',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-09T15:47:00Z'),env={DB,SHOP_PUBLIC_REFRESH:'1',SHOP_SKILL_MATERIAL_INBOX:'1',SHOP_REVIEWED_MATERIAL_RELEASE:MATERIAL_RELEASE};
 const raw=readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-09.json',import.meta.url),'utf8'),[a,b]=JSON.parse(raw).materials;
 try{
  await importMaterialInbox(DB,'2026-12-09',raw,now);
  await DB.prepare("UPDATE sf_goods SET version=2 WHERE id=?").bind(b.id).run();
  assert.equal((await applyReviewedMaterialRelease(DB,env,now)).state,'blocked-edited-or-reviewed');
  assert.equal((await DB.prepare("SELECT COUNT(*) n FROM sf_goods WHERE state='published'").first()).n,0);
  assert.equal(await reviewedMaterialReleaseStatus(DB),null);
 }finally{DB.close()}
});

import {CONTENT_EXPANSION,applyContentExpansion,applyReviewedDailyExpansion} from './reviewed-skill-release.mjs';
test('fixed content expansion publishes original hypotheses and documented benefits once, never future drafts',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-10T01:00:00Z'),env={DB,SHOP_PASSWORD:secret,SHOP_PUBLIC_REFRESH:'1',SHOP_CONTENT_EXPANSION:CONTENT_EXPANSION,SHOP_SKILL_INBOX:'1',SHOP_SKILL_MATERIAL_INBOX:'1'};
 try{
  assert.equal((await applyContentExpansion(DB,{...env,SHOP_CONTENT_EXPANSION:undefined},now)).state,'disabled');
  assert.equal((await applyContentExpansion(DB,env,Date.parse('2026-12-12T01:00:00Z'))).state,'outside-review-window');
  assert.equal((await applyContentExpansion(DB,env,now)).state,'applied');
  assert.equal((await applyReviewedDailyExpansion(DB,env,now)).state,'applied');
  const editorial=(await DB.prepare("SELECT * FROM sf_editorial WHERE state='published'").all()).results;assert.equal(editorial.length,14);assert.equal(editorial.filter(x=>x.title.startsWith('【副业想法】')).length,10);
  assert.equal((await DB.prepare("SELECT COUNT(*) n FROM sf_benefits WHERE active=1 AND promoted=0").first()).n,7);
  assert.equal((await DB.prepare("SELECT COUNT(*) n FROM sf_goods WHERE state='published'").first()).n,3);
  assert.equal((await applyContentExpansion(DB,env,now)).state,'already-applied');assert.equal((await applyReviewedDailyExpansion(DB,env,now)).state,'already-applied');
  await DB.prepare("UPDATE sf_editorial SET state='withdrawn' WHERE id=?").bind(editorial[0].id).run();
  await applyContentExpansion(DB,env,now);await applyReviewedDailyExpansion(DB,env,now);
  assert.equal((await DB.prepare("SELECT state FROM sf_editorial WHERE id=?").bind(editorial[0].id).first()).state,'withdrawn');
 }finally{DB.close()}
});

// Synthetic capacity regression, never published through production research.
test('scaled daily inbox accepts fifteen editorials and five benefit drafts but not arbitrary publication',async()=>{
 const DB=openDB(':memory:'),now=Date.parse('2026-12-10T01:00:00Z'),day='2026-12-10';
 const editorial=Array.from({length:15},(_,i)=>({state:'review-required',published:false,verified_revenue:null,category:'opportunity',title:'【副业想法】合成容量测试'+i,summary:'合成测试数据，不代表真实需求或收益。',action:'只验证待审数据库容量，不执行外部操作。',risk:'合成内容，不允许发布到实际生产。',source:'https://example.org/synthetic/'+i}));
 const benefits=Array.from({length:5},(_,i)=>({id:'synthetic-offer-'+i,state:'review-required',published:false,reviewed:false,promoted:false,title:'合成测试福利'+i,provider:'Synthetic',category:'software',summary:'仅测试容量，不代表实际福利。',conditions:'没有真实资格，不可对外发布。',source:'https://example.org/pricing/'+i,claim:'https://example.org/start/'+i,expires:null,missing:['全部条件未核验'],evidence:['https://example.org/terms']}));
 const pack={schema_version:1,day,state:'review-required',published:false,editorial,benefits,material:null};
 try{
  assert.throws(()=>validateInbox({...pack,editorial:[...editorial,{...editorial[0],title:'额外第十六篇'}]},day,now));
  assert.throws(()=>validateInbox({...pack,benefits:[...benefits,{...benefits[0],id:'synthetic-extra'}]},day,now));
  assert.throws(()=>validateInbox({...pack,editorial:[{...editorial[0],published:true}]},day,now));
  assert.deepEqual(await importInbox(DB,day,JSON.stringify(pack),now),{day,state:'stored-draft',editorial:15,benefits:5,materials:0,skipped:0});
  assert.equal((await importInbox(DB,day,JSON.stringify(pack),now)).duplicate,true);
  assert.equal((await DB.prepare("SELECT COUNT(*) n FROM sf_editorial WHERE state='published'").first()).n,0);
  const env={DB,SHOP_PASSWORD:secret};
  assert.equal((await (await worker.fetch(new Request(url+'/api/editorial'),env)).json()).items.length,0);
  assert.equal((await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).items.length,0);
 }finally{DB.close()}
});

// End-to-end scoped exact-byte ingestion and separate operator approval against SQLite/D1 adapter.
test('direct content manifests import without publishing; exact snapshot operator batch publishes and records receipts',async()=>{
 const DB=openDB(':memory:'),token='test-scoped-direct-content-token-123456789',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:token};
 const day=new Date(Date.now()+8*3600000-86400000).toISOString().slice(0,10);
 const e={state:'review-required',published:false,verified_revenue:null,category:'opportunity',title:'【副业想法】合成接口测试',summary:'仅用于合成接口测试，不代表实际客户需求。',action:'仅测试数据库与审核权限，不执行外部操作。',risk:'合成数据，不得视为真实经营或收益。',source:'https://example.org/fiction'};
 const b={id:'synthetic-direct-benefit',state:'review-required',published:false,reviewed:false,promoted:false,title:'合成福利测试',provider:'Synthetic',category:'software',summary:'仅测试，不代表真实福利。',conditions:'合成条件，仅限接口测试。',source:'https://example.org/pricing',claim:'https://example.org/start',expires:null,missing:['合成条件'],evidence:['https://example.org/terms']};
 const ep={schema_version:1,day,state:'review-required',published:false,editorial:[e],benefits:[b],material:null};
 const mp=JSON.parse(readFileSync(new URL('../docs/ops-agent/material-inbox/2026-12-10.json',import.meta.url),'utf8'));mp.day=day;
 const raw=JSON.stringify(ep,null,2)+'\n',materialRaw=JSON.stringify(mp,null,2)+'\n';
 const send=(path,body,authorization='Bearer '+token)=>worker.fetch(new Request(url+path,{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json',Origin:url},body}),env);
 const adminGet=path=>worker.fetch(new Request(url+path,{headers}),env);
 const get=path=>worker.fetch(new Request(url+path),env);
 try{
  assert.equal((await send('/api/research/inbox',raw,'Bearer invalid')).status,401);
  assert.equal((await send('/api/research/inbox',JSON.stringify({...ep,published:true}))).status,400);
  let r=await send('/api/research/inbox',raw);assert.equal(r.status,200);let receipt=await r.json();assert.equal(receipt.database_verified,true);assert.equal(receipt.published,false);assert.equal(receipt.editorial,1);
  assert.equal((await (await send('/api/research/inbox',raw)).json()).duplicate,true);
  assert.equal((await send('/api/research/inbox',JSON.stringify(ep))).status,409);
  r=await send('/api/research/material-inbox',materialRaw);assert.equal(r.status,200);assert.equal((await r.json()).materials,3);
  assert.equal((await get('/api/admin/content/queue')).status,401);
  assert.equal((await send('/api/admin/content/review','{}')).status,401);
  assert.equal((await (await get('/api/editorial')).json()).items.length,0);
  assert.equal((await (await get('/api/benefits')).json()).items.length,0);
  assert.equal((await (await get('/api/customer/catalog')).json()).goods.length,0);
  const queue=await (await adminGet('/api/admin/content/queue')).json();assert.equal(queue.items.length,5);
  const make=x=>({kind:x.kind,id:x.id,snapshot:x.snapshot,note:'合成回归测试核验说明，不代表真实审核。',checks:{source:true,claims:true,rights:true,quality:true},resolved:x.data.missing||[]});
  const items=queue.items.map(make),approve=d=>send('/api/admin/content/review',JSON.stringify(d),headers.Authorization);
  assert.equal((await approve({confirm:false,items})).status,400);
  assert.equal((await approve({confirm:true,items:[{...items[0],checks:{source:true}}]})).status,400);
  const benefit=items.find(x=>x.kind==='benefit');
  assert.equal((await (await approve({confirm:true,items:[{...benefit,resolved:[]}]})).json()).published,0);
  const ed=items.find(x=>x.kind==='editorial');
  assert.equal((await (await approve({confirm:true,items:[{...ed,snapshot:'0'.repeat(64)}]})).json()).published,0);
  const result=await (await approve({confirm:true,items})).json();assert.equal(result.published,5);assert.equal(result.results.every(x=>x.review_id&&x.public_id),true);
  assert.equal((await (await get('/api/editorial')).json()).items.length,1);
  assert.equal((await (await get('/api/benefits')).json()).items.length,1);
  assert.equal((await (await get('/api/customer/catalog')).json()).goods.length,3);
  const after=await (await adminGet('/api/admin/content/queue')).json();assert.equal(after.items.length,0);assert.equal(after.receipts.length,5);
  assert.equal((await (await approve({confirm:true,items})).json()).published,0);
 }finally{DB.close()}
});

import {contentOIDC,AUDIENCE,autonomousPublicationOIDC,PUBLICATION_AUDIENCE} from './content-oidc.mjs';
test('OIDC draft-only identity verifies signature and exact immutable repository/workflow claims',async()=>{
 const now=1796865000;
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',pair.publicKey);jwk.kid='ci-key';jwk.alg='RS256';
 const fake=async url=>{assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');return Response.json({keys:[jwk]})};
 const base={iss:'https://token.actions.githubusercontent.com',aud:AUDIENCE,repository:'yanshifengcodex-crypto/ai-shop-factory',repository_id:'1485292968',repository_owner_id:'362168734',ref:'refs/heads/main',workflow_ref:'yanshifengcodex-crypto/ai-shop-factory/.github/workflows/sidedo-content-sync.yml@refs/heads/main',runner_environment:'github-hosted',event_name:'push',iat:now,nbf:now,exp:now+300,jti:'test-jti',sub:'test-sub'};
 const b64=x=>Buffer.from(x).toString('base64url');
 async function sign(patch={},header={}){const h=b64(JSON.stringify({alg:'RS256',kid:'ci-key',...header})),p=b64(JSON.stringify({...base,...patch})),sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(h+'.'+p));return h+'.'+p+'.'+b64(sig)}
 const req=token=>new Request(url+'/api/research/inbox',{headers:{Authorization:'Bearer '+token}});
 const good=await sign();assert.equal(await contentOIDC(req(good),fake,now),true);
 const reviewReq=token=>new Request(url+'/api/review/experience/auto',{method:'POST',headers:{Authorization:'Bearer '+token}});
 const pubClaims={aud:PUBLICATION_AUDIENCE,workflow_ref:'yanshifengcodex-crypto/ai-shop-factory/.github/workflows/sidedo-reviewed-release.yml@refs/heads/main'};
 const pub=await sign(pubClaims);
 assert.equal(await autonomousPublicationOIDC(reviewReq(pub),fake,now),true);
 assert.equal(await autonomousPublicationOIDC(reviewReq(good),fake,now),false);
 assert.equal(await contentOIDC(req(pub),fake,now),false);
 assert.equal(await autonomousPublicationOIDC(req(pub),fake,now),false);
 assert.equal(await autonomousPublicationOIDC(reviewReq(await sign({aud:PUBLICATION_AUDIENCE})),fake,now),false);
 assert.equal(await autonomousPublicationOIDC(reviewReq(await sign({...pubClaims,ref:'refs/heads/other'})),fake,now),false);
 const stages=[];assert.equal(await contentOIDC(req(good),async()=>{throw Error('network')},now,x=>stages.push(x)),false);assert.deepEqual(stages,['jwks-transport-fetch']);
 let requests=[];const slash=async(u,o)=>{requests.push(u);assert.equal(o.redirect,'manual');return requests.length===1?new Response(null,{status:302,headers:{Location:'/.well-known/jwks/'}}):Response.json({keys:[jwk]})};
 assert.equal(await contentOIDC(req(good),slash,now),true);assert.deepEqual(requests,['https://token.actions.githubusercontent.com/.well-known/jwks','https://token.actions.githubusercontent.com/.well-known/jwks/']);
 for(const location of ['https://other.example/.well-known/jwks','http://token.actions.githubusercontent.com/.well-known/jwks/','/.well-known/jwks/?x=1','/different']){
  let calls=0;assert.equal(await contentOIDC(req(good),async()=>{calls++;return new Response(null,{status:302,headers:{Location:location}})},now),false);assert.equal(calls,1);
 }
 let loops=0;assert.equal(await contentOIDC(req(good),async()=>{loops++;return new Response(null,{status:302,headers:{Location:'/.well-known/jwks/'}})},now),false);assert.equal(loops,2);
 let reads=0;const rotating=async()=>Response.json({keys:++reads===1?[]:[{...jwk,x5c:['ignored-metadata']}]});assert.equal(await contentOIDC(req(good),rotating,now),true);assert.equal(reads,2);
 for(const patch of [{aud:'wrong'},{repository_id:'1'},{repository_owner_id:'2'},{ref:'refs/heads/other'},{workflow_ref:'wrong'},{event_name:'pull_request'},{runner_environment:'self-hosted'},{exp:now},{iat:now+500}])assert.equal(await contentOIDC(req(await sign(patch)),fake,now),false);
 assert.equal(await contentOIDC(req(await sign({}, {alg:'none'})),fake,now),false);
 const parts=good.split('.');parts[2]=b64('not a signature');assert.equal(await contentOIDC(req(parts.join('.')),fake,now),false);
 const DB=openDB(':memory:');
 try{const env={DB,SHOP_PASSWORD:secret,SHOP_CONTENT_OIDC:'1'};for(const path of ['/api/research/feedback','/api/research/material-draft','/api/admin/content/review'])assert.equal((await worker.fetch(new Request(url+path,{method:'POST',headers:{Authorization:'Bearer '+good,'Content-Type':'application/json',Origin:url},body:'{}'}),env)).status,401)}finally{DB.close()}
});

test('editorial backup only uses fixed official GitHub Contents on transport outage',async()=>{
 const DB=openDB(':memory:'),now=Date.now(),env={SHOP_SKILL_INBOX:'1'},seen=[];
 try{
  const result=await pullSkillInbox(DB,env,now,async (endpoint,options)=>{
   seen.push(endpoint);assert.equal(options.redirect,'error');
   if(endpoint.startsWith('https://raw.githubusercontent.com/'))throw Error('synthetic outage');
   assert.match(endpoint,/^https:\/\/api\.github\.com\/repos\/yanshifengcodex-crypto\/ai-shop-factory\/contents\/docs\/ops-agent\/inbox\/\d{4}-\d{2}-\d{2}\.json\?ref=main$/);
   const day=endpoint.match(/(\d{4}-\d{2}-\d{2})\.json/)[1];
   return Response.json({schema_version:1,day,state:'review-required',published:false,editorial:[],benefits:[],material:null});
  });
  assert.equal(seen.length,4);assert.ok(result.runs.every(x=>x.state==='no-qualified-content'));
 }finally{DB.close()}
 const db2=openDB(':memory:');let count=0;
 try{const r=await pullSkillInbox(db2,env,now,async endpoint=>{count++;assert.ok(endpoint.startsWith('https://raw.githubusercontent.com/'));return new Response(null,{status:403})});assert.equal(count,2);assert.ok(r.runs.every(x=>x.state==='source-unavailable'))}finally{db2.close()}
});

test('independent reviewer scoped release rejects research identity, mismatched bytes and stale rows',async()=>{
 const DB=openDB(':memory:'),research='test-research-only-token-1234567890',reviewer='test-independent-review-token-1234567890';
 const env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW:'1',SHOP_INDEPENDENT_REVIEW_TOKEN:reviewer};
 const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const e={state:'review-required',published:false,verified_revenue:null,category:'guide',title:'合成独立审核测试',summary:'只用于测试数据库审核，不是真实经营内容。',action:'执行本地合成测试并检查公开接口读回。',risk:'不代表真实客户需求或收益。',source:'https://example.org/review-test'};
 const pack={schema_version:1,day,state:'review-required',published:false,editorial:[e],benefits:[],material:null};
 const raw=JSON.stringify(pack);
 const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
 const review={schema_version:1,track:'editorial',day,reviewer_role:'independent-reviewer',manifest_sha256:await digest(raw),published:false,items:[{kind:'editorial',index:0,item_sha256:await digest(JSON.stringify(Object.fromEntries(Object.entries(e).sort(([a],[b])=>a<b?-1:a>b?1:0)))),decision:'recommend-approve',note:'独立合成测试说明，非实际来源审核。',checks:{source:true,claims:true,rights:true,quality:true},evidence:[{url:e.source,finding:'合成来源核验仅验证接口行为。',checked_day:day}],unresolved:[]}]};
 const send=(path,body,token)=>worker.fetch(new Request(url+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body}),env);
 const call=(m=raw,v=review,t=reviewer)=>send('/api/review/content',JSON.stringify({manifest:m,review:v}),t);
 try{
  const shared={...env};delete shared.SHOP_INDEPENDENT_REVIEW_TOKEN;
  const sharedCall=(e,t)=>worker.fetch(new Request(url+'/api/review/content',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({manifest:raw,review})}),e);
  assert.equal((await sharedCall({...shared,SHOP_INDEPENDENT_REVIEW:'0'},research)).status,401);
  assert.equal((await sharedCall({...shared,SHOP_INDEPENDENT_REVIEW_TOKEN:'short'},research)).status,401);
  assert.equal((await sharedCall(shared,reviewer)).status,401);
  assert.equal((await sharedCall({...shared,SHOP_PASSWORD:research},research)).status,401);
  assert.equal((await sharedCall(shared,research)).status,409);
  assert.equal((await (await worker.fetch(new Request(url+'/health'),shared)).json()).independent_review_enabled,true);
  assert.equal((await call(raw,review,research)).status,401);
  assert.equal((await send('/api/research/inbox',raw,reviewer)).status,401);
  assert.equal((await call()).status,409);
  assert.equal((await send('/api/research/inbox',raw,research)).status,200);
  assert.equal((await call(raw+' ')).status,400);
  assert.equal((await call(raw,{...review,items:[]})).status,400);
  const x=review.items[0];
  assert.equal((await call(raw,{...review,items:[{...x,checks:{...x.checks,rights:false}}]})).status,400);
  assert.equal((await call(raw,{...review,items:[{...x,decision:'hold'}]})).status,200);
  await DB.prepare("UPDATE sf_editorial SET summary='changed'").run();
  assert.equal((await (await call()).json()).published,0);
  await DB.prepare("UPDATE sf_editorial SET summary=?").bind(e.summary).run();
  const result=await (await call()).json();assert.equal(result.published,1);assert.equal(result.public_readback_verified,false);
  assert.equal((await (await worker.fetch(new Request(url+'/api/editorial'),env)).json()).items.length,1);
  const replay=await (await call()).json();assert.equal(replay.published,0);assert.equal(replay.results[0].state,'already-published');assert.equal(replay.results[0].review_id,result.results[0].review_id);
  const different=await (await call(raw,{...review,items:[{...x,note:'不同审核说明，不允许冒用旧凭证。'}]})).json();assert.equal(different.results[0].state,'stale-or-ineligible');
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_content_review_receipts').first()).n,1);
  const detail={sections:[1,2,3].map(i=>({heading:'合成章节 '+i,body:'仅用于本地合成回归测试，非真实业务资料。'.repeat(10)})),related_kits:[]};
  const extra={...pack,batch_id:'extra-1',editorial:[{...e,title:'真实补充批次接口合成回归',detail}]},extraRaw=JSON.stringify(extra);
  const extraReview={...review,batch_id:'extra-1',manifest_sha256:await digest(extraRaw),items:[{...x,item_sha256:await digest((function stable(v){return Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v)})(extra.editorial[0]))}]};
  const extraIngest=await (await send('/api/research/inbox',extraRaw,research)).json();assert.equal(extraIngest.state,'stored-draft');assert.equal(extraIngest.duplicate,false);
  assert.equal((await (await send('/api/research/inbox',extraRaw,research)).json()).duplicate,true);
  assert.equal((await send('/api/research/inbox',extraRaw+' ',research)).status,409);
  const extraResult=await (await call(extraRaw,extraReview)).json();assert.equal(extraResult.published,1);
  const reading=await (await worker.fetch(new Request(url+'/api/editorial/detail/'+extraResult.results[0].public_id),env)).json();assert.deepEqual(reading.detail.sections,detail.sections);assert.deepEqual(reading.attachments,[]);
  assert.equal((await (await worker.fetch(new Request(url+'/api/editorial'),env)).json()).items.length,2);

 }finally{DB.close()}
});

test('independent benefit release requires official exact evidence and no unresolved conditions',async()=>{
 const DB=openDB(':memory:'),research='test-research-benefits-token-1234567890',reviewer='test-review-benefits-token-1234567890';
 const env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW:'1',SHOP_INDEPENDENT_REVIEW_TOKEN:reviewer};
 const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const b={id:'synthetic-official-benefit',state:'review-required',published:false,reviewed:false,promoted:false,title:'合成官方福利测试',provider:'Synthetic',category:'software',summary:'仅用于本地审核接口验证。',conditions:'仅供合成回归，无真实福利。',source:'https://example.org/pricing',claim:'https://example.org/start',expires:null,missing:[],evidence:['https://example.org/terms']};
 const pending={...b,id:'synthetic-pending-benefit',title:'合成待核验福利',missing:['真实资格待核验']};
 const pack={schema_version:1,day,state:'review-required',published:false,editorial:[],benefits:[b,pending],material:null};
 const raw=JSON.stringify(pack),dig=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
 const rows=await Promise.all(pack.benefits.map(async (v,index)=>({kind:'benefit',index,item_sha256:await dig(JSON.stringify(Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)))),decision:'recommend-approve',note:'合成独立审核测试，不代表真实经营。',checks:{source:true,claims:true,rights:true,quality:true},evidence:[v.source,v.claim,...v.evidence].map(url=>({url,finding:'本地合成测试用核验依据。',checked_day:day})),unresolved:[]})));
 const review={schema_version:1,track:'editorial',day,reviewer_role:'independent-reviewer',manifest_sha256:await dig(raw),published:false,items:rows};
 const send=(path,body,token)=>worker.fetch(new Request(url+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body}),env);
 try{
  assert.equal((await send('/api/research/inbox',raw,research)).status,200);
  const incomplete={...review,items:[{...rows[0],evidence:rows[0].evidence.slice(0,1)},rows[1]]};
  const blocked=await (await send('/api/review/content',JSON.stringify({manifest:raw,review:incomplete}),reviewer)).json();assert.equal(blocked.published,0);
  const ok=await (await send('/api/review/content',JSON.stringify({manifest:raw,review}),reviewer)).json();assert.equal(ok.published,1);assert.equal(ok.results[1].state,'special-review-required');
  const pub=await (await worker.fetch(new Request(url+'/api/benefits'),env)).json();assert.equal(pub.items.length,1);assert.equal(pub.items[0].promoted,0);
 }finally{DB.close()}
});

test('general editorial quality supports four categories and rejects incomplete roles or repeated paragraphs',async()=>{
 const {validateEditorialQuality,editorialQualityChecks}=await import('./editorial.mjs');
 const groups={guide:['context','steps','example','verification'],opportunity:['context','customer','offer','validation'],case:['context','process','evidence','lesson'],resource:['context','contents','usage','verification']};
 for(const [category,roles] of Object.entries(groups)){
  const detail={version:2,sections:roles.map(role=>({heading:'Synthetic '+role,role,body:('Synthetic role '+role+' test; not real content. ').repeat(6)})),related_kits:[],attachment_notes:[]};
  const review={editorial_quality:Object.fromEntries(editorialQualityChecks.map(k=>[k,true]))};
  assert.equal(validateEditorialQuality({category,detail},review).sections.length,4);
  assert.throws(()=>validateEditorialQuality({category,detail:{...detail,sections:detail.sections.map((x,i)=>i?x:{...x,role:'risk'})}},review));
  assert.throws(()=>validateEditorialQuality({category,detail:{...detail,sections:detail.sections.map(x=>({...x,body:detail.sections[0].body}))}},review));
  assert.throws(()=>validateEditorialQuality({category,detail},{editorial_quality:{...review.editorial_quality,title_match:false}}));
 }
});

test('production quality cutoff protects new daily and supplemental editorial archives, not history or empty days',async()=>{
 const {enforceEditorialQualityVersion}=await import('./skill-inbox.mjs');
 const old={editorial:[{title:'old'}]};
 assert.doesNotThrow(()=>enforceEditorialQualityVersion(old,'2026-12-10',true));
 assert.throws(()=>enforceEditorialQualityVersion(old,'2026-12-11',true));
 assert.doesNotThrow(()=>enforceEditorialQualityVersion({...old,content_quality_version:2},'2026-12-11',true));
 assert.doesNotThrow(()=>enforceEditorialQualityVersion({editorial:[]},'2026-12-11',true));
});

test('generic editorial revision retains original ID, blocks stale and unreviewed edits, supports exact replay',async()=>{
 const DB=openDB(':memory:'),research='test-research-token-for-content-1234567890',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW:'1'};
 try{
  const {initEditorial}=await import('./editorial.mjs');await initEditorial(DB);
  const id='abcdefab-1234-4123-8123-abcdefabcdef',source='https://example.org/guide',day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  await DB.prepare("INSERT INTO sf_editorial VALUES(?,?,?,?,?,?,?,?,?,'published',?,?)").bind(id,'guide','Synthetic revision test','Original summary','Original action','Original risk',source,'Test source',day,1,1).run();
  const get=async()=> (await worker.fetch(new Request(url+'/api/editorial/detail/'+id),env)).json();
  const base=await get();
  const detail={version:2,sections:['context','steps','example','verification'].map(role=>({role,heading:'Synthetic '+role,body:('Synthetic '+role+' local test content, not an actual user article. ').repeat(5).trim()})),related_kits:[],attachment_notes:[]};
  const revision=JSON.stringify({schema_version:1,state:'review-required',published:false,id,day,base_version:0,base_sha:base.revision_base,reason:'Synthetic local regression test',detail});
  const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
  const review={schema_version:1,reviewer_role:'independent-reviewer',decision:'recommend-approve',published:false,day,revision_sha256:await digest(revision),note:'Synthetic local review regression',unresolved:[],checks:{source:true,claims:true,rights:true,quality:true},editorial_quality:{title_match:true,reader_value:true,actionability:true,evidence_boundary:true,attachment_fit:true},evidence:[{url:source,checked_day:day,finding:'Synthetic local evidence fixture'}]};
  const send=(raw=revision,v=review,token=research)=>worker.fetch(new Request(url+'/api/review/editorial-revision',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({revision:raw,review:v})}),env);
  assert.equal((await send(revision,review,'wrong')).status,401);
  assert.equal((await send(revision,{...review,editorial_quality:{...review.editorial_quality,title_match:false}})).status,400);
  const result=await (await send()).json();assert.equal(result.newly_updated,1);
  const after=await get();assert.equal(after.article.id,id);assert.equal(after.article.title,'Synthetic revision test');assert.equal(after.revision_version,1);assert.deepEqual(after.detail.sections,detail.sections);
  assert.equal((await (await send()).json()).state,'already-applied');
  const stale=JSON.stringify({...JSON.parse(revision),reason:'Different synthetic revision'});
  assert.equal((await send(stale,{...review,revision_sha256:await digest(stale)})).status,409);
  await DB.prepare("UPDATE sf_editorial SET state='withdrawn' WHERE id=?").bind(id).run();
  assert.equal((await worker.fetch(new Request(url+'/api/editorial/detail/'+id),env)).status,404);
 }finally{DB.close()}
});

test('editorial assessment demands readable expression and actual text excerpts, not just boolean approval',async()=>{
 const {validateEditorialAssessment,editorialAssessmentKeys}=await import('./editorial.mjs');
 const detail={sections:[{body:'A concrete synthetic excerpt for local test purposes.'}]};
 const dims=Object.fromEntries(editorialAssessmentKeys.map(k=>[k,{score:4,excerpt:'concrete synthetic excerpt',finding:'Local synthetic test checks dimension '+k}]));
 const review={editorial_assessment:{version:1,dimensions:dims,improvement:'Replace the synthetic fixture with genuine evidence.'}};
 assert.equal(validateEditorialAssessment(detail,review),24);
 dims.readability.score=2;assert.throws(()=>validateEditorialAssessment(detail,review));
 dims.readability.score=4;dims.expression.excerpt='not found';assert.throws(()=>validateEditorialAssessment(detail,review));
});

test('resource assessment checks actual published material and benefit text, rejects missing billing or examples',async()=>{
 const {validateResourceAssessment,editorialAssessmentKeys}=await import('./editorial.mjs');
 const body='Synthetic local assessment evidence for regression only.';
 const review=keys=>({resource_quality:Object.fromEntries(keys.map(k=>[k,true])),editorial_assessment:{version:1,dimensions:Object.fromEntries(editorialAssessmentKeys.map(k=>[k,{score:4,excerpt:body,finding:'Distinct synthetic regression dimension '+k}])),improvement:'Local fixture; replace with actual reviewed evidence.'}});
 const material={kit:{summary:body,sections:[0,1,2,3].map(i=>({heading:String(i),body:(body+' '+i+' ').repeat(4)})),rows:[0,1,2,3].map(i=>['phase',String(i),'pending','fixture']),limitations:'Synthetic only'}};
 const mr=review(['usable_example','task_specific','acceptance','rights_delivery']);
 assert.equal(validateResourceAssessment('material',material,mr),24);
 mr.resource_quality.usable_example=false;assert.throws(()=>validateResourceAssessment('material',material,mr));
 const benefit={summary:body,conditions:['领取步骤','适用资格','免费范围','绑卡与续费','超额费用','期限与地区'].map(x=>x+'：'+body).join('\n'),missing:[],promoted:false};
 const br=review(['eligibility','claim_steps','billing','expiry_region','official_entry']);
 assert.equal(validateResourceAssessment('benefit',benefit,br),24);
 benefit.conditions=benefit.conditions.replace('绑卡与续费：','');assert.throws(()=>validateResourceAssessment('benefit',benefit,br));
});

test('public kit readback returns exact reviewed body, never drafts, private metadata or withdrawn content',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 try{
  const {initGoods}=await import('./goods.mjs');await initGoods(DB);
  const id='11111111-1111-4111-8111-111111111111',kit={title:'Synthetic fixture',summary:'Local test summary',sections:[0,1,2,3].map(i=>({heading:'section '+i,body:'Local test body text '+i})),rows:[0,1,2,3].map(i=>['phase','action '+i,'pending','']),limitations:'Synthetic test only'};
  await DB.prepare("INSERT INTO sf_goods SELECT ?,?,?,?,'template','draft',1,?,?,?,NULL").bind(id,'fixture',kit.title,kit.summary,JSON.stringify({...kit,private_marker:'not public'}),'fixture',1).run();
  const get=()=>worker.fetch(new Request(url+'/api/materials/detail/'+id),env);
  assert.equal((await get()).status,404);
  await DB.prepare("UPDATE sf_goods SET state='published',published=1 WHERE id=?").bind(id).run();
  const response=await get();assert.equal(response.status,200);assert.deepEqual(await response.json(),{id,version:1,kit});
  await DB.prepare("UPDATE sf_goods SET state='withdrawn' WHERE id=?").bind(id).run();assert.equal((await get()).status,404);
 }finally{DB.close()}
});

test('supplemental material and benefit batches preserve exact independent receipts without replacing daily archives',async()=>{
 const DB=openDB(':memory:'),research='test-research-token-for-supplements-123456',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW:'1'};
 const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const source='https://example.org/docs',kit={title:'Synthetic supplemental kit',summary:'Local test only',sections:[0,1,2,3].map(i=>({heading:'Section '+i,body:'Local regression only '+i})),rows:[0,1,2,3].map(i=>['stage','action '+i,'pending','']),limitations:'Local test only'};
 const material={id:'12345678-1234-4234-8234-123456789abc',kind:'original-kit',state:'review-required',published:false,sources:[source],kit};
 const src={title:'Synthetic source',url:source,kind:'tutorial',rights:'link-only',state:'review-required',evidence:'Local regression fixture only.'};
 const b={id:'synthetic-supplement-benefit',title:'Synthetic benefit',provider:'Test',summary:'Local test benefit only',conditions:'Local synthetic test conditions',category:'software',source,claim:'https://example.org/start',expires:null,state:'review-required',published:false,reviewed:false,promoted:false,missing:[],evidence:[source]};
 const packs=[{track:'material',path:'/api/research/material-inbox',pack:{schema_version:2,day,batch_id:'material-1',state:'review-required',published:false,materials:[material],sources:[src],collections:[]},kind:'material',item:material},{track:'editorial',path:'/api/research/inbox',pack:{schema_version:1,day,batch_id:'benefit-1',state:'review-required',published:false,editorial:[],benefits:[b],material:null},kind:'benefit',item:b}];
 const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
 const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
 const send=(path,body)=>worker.fetch(new Request(url+path,{method:'POST',headers:{Authorization:'Bearer '+research,'Content-Type':'application/json'},body}),env);
 try{for(const x of packs){
  const raw=JSON.stringify(x.pack);const ingest=await (await send(x.path,raw)).json();assert.equal(ingest.state,'stored-draft');assert.equal(ingest.duplicate,false);
  assert.equal((await (await send(x.path,raw)).json()).duplicate,true);assert.equal((await send(x.path,raw+' ')).status,409);
  const row={kind:x.kind,index:0,item_sha256:await sha(stable(x.item)),decision:'recommend-approve',note:'Local synthetic evidence reviewed only',checks:{source:true,claims:true,rights:true,quality:true},evidence:(x.kind==='benefit'?[source,b.claim]:[source]).map(url=>({url,finding:'Synthetic local regression only',checked_day:day})),unresolved:[]};
  const rows=x.kind==='material'?[row,{...row,kind:'source',item_sha256:await sha(stable(src)),decision:'hold'}]:[row];
  const review={schema_version:1,day,batch_id:x.pack.batch_id,track:x.track,manifest_sha256:await sha(raw),reviewer_role:'independent-reviewer',published:false,items:rows};
  const released=await (await send('/api/review/content',JSON.stringify({manifest:raw,review}))).json();assert.equal(released.published,1);
  assert.equal((await (await send('/api/review/content',JSON.stringify({manifest:raw,review}))).json()).results[0].state,'already-published');
 }}finally{DB.close()}
});

for (const batch of ['material-1','material-2']) test(`supplemental kit ${batch} passes account claim and all original attachment formats in isolated D1`,async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret};
 const pack=JSON.parse(readFileSync(new URL(`../docs/ops-agent/supplemental/2026-12-10/${batch}/manifest.json`,import.meta.url),'utf8')),m=pack.materials[0],kit=validateKit(m.kit);
 const send=(path,data,cookie)=>worker.fetch(new Request(url+'/api/customer/'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data)}),headers:{Origin:url,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})}}),env);
 try{
  await initV2Goods(DB);
  await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(m.id,'isolated-real-kit',kit.title,kit.summary,'manual',JSON.stringify(kit),'Isolated copy of real published kit',1796860800,1796860800).run();
  const a=await send('register',{nickname:'Isolated kit reader',agree:true}),b=await send('register',{nickname:'Isolated second reader',agree:true});
  assert.equal(a.status,201);assert.equal(b.status,201);
  const ca=a.headers.get('Set-Cookie').split(';')[0],cb=b.headers.get('Set-Cookie').split(';')[0],payload={id:m.id,version:1};
  for(const format of ['md','csv','zip']){assert.equal((await send('goods-download',{...payload,format})).status,401);assert.equal((await send('goods-download',{...payload,format},ca)).status,403)}
  assert.equal((await send('goods-claim',{id:m.id},ca)).status,200);
  assert.equal((await send('goods-claim',{id:m.id},ca)).status,200);
  assert.deepEqual((await (await send('goods-download',payload,ca)).json()).kit,kit);
  const archive=materialArchive(m.id,1,kit);
  for(const [format,type,expected] of [['md','text/plain; charset=utf-8',new TextEncoder().encode(archive.guide)],['csv','text/csv; charset=utf-8',new TextEncoder().encode(archive.csv)],['zip','application/zip',archive.zip()]]){
   const res=await send('goods-download',{...payload,format},ca);
   assert.equal(res.status,200);assert.equal(res.headers.get('Content-Type'),type);assert.equal(res.headers.get('Cache-Control'),'private, no-store');
   assert.deepEqual(new Uint8Array(await res.arrayBuffer()),expected);
   assert.equal((await send('goods-download',{...payload,format},cb)).status,403);
  }
  assert.equal((await send('goods-download',{...payload,version:999,format:'zip'},ca)).status,404);
  assert.equal((await send('goods-drive',payload,ca)).status,404);
  const history=(await (await send('library-history',undefined,ca)).json()).items;
  assert.equal(history.length,1);assert.equal(history[0].version,1);
  assert.deepEqual((await (await send('library-history',undefined,cb)).json()).items,[]);
  const zip=archive.zip(),sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',zip)),x=>x.toString(16).padStart(2,'0')).join('');
  console.log('REAL KIT ISOLATED DELIVERY '+JSON.stringify({id:m.id,version:1,formats:['md','csv','zip'],zip_bytes:zip.length,zip_sha256:sha,isolated:true,production_customer:false,external_drive:false}));
 }finally{DB.close()}
});

test('public project route serves on-site project analysis without a database',async()=>{
 const expected=readFileSync(new URL('./public/source-links.html',import.meta.url),'utf8');
 const env={ASSETS:{fetch(req){
  assert.equal(new URL(req.url).pathname,'/source-links.html');
  return new Response(expected);
 }}};
 const res=await worker.fetch(new Request(url+'/source-links'),env);
 assert.equal(res.status,200);
 const body=await res.text();
 assert.match(body,/<h1>副业库<\/h1>/);
 assert.match(body,/id="handbookDirectory"/);
 assert.equal((body.match(/<nav\b/g)||[]).length,1);
 assert.match(body,/<h2>项目案例<\/h2>/);
 assert.match(body,/<h2>可试做方向<\/h2>/);
 assert.equal((body.match(/<article class="sf-reading-section"/g)||[]).length,5);
 assert.doesNotMatch(body,/source-link-catalog\.json/);
});

test('Freebie Radar synchronizes complete public pages and preserves a good snapshot on error', async()=>{
 const {syncRadar,RADAR_ORIGIN,radarStatus}=await import('./freebie-radar.mjs');
 const {initBenefits}=await import('./benefits.mjs');
 const DB=openDB(':memory:'),tick=1796912800;
 const env={DB,SHOP_RADAR_BENEFITS:'1'};
 const make=id=>({id,title:'福利 '+id,summary:'说明',url:'https://example.com/item/'+id,
  kind:'freebie',obtain:'conditional',category:'ai',status:'active',
  first_seen_at:new Date((tick-id)*1000).toISOString(),expires_at:null});
 try{
  await initBenefits(DB);
  await DB.prepare("INSERT INTO sf_benefits VALUES('0a000000-0000-4000-8000-000000000000','旧福利','其他','旧','旧','other','https://example.com','https://example.com',0,NULL,?,1)").bind(tick).run();
  const request=async (url)=>{
   const offset=Number(url.searchParams.get('offset'));
   assert.equal(url.origin,new URL(RADAR_ORIGIN).origin);
   assert.equal(url.searchParams.get('obtain'),'free,conditional');
   return Response.json({offset,limit:100,total:2460,items:Array.from({length:100},(_,i)=>make(offset+i+1))});
  };
  const obsolete='0b000000-0000-4000-8000-000000000000';
  await DB.prepare("INSERT INTO sf_benefits VALUES(?,'旧Radar福利','Radar','旧','旧','other',?,'https://example.com',0,NULL,?,1)").bind(obsolete,RADAR_ORIGIN,tick).run();
  assert.equal((await syncRadar(DB,async()=>new Response('blocked',{status:429}),tick-900)).state,'failed');
  assert.ok(await DB.prepare('SELECT id FROM sf_benefits WHERE id=?').bind(obsolete).first());
  assert.equal((await radarStatus(DB)).reset_completed,0);
  assert.deepEqual(await syncRadar(DB,request,tick),{state:'synced',reported:2460,fetched:200,imported:200});
  const reset=await radarStatus(DB);
  assert.equal(reset.reset_completed,tick);assert.equal(reset.reset_removed,1);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_radar_arrivals').first()).n,200);
  assert.equal(await DB.prepare('SELECT id FROM sf_benefits WHERE id=?').bind(obsolete).first(),null);
  assert.ok(await DB.prepare("SELECT id FROM sf_benefits WHERE id='0a000000-0000-4000-8000-000000000000'").first());

  const catalog=await (await worker.fetch(new Request(url+'/api/benefits'),env)).json();
  assert.equal(catalog.items.length,200);
  assert.ok(catalog.items.every(item=>item.source===RADAR_ORIGIN));
  const id=catalog.items[0].id;
  const old=await (await worker.fetch(new Request(url+'/api/benefits?id=0a000000-0000-4000-8000-000000000000'),env)).json();
  assert.deepEqual(old.items,[]);
  const failed=await syncRadar(DB,async url=>url.searchParams.get('offset')==='100'?new Response('rate limit',{status:429}):request(url),tick+86400);
  assert.equal(failed.state,'failed');
  assert.equal((await radarStatus(DB)).synced,tick);
  assert.equal((await (await worker.fetch(new Request(url+'/api/benefits'),env)).json()).items[0].id,id);
  const nextWindow=await syncRadar(DB,async url=>{
   const offset=Number(url.searchParams.get('offset'));
   return Response.json({offset,limit:100,total:2460,items:Array.from({length:100},(_,i)=>make(200+offset+i+1))});
  },tick+2*86400);
  assert.equal(nextWindow.imported,200);
  const accumulated=await radarStatus(DB);
  assert.equal(accumulated.stored,400);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_radar_arrivals').first()).n,400);
  assert.equal(accumulated.reset_completed,tick);
  assert.equal(accumulated.reset_removed,1);
  assert.equal(accumulated.coverage,'partial-window');
  assert.equal((await (await worker.fetch(new Request(url+'/api/benefits?id='+id),env)).json()).items.length,1);
  const later=await syncRadar(DB,async()=>Response.json({offset:0,limit:100,total:1,items:[make(1)]}),tick+3*86400);
  assert.equal(later.imported,1);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_radar_arrivals').first()).n,400);
  const after=await (await worker.fetch(new Request(url+'/api/benefits'),env)).json();
  assert.equal(after.items.length,1);
  assert.equal(after.items[0].id,id);
 }finally{DB.close()}
});


test('Freebie Radar hourly gate respects the retry throttle',async()=>{
 const {radarDue}=await import('./freebie-radar.mjs');
 const ts=s=>Date.parse(s)/1000;
 const prev=ts('2026-12-10T00:17:00Z'),next=ts('2026-12-11T00:17:00Z');
 assert.equal(radarDue({synced:prev,attempt:prev},prev+3599),false);
 assert.equal(radarDue({synced:prev,attempt:prev},next),true);
 assert.equal(radarDue({synced:prev,attempt:next},next+899),false);
 assert.equal(radarDue({synced:prev,attempt:next},next+900),true);
 assert.equal(radarDue({synced:next,attempt:next},next+3600),true);
 assert.equal(radarDue({synced:0,attempt:0},next),true);
});


test('Authorized Radar backfill validates complete count and preserves current item versions',async()=>{
 const {prepareRadarBackfill}=await import('./radar-backfill.mjs');
 const {RADAR_ORIGIN}=await import('./freebie-radar.mjs');
 const tick=1796912800;
 const item={id:1,title:"福利's",summary:'说明',url:'https://example.com/a',kind:'freebie',obtain:'free',category:'ai',status:'active',first_seen_at:new Date((tick-100)*1000).toISOString(),expires_at:null};
 const snapshot={source:RADAR_ORIGIN,total:1,exported_at:new Date(tick*1000).toISOString(),items:[item]};
 const result=await prepareRadarBackfill(snapshot,tick);
 assert.equal(result.eligible,1);
 assert.match(result.sql,/福利''s/);
 assert.match(result.sql,/ON CONFLICT\(id\) DO NOTHING/);
 await assert.rejects(prepareRadarBackfill({...snapshot,total:2},tick));
 await assert.rejects(prepareRadarBackfill({...snapshot,total:2,items:[item,item]},tick));
});


test('Radar fetch diagnostics distinguish upstream HTTP, network and invalid payload failures',async()=>{
 const {readRadarCatalog}=await import('./freebie-radar.mjs');
 await assert.rejects(readRadarCatalog(async()=>new Response('blocked',{status:429})),/upstream-http-429/);
 await assert.rejects(readRadarCatalog(async()=>{throw new TypeError('network')}),/upstream-network-failed/);
 await assert.rejects(readRadarCatalog(async()=>new Response('<html>not JSON</html>')),/upstream-invalid-json/);
 await assert.rejects(readRadarCatalog(async()=>new Response(null,{status:302,headers:{Location:'https://example.com'}})),/upstream-http-302/);
});


test('Radar discovery filters cover the whole catalog and return accurate totals',async()=>{
 const {publicBenefits,initBenefits}=await import('./benefits.mjs');
 const {RADAR_ORIGIN,convertRadarItem}=await import('./freebie-radar.mjs');
 const DB=openDB(':memory:'),tick=Date.parse('2026-12-10T12:00:00Z')/1000;
 const response=async(opts={},offset=0,category='',query='')=>(await publicBenefits(DB,(x,s=200)=>Response.json(x,{status:s}),tick,offset,null,query,category,RADAR_ORIGIN,opts)).json();
 try{
  await initBenefits(DB);
  for(let i=1;i<=30;i++){
   const b=await convertRadarItem({id:i,title:'资源 '+i,summary:'测试',url:'https://example.com/'+i,kind:'freebie',obtain:i%2?'free':'conditional',category:i%2?'ai':'software',tags:i%2?['AI','API']:['dev'],status:'active',first_seen_at:new Date((tick-(i<=10?100:86400))*1000).toISOString(),expires_at:i<=4?new Date((tick+i*86400)*1000).toISOString():null},tick);
   await DB.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)').bind(b.id,b.title,b.provider,b.summary,b.conditions,b.category,b.source,b.claim,b.promoted,b.expires,b.reviewed).run();
  }
  const first=await response({limit:24});assert.equal(first.total,30);assert.equal(first.items.length,24);assert.equal(first.next_offset,24);
  const second=await response({limit:24},24);assert.equal(second.items.length,6);assert.equal(second.next_offset,null);
  assert.equal((await response({kind:'free'})).total,15);
  assert.equal((await response({kind:'conditional'})).total,15);
  assert.equal((await response({period:'today'})).total,10);
  assert.equal((await response({period:'recent'})).total,30);
  const expiry=await response({period:'expiring'});assert.equal(expiry.total,4);assert.ok(expiry.items.every((x,i,a)=>i===0||a[i-1].expires<=x.expires));
  assert.equal((await response({kind:'free',period:'today'},0,'ai')).total,5);
  assert.equal((await response({kind:'invalid'})).error,'筛选参数无效');
  const {recordBenefitClick}=await import('./benefits.mjs');
  assert.equal((await response({sort:'popular'})).total,0);
  const rows=(await response()).items;
  const one=rows[0].id,two=rows[1].id,old=rows[2].id;
  const json=(x,s=200)=>Response.json(x,{status:s});
  await recordBenefitClick(DB,{id:one},json,tick);
  await recordBenefitClick(DB,{id:two},json,tick);
  await recordBenefitClick(DB,{id:two},json,tick);
  await recordBenefitClick(DB,{id:old},json,tick-8*86400);
  const ranked=await response({sort:'popular'});
  assert.equal(ranked.total,2);
  assert.deepEqual(ranked.items.map(x=>[x.id,x.clicks_7d]),[[two,2],[one,1]]);
  assert.equal((await response({sort:'invalid'})).error,'筛选参数无效');
  assert.equal((await response({channel:'ai'})).total,15);
  assert.equal((await response({channel:'side'})).total,15);
  assert.equal((await response({tag:'API'})).total,15);
  assert.equal((await response({tag:'AP'})).total,0);
  assert.equal((await response({channel:'side',tag:'API'})).total,0);
  const far=second.items[0].id,missing='00000000-0000-4000-8000-000000000000';
  const lookup=await response({ids:[one,far,missing,one].join(',')});
  assert.deepEqual(new Set(lookup.items.map(x=>x.id)),new Set([one,far]));
  assert.deepEqual(lookup.unavailable,[missing]);
  assert.equal((await response({ids:'invalid'})).error,'资源编号列表无效');
  assert.equal((await response({ids:Array(41).fill(one).join(',')})).error,'资源编号列表无效');
  await DB.prepare('UPDATE sf_benefits SET active=0 WHERE id=?').bind(far).run();
  assert.deepEqual((await response({ids:far})).unavailable,[far]);
 }finally{DB.close()}
});


test('Radar claim entrances distinguish platform pages from reference links',()=>import('./freebie-radar.mjs').then(({radarClaimEntrance})=>{
 const original='https://github.com/example/freebies';
 const official='https://store.epicgames.com/en-US/p/example-game';
 assert.deepEqual(radarClaimEntrance({summary:'官方领取地址：'+official},original),{url:official,mode:'platform'});
 assert.deepEqual(radarClaimEntrance({},official),{url:official,mode:'reference'});
 assert.deepEqual(radarClaimEntrance({summary:'领取链接：https://example.org/redeem'},original),{url:'https://example.org/redeem',mode:'platform'});
 assert.deepEqual(radarClaimEntrance({summary:'参考 '+official},original),{url:original,mode:'reference'});
 assert.deepEqual(radarClaimEntrance({summary:'领取链接：http://example.org/redeem'},original),{url:original,mode:'reference'});
 assert.deepEqual(radarClaimEntrance({summary:'领取链接：'+official+'\n领取链接：https://store.steampowered.com/app/1234'},original),{url:original,mode:'reference'});
 assert.deepEqual(radarClaimEntrance({summary:'领取链接：'+official+'?token=private'},original),{url:original,mode:'reference'});
}));

test('Handbook retains historical excerpt-only rows and metadata without legacy network transport',async()=>{
 const {initHandbook,publicHandbook,parseHandbookChapter,handbookStatus}=await import('./handbook.mjs');
 const DB=openDB(':memory:'),tick=1796947200,sha='a'.repeat(40);
 try{
  const md='# AI 图文工具\n\n整理图文素材。\n- **痛点**：重复整理素材\n### 模拟实战\n每月收入999999元';
  const parsed=parseHandbookChapter(md,'ch0001.md');
  assert.equal(parsed.category,'content');
  assert.equal(parsed.title,'AI 图文工具');
  assert.ok(!JSON.stringify(parsed).includes('999999'));
  assert.equal(parseHandbookChapter('# 论文代写','ch0002.md'),null);
  await initHandbook(DB);
  await DB.prepare("INSERT INTO sf_handbook_index(name,sha,read_sha,active,discovered,read_at,title,summary,audience,risk,category,url) VALUES(?,?,?,1,?,?,?,?,?,?,?,?)").bind('ch0001.md',sha,sha,tick,tick,parsed.title,parsed.summary,parsed.audience,parsed.risk,parsed.category,parsed.url).run();
  await DB.prepare('INSERT INTO sf_handbook_sections VALUES(?,?,?)').bind('ch0001.md',sha,JSON.stringify(parsed.sections)).run();
  await DB.prepare("INSERT INTO sf_handbook_transport VALUES(1,'jsdelivr')").run();
  const d=await publicHandbook(DB,new URLSearchParams({id:'ch0001.md'}));
  assert.equal(d.items.length,1);assert.deepEqual(d.items[0].sections,parsed.sections);
  const st=await handbookStatus(DB);assert.equal(st.transport,'jsdelivr');assert.equal(st.available,1);assert.equal(st.full_articles,0);assert.equal(st.schedule_utc,null);
 }finally{DB.close()}
});
test('Handbook public catalog does not expose a write endpoint',async()=>{const DB=openDB(':memory:');try{const r=await worker.fetch(new Request(url+'/api/handbook/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),{DB,SHOP_HANDBOOK:'1'});assert.ok(r.status>=400)}finally{DB.close()}});

test('Whole Handbook archive preserves eligible original Markdown and license, deduplicates and retains last good data',async()=>{
 const {syncHandbookArchive,handbookStatus,publicHandbook}=await import('./handbook.mjs');
 const {ARCHIVE_URL}=await import('./handbook-archive.mjs');
 const {gzipSync}=await import('node:zlib');
 const DB=openDB(':memory:'),tick=1796950800,md='# AI 图文创作\n\n原始内容 **重点**\n\n### 模拟实战\n假设收入 999999 元。\n';
 const license='Apache License\nVersion 2.0\n';
 const tar=(rows)=>{const parts=[];for(const [name,body] of rows){const bytes=Buffer.from(body),h=Buffer.alloc(512);h.write('ai-money-maker-handbook-main/'+name,0,100,'utf8');h.write('0000644\0',100);h.write('0000000\0',108);h.write('0000000\0',116);h.write(bytes.length.toString(8).padStart(11,'0')+'\0',124);h.write('00000000000\0',136);h.fill(32,148,156);h[156]=48;h.write('ustar\0',257);h.write(h.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148);parts.push(h,bytes,Buffer.alloc((512-bytes.length%512)%512))}return gzipSync(Buffer.concat([...parts,Buffer.alloc(1024)]))};
 const payload=tar([['LICENSE',license],['程序员的副业赚钱宝典/ch0001.md',md],['程序员的副业赚钱宝典/ch0002.md','# 论文代写\n不合格']]);
 const fetcher=async u=>{assert.equal(u,ARCHIVE_URL);return new Response(payload)};
 try{
  const first=await syncHandbookArchive(DB,fetcher,tick);assert.equal(first.state,'synced');assert.equal(first.indexed,2);assert.equal(first.imported,1);
  const s=await handbookStatus(DB);assert.equal(s.full_articles,1);assert.equal(s.transport,'archive');
  const detail=await publicHandbook(DB,new URLSearchParams({id:'ch0001.md'}));assert.equal(detail.items[0].markdown,md);
  const fullSearch=await publicHandbook(DB,new URLSearchParams({q:'999999'}));assert.equal(fullSearch.total,1);assert.equal(fullSearch.items[0].name,'ch0001.md');assert.ok(!Object.hasOwn(fullSearch.items[0],'markdown'));
  const saved=await publicHandbook(DB,new URLSearchParams({ids:'ch0001.md,ch9999.md'}));assert.equal(saved.total,1);
  assert.equal((await publicHandbook(DB,new URLSearchParams({ids:''}))).total,0);
  assert.equal(await publicHandbook(DB,new URLSearchParams({ids:'invalid'})),null);
  assert.equal(await publicHandbook(DB,new URLSearchParams({sort:'invalid'})),null);
  assert.ok(fullSearch.categories.some(x=>x.category==='content'&&x.count===1));
  assert.equal((await publicHandbook(DB,new URLSearchParams({license:'1'}))).license,license);
  assert.equal((await publicHandbook(DB,new URLSearchParams({id:'ch0002.md'}))).items.length,0);
  assert.equal((await syncHandbookArchive(DB,fetcher,tick+3600)).imported,0);
  const receipts=(await handbookStatus(DB)).receipts;assert.equal(receipts.length,2);assert.equal(receipts[0].changed,0);assert.equal(receipts[1].changed,1);assert.equal(receipts[0].eligible,1);assert.equal(receipts[0].removed,0);
  assert.equal((await syncHandbookArchive(DB,async()=>new Response('rate limited',{status:429}),tick+7200)).error,'archive-http-429');
  assert.equal((await handbookStatus(DB)).full_articles,1);
 }finally{DB.close()}
});

test('Handbook guest assets are served without authentication',async()=>{for(const path of ['/handbook.js','/handbook.css']){const env={ASSETS:{fetch(req){assert.equal(new URL(req.url).pathname,path);return new Response('public asset')}}};const r=await worker.fetch(new Request(url+path),env);assert.equal(r.status,200);assert.equal(await r.text(),'public asset')}});

test('Archived Awesome index preserves original metadata, licensing, filtering and historical failures',async()=>{
 const {awesomeStatus,publicAwesome}=await import('./awesome.mjs');
 const db=openDB(':memory:'),tick=1796976000;
 try{
  await awesomeStatus(db);
  const id='a'.repeat(32),other='b'.repeat(32);
  const insert=async(source,id,title,url,summary,category)=>db.prepare('INSERT INTO sf_awesome_items VALUES(?,?,?,?,?,?,?,?)').bind(source,id,title,url,summary,'Learning resources',category,'Original archived fixture').run();
  await insert('genai',id,'Course','https://example.org/course','An original description.','ai');
  await insert('root',other,'Python','https://github.com/vinta/awesome-python','Learn Python.','code');
  await db.prepare("INSERT INTO sf_awesome_state(source,attempt,synced,count,changed,error,license,digest) VALUES(?,?,?,?,?,?,?,?)").bind('genai',tick,tick-3600,1,0,'awesome-http-429','CC0 1.0 Universal','historical').run();
  await db.prepare("INSERT INTO sf_awesome_state(source,attempt,synced,count,changed,error,license,digest) VALUES(?,?,?,?,?,?,?,?)").bind('root',tick,tick,1,0,'','CC0 1.0 Universal','historical').run();
  const st=await awesomeStatus(db);assert.equal(st.total,2);assert.equal(st.interval_seconds,null);assert.equal(st.sources.find(s=>s.id==='genai').error,'awesome-http-429');
  const d=await publicAwesome(db,new URLSearchParams({source:'genai',q:'original'}));assert.equal(d.total,1);assert.equal(d.items[0].summary,'An original description.');
  assert.equal((await publicAwesome(db,new URLSearchParams({ids:id}))).total,1);assert.equal((await publicAwesome(db,new URLSearchParams({ids:''}))).total,0);
  assert.equal((await publicAwesome(db,new URLSearchParams({category:'code'}))).total,1);assert.equal(await publicAwesome(db,new URLSearchParams({category:'invalid'})),null);
  assert.match((await publicAwesome(db,new URLSearchParams({source:'genai',license:'1'}))).license,/CC0/);
  assert.equal((await awesomeStatus(db)).total,2);
 }finally{db.close()}
});

test('retired Awesome UI assets return 404 and archived index has no unauthenticated write endpoint',async()=>{for(const path of ['/awesome.js','/awesome.css']){const r=await worker.fetch(new Request(url+path),{ASSETS:{fetch(){throw Error('retired asset')}}});assert.equal(r.status,404);assert.equal(r.headers.get('Location'),null)}const r=await worker.fetch(new Request(url+'/api/awesome/sync',{method:'POST',body:'{}'}),{});assert.ok(r.status>=400)});

test('Learning manifest update backfills reviewed templates immediately, keeps prior documents, and respects hourly and HTTP limits',async()=>{
 const {SOURCES,learnStatus,learnDue,syncLearn,publicLearn}=await import('./learn-sources.mjs');
 const {gzipSync}=await import('node:zlib');
 const db=openDB(':memory:'),tick=1796988000,source=SOURCES[0],doc=source.docs[0],offer="# 一页服务说明（填空）\n\n- **服务名称：** [准确说明结果，避免万能AI]\n- **目标客户：** [行业/岗位/规模/具体阶段]\n- **客户正在碰到的问题：** [现场事实或匿名访谈来源]\n- **我交付：** [交付物A文件格式、B文件格式、C使用说明]\n- **输入材料：** [客户需要提供且有权使用的内容]\n- **交付时间：** [自资料齐备/确认付款日起X工作日]\n- **验收条件：** [客观可验证的最低标准]\n- **修改次数：** [按原需求X轮；变更另报价]\n- **不包含：** [播放量、录取、投流回报、商业结果等不保证项]\n- **试单价格：** [待确定，不标行业均价]\n- **付款节点：** [双方确认]\n- **数据授权与删除：** [明确范围、期限、方式]\n- **样稿链接：** [公开授权或虚构演示，清楚标识]\n- **失败退路：** [按约定修改、暂停、退款或转人工]\n";
 function pack(files){const parts=[];for(const [name,body] of Object.entries(files)){const bytes=Buffer.from(body),h=Buffer.alloc(512);h.write(source.repo.split('/')[1]+'-main/'+name,0,100);h.write('0000644\0',100);h.write('0000000\0',108);h.write('0000000\0',116);h.write(bytes.length.toString(8).padStart(11,'0')+'\0',124);h.write('00000000000\0',136);h.fill(32,148,156);h[156]=48;h.write('ustar\0',257);h.write(h.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148);parts.push(h,bytes,Buffer.alloc((512-bytes.length%512)%512))}return gzipSync(Buffer.concat([...parts,Buffer.alloc(1024)]))}
 try{await learnStatus(db);
 await db.prepare('INSERT INTO sf_learn_source_state(source,attempt,synced,count) VALUES(?,?,?,?)').bind(source.id,tick-10,tick-10,1).run();
 for(const other of SOURCES.slice(1))await db.prepare("INSERT INTO sf_learn_source_state(source,attempt,error) VALUES(?,?,'http-429')").bind(other.id,tick-10).run();
 await db.prepare('INSERT INTO sf_learn_documents VALUES(?,?,?,?,?,?)').bind(doc[2],source.id,doc[1],'previous approved body','CC BY 4.0',tick-10).run();
 let before=await learnStatus(db);assert.equal(before.total,1);assert.equal(before.templates,0);assert.ok(learnDue(before,tick));assert.equal(before.sources[0].manifest_current,false);
 let hits=0;const fetcher=async u=>{hits++;assert.match(u,/one-person-ai-income-guide/);return new Response(pack({'LICENSE':'MIT License','LICENSE-CONTENT.md':'CC BY 4.0','templates/offer.md':offer}))};
 const result=await syncLearn(db,fetcher,tick);assert.equal(result.source,source.id);assert.equal(hits,1);
 let after=await learnStatus(db);assert.equal(after.total,1);assert.equal(after.templates,1);assert.equal(after.sources[0].expected_templates,17);assert.equal(after.sources[0].manifest_current,true);
 const d=await publicLearn(db);assert.equal(d.lessons[0].markdown,'previous approved body');assert.equal(d.lessons[0].templates[0].text,offer);
 const publicRequest=async query=>worker.fetch(new Request(url+'/api/learn'+query),{DB:db,SHOP_AWESOME:'1'});
 const compact=await(await publicRequest('?view=cards')).json();
 assert.deepEqual(compact.lessons,[{id:doc[2],category:doc[3],title:doc[4],summary:doc[5]}]);
 const detail=await(await publicRequest('?id='+doc[2])).json();
 assert.equal(detail.lessons.length,1);
 assert.equal(detail.lessons[0].markdown,'previous approved body');
 assert.equal(detail.lessons[0].templates[0].text,offer);
 assert.deepEqual((await(await publicRequest('?id=unknown')).json()).lessons,[]);
 assert.equal((await publicRequest('?id=%2Fprivate')).status,400);

 // Other sources may rotate, but no source gets a repeated request inside its lock.
 assert.equal(await syncLearn(db,async()=>{throw Error('must not fetch')},tick+2),null);
 // Simulate a changed allowlist signature, preserving a rate-limited source's backoff.
 await db.prepare("UPDATE sf_learn_source_state_v2 SET manifest='old-plan' WHERE source=?").bind(source.id).run();
 const migrated=await syncLearn(db,fetcher,tick+3);assert.equal(migrated.source,source.id);assert.equal(hits,2);assert.equal((await learnStatus(db)).templates,1);
 await db.prepare("UPDATE sf_learn_source_state_v2 SET manifest='old-plan',error='http-429' WHERE source=?").bind(source.id).run();assert.equal(await syncLearn(db,async()=>{throw Error('must honor 429')},tick+4),null);
 }finally{db.close()}
});

test('ChatGPT Radar request validates slots, fixed target, authorization and first-success cutover',async()=>{
 const {requestCollection,collectionStatus,validateCollectionRequest,pullCollectionRequest,COLLECTION_REQUEST_URL,COLLECTION_INTERVAL}=await import('./chatgpt-collection.mjs');
 const DB=openDB(':memory:');const now=Math.floor(Date.now()/1000),d={schema_version:1,target:'radar',requested_at:now,slot:Math.floor(now/COLLECTION_INTERVAL)};
 const item={id:123,title:'Test benefit',summary:'Test only',url:'https://example.com/benefit',kind:'freebie',obtain:'free',category:'ai',status:'active',first_seen_at:new Date(now*1000).toISOString()};
 let calls=0;
 const upstream=async u=>{calls++;assert.equal(new URL(u).hostname,'radar.zichuanlan.top');return Response.json({offset:0,limit:100,total:1,items:[item]})};
 try{
  assert.equal(validateCollectionRequest({...d,target:'other'},now),false);
  assert.equal(validateCollectionRequest({...d,requested_at:now-50000},now),false);
  assert.equal(validateCollectionRequest({...d,url:'https://evil.example'},now),false);
  assert.equal((await requestCollection(DB,{...d,slot:d.slot+1},now,upstream)).state,'invalid-request');
  assert.equal(calls,0);
  const env={DB,SHOP_RADAR_BENEFITS:'1',SHOP_RESEARCH_TOKEN:'test-research-secret-1234567890123456'};
  assert.equal((await worker.fetch(new Request(url+'/api/research/radar-refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),env)).status,401);
  assert.equal((await collectionStatus(DB)).activated,false);
  const bad=await requestCollection(DB,d,now,async()=>new Response('rate limited',{status:429}));
  assert.equal(bad.state,'failed');assert.equal((await collectionStatus(DB)).activated,false);
  const later=now+COLLECTION_INTERVAL,d2={...d,requested_at:later,slot:Math.floor(later/COLLECTION_INTERVAL)};
  const success=await pullCollectionRequest(DB,later,async u=>String(u)===COLLECTION_REQUEST_URL?Response.json(d2):upstream(u));
  assert.equal(success.state,'synced');assert.equal(success.imported,1);assert.equal(success.activated,true);
  assert.equal((await requestCollection(DB,d2,later,upstream)).state,'duplicate');assert.equal(calls,1);
  const receipt=await (await worker.fetch(new Request(url+'/api/benefits/sync-status'),env)).json();
  assert.equal(receipt.collection_mode,'chatgpt-request');assert.equal(receipt.chatgpt_collection.slot,d2.slot);assert.equal(receipt.schedule_utc,null);
 }finally{DB.close()}
});

test('ChatGPT v2 catalog command uses independent fixed targets and preserves failed source fallback',async()=>{
 const {requestCatalogs,catalogStatus,CATALOG_TARGETS,COLLECTION_INTERVAL:unused}=await import('./chatgpt-catalogs.mjs');
 const {COLLECTION_INTERVAL}=await import('./chatgpt-collection.mjs');
 const db=openDB(':memory:'),now=Math.floor(Date.now()/1000),d={schema_version:2,target:'catalogs',requested_at:now,slot:Math.floor(now/COLLECTION_INTERVAL)},flags={radar:false,handbook:true,learn:true};
 const calls=[];const run=async(db,target)=>{calls.push(target);return target==='learn:virtual-product'?{state:'failed',error:'http-429'}:{state:'synced',count:2,pending:0}};
 try{
  assert.equal((await requestCatalogs(db,{...d,target:'https://example.com'},now,fetch,flags,run)).state,'invalid-request');
  assert.equal((await requestCatalogs(db,{...d,url:'https://example.com'},now,fetch,flags,run)).state,'invalid-request');
  const env={DB:db,SHOP_HANDBOOK:'1',SHOP_AWESOME:'1',SHOP_RESEARCH_TOKEN:'test-research-secret-1234567890123456'};
  assert.equal((await worker.fetch(new Request(url+'/api/research/catalog-refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),env)).status,401);
  for(let i=0;i<5;i++)assert.equal((await requestCatalogs(db,d,now,fetch,flags,run)).state,'progress');
  const done=await requestCatalogs(db,d,now,fetch,flags,run);assert.equal(done.state,'failed');assert.deepEqual(calls,CATALOG_TARGETS.filter(x=>x!=='radar'));
  let status=await catalogStatus(db,flags);assert.equal(status.activated.handbook,true);assert.equal(status.activated.learn,false);assert.equal(status.targets.find(x=>x.target==='learn:virtual-product').activated,false);
  assert.equal((await requestCatalogs(db,d,now,fetch,flags,run)).state,'failed');assert.equal(calls.length,5);
  const later=now+COLLECTION_INTERVAL,d2={...d,requested_at:later,slot:Math.floor(later/COLLECTION_INTERVAL)};
  for(let i=0;i<5;i++)await requestCatalogs(db,d2,later,fetch,flags,async()=>({state:'synced',count:2,pending:1,changed_requires_review:true}));
  status=await (await worker.fetch(new Request(url+'/api/collection/status'),env)).json();assert.equal(status.revision,2);assert.equal(status.activated.learn,true);assert.equal(status.targets.find(x=>x.target==='learn:virtual-product').detail.changed_requires_review,true);
 }finally{db.close()}
});

test('ChatGPT only collection: public reads and an empty instruction poll never fetch legacy sources',async()=>{
 const {COLLECTION_REQUEST_URL}=await import('./chatgpt-collection.mjs');
 const DB=openDB(':memory:'),previousFetch=globalThis.fetch,hits=[],deferred=[];
 const env={DB,SHOP_RADAR_BENEFITS:'1',SHOP_HANDBOOK:'1',SHOP_AWESOME:'1'};
 globalThis.fetch=async u=>{hits.push(String(u));assert.equal(String(u),COLLECTION_REQUEST_URL);return new Response('',{status:404})};
 try{
  for(const path of ['/api/benefits','/api/handbook','/api/learn','/api/awesome']){
   const r=await worker.fetch(new Request(url+path),env,{waitUntil(p){deferred.push(p)}});assert.equal(r.status,200,path);
  }
  assert.equal(deferred.length,0);assert.equal(hits.length,0);
  const status=await (await worker.fetch(new Request(url+'/api/collection/status'),env)).json();
  assert.equal(status.collection_mode,'chatgpt-only');assert.equal(status.legacy_autonomous_enabled,false);
  assert.ok(status.targets.every(t=>t.state==='not-requested'&&!t.activated));
  const health=await (await worker.fetch(new Request(url+'/health'),env)).json();assert.equal(health.legacy_catalog_autonomous_enabled,false);
  const radar=await (await worker.fetch(new Request(url+'/api/benefits/sync-status'),env)).json();assert.equal(radar.schedule_utc,null);assert.equal(radar.legacy_autonomous_enabled,false);
  const handbook=await (await worker.fetch(new Request(url+'/api/handbook/status'),env)).json();assert.equal(handbook.schedule_utc,null);
  await worker.scheduled({cron:'17 1-23 * * *',scheduledTime:Date.now()},env);
  assert.deepEqual(hits,[COLLECTION_REQUEST_URL]);
  const after=await (await worker.fetch(new Request(url+'/api/collection/status'),env)).json();
  assert.ok(after.targets.every(t=>t.state==='not-requested'));
 }finally{globalThis.fetch=previousFetch;DB.close()}
});

test('Learn expansion registers nine distinct reviewed Chinese articles and eleven companion files',async()=>{
 const {SOURCES,learnStatus}=await import('./learn-sources.mjs');const db=openDB(':memory:');try{const st=await learnStatus(db);assert.equal(SOURCES.reduce((n,s)=>n+s.docs.length,0),15);assert.equal(st.sources.reduce((n,s)=>n+s.expected_templates,0),20);assert.equal(new Set(SOURCES.flatMap(s=>s.docs.map(d=>d[2]))).size,15);assert.equal(st.total,0);assert.equal(st.templates,0)}finally{db.close()}
});

import {canonicalOrigin,pageMetadata} from './site-domain.mjs';
test('production canonical links preserve content IDs and exclude private routes and tracking',()=>{for(const host of ['aiwaik.cn','ai-shop-factory.yanshifengcodex.workers.dev']){const url='https://'+host;assert.equal(canonicalOrigin(new Request(url)),'https://aiwaik.cn');assert.match(pageMetadata(new Request(url+'/benefits?item=abc-123&ref=private')),/href="https:\/\/aiwaik.cn\/benefits\?item=abc-123"/);assert.doesNotMatch(pageMetadata(new Request(url+'/benefits?item=abc-123&ref=private')),/private/);assert.match(pageMetadata(new Request(url+'/insights?article=edition-abc-123&ref=private')), /href="https:\/\/aiwaik.cn\/insights\?article=edition-abc-123"/);assert.match(pageMetadata(new Request(url+'/source-links?article=ch0448.md&ref=tracking')), /href="https:\/\/aiwaik.cn\/source-links\?article=ch0448\.md"/);assert.doesNotMatch(pageMetadata(new Request(url+'/source-links?article=..%2Fsecret')), /secret/);assert.match(pageMetadata(new Request(url+'/account')),/noindex/);assert.equal(pageMetadata(new Request(url+'/admin')),'')}assert.equal(canonicalOrigin(new Request('http://localhost:18765/')),'http://localhost:18765')});

test('Handbook enrichment is private until separate review, source-bound, immutable and revocable',async()=>{
 const DB=openDB(':memory:'),research='test-research-token-experience-1234567890',review='test-review-token-experience-123456789012',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1',SHOP_HANDBOOK:'1'};
 const id='ch0448.md',md='# Synthetic test source\n\nOnly a synthetic regression fixture.',sha=async(alg,s)=>Array.from(new Uint8Array(await crypto.subtle.digest(alg,new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join(''),git=await sha('SHA-1','blob '+new TextEncoder().encode(md).length+'\0'+md),version='archive:'+await sha('SHA-256',md),source='https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/'+encodeURIComponent('程序员的副业赚钱宝典')+'/'+id;
 const post=(path,d,token)=>worker.fetch(new Request(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(d)}),env);
 const get=async(query='id='+id)=>(await worker.fetch(new Request(url+'/api/handbook?'+query),env)).json();
 const draft={kind:'handbook',source_id:id,source_sha:git,source_url:source,editorial_version:1,review_status:'research-only',title:'Synthetic editorial proposal',source_facts:[{claim:'Synthetic source claim',evidence:'Synthetic fixture only'}],editorial_proposal:{audience:'Synthetic audience',problem:'Synthetic problem',deliverable:'Synthetic deliverable',steps:['First synthetic step','Second synthetic step','Third synthetic step'],verification:'Synthetic verification',stop_condition:'Synthetic stop condition',cost:'Unknown synthetic cost',monetization:'Synthetic hypothesis only'},unknowns:['No real evidence in fixture']};
 try{
  await get();
  await DB.prepare("INSERT INTO sf_handbook_index(name,sha,read_sha,active,discovered,read_at,title,summary,category,url) VALUES(?,?,?,1,1,1,'Synthetic original','Source summary','tech',?)").bind(id,version,version,source).run();
  await DB.prepare('INSERT INTO sf_handbook_body VALUES(?,?,?)').bind(id,version,md).run();
  assert.equal((await post('/api/research/experience',draft)).status,401);
  assert.equal((await post('/api/research/experience',{...draft,source_sha:'0'.repeat(40)},research)).status,409);
  const stored=await (await post('/api/research/experience',draft,research)).json();assert.equal(stored.state,'stored-draft');assert.equal(stored.published,false);
  assert.equal((await (await post('/api/research/experience',draft,research)).json()).duplicate,true);
  assert.equal((await post('/api/research/experience',{...draft,title:'Different proposal'},research)).status,409);
  assert.equal((await get()).items[0].experience,undefined);assert.equal((await get('')).items[0].experience,undefined);
  const decision={id,version:1,digest:stored.digest,decision:'approve',note:'Synthetic review only',checks:{source:true,claims:true,rights:true,quality:true}};
  assert.equal((await post('/api/review/experience',decision,research)).status,401);
  assert.equal((await worker.fetch(new Request(url+'/api/review/experience'),env)).status,401);
  assert.equal((await post('/api/review/experience',{...decision,checks:{}},review)).status,400);
  assert.equal((await (await post('/api/review/experience',decision,review)).json()).state,'approved');
  const detail=(await get()).items[0];assert.equal(detail.markdown,md);assert.equal(detail.title,'Synthetic original');assert.equal(detail.experience.editorial_proposal.steps.length,3);
  const item=(await get('')).items[0];assert.equal(item.experience.deliverable,'Synthetic deliverable');assert.equal(item.experience.source_facts,undefined);
  await DB.prepare('UPDATE sf_handbook_index SET sha=? WHERE name=?').bind('changed',id).run();assert.equal((await get()).items[0].experience,undefined);
  await DB.prepare('UPDATE sf_handbook_index SET sha=? WHERE name=?').bind(version,id).run();
  assert.equal((await (await post('/api/review/experience',{...decision,decision:'revoke'},review)).json()).state,'revoked');assert.equal((await get()).items[0].experience,undefined);
 }finally{DB.close()}
});

test('V2 rich contract stores and serves actual image bytes only after source-bound review, and rejects invalid blocks and links',async()=>{
 const DB=openDB(':memory:'),research='test-research-token-rich-123456789012345',review='test-review-token-rich-12345678901234567',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1',SHOP_HANDBOOK:'1'};
 const id='ch0001.md',md='# Test only\n\nSynthetic original content.',hash=async(alg,b)=>Array.from(new Uint8Array(await crypto.subtle.digest(alg,b)),x=>x.toString(16).padStart(2,'0')).join(''),enc=new TextEncoder(),git=await hash('SHA-1',enc.encode('blob '+enc.encode(md).length+'\0'+md)),source='https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/'+encodeURIComponent('程序员的副业赚钱宝典')+'/'+id;
 const base64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP6sAAAAASUVORK5CYII=',bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)),sha=await hash('SHA-256',bytes);
 const request=(path,body,token)=>worker.fetch(new Request(url+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
 const img={asset_sha:sha,alt:'Synthetic pixel',caption:'Test image',credit:'Local test fixture',rights:'original',source_url:null},link={label:'Test source',url:source,role:'evidence',description:'Synthetic local fixture'};
 const d={schema_version:2,kind:'handbook',source_id:id,source_sha:git,source_url:source,editorial_version:1,review_status:'review-required',title:'Synthetic rich editorial',source_facts:[{claim:'Synthetic claim',evidence:'Synthetic fixture',url:source,checked_day:new Date().toISOString().slice(0,10)}],editorial_proposal:{audience:'Synthetic audience',problem:'Synthetic problem',deliverable:'Synthetic output',steps:['Step one','Step two','Step three'],verification:'Synthetic check',stop_condition:'Synthetic stop',cost:'Unknown cost',monetization:'Unknown demand'},unknowns:['No real market evidence'],presentation:{summary:'Synthetic rich presentation summary',tags:['AI','Test'],cover:img,blocks:[{type:'paragraph',text:'<script>alert(1)</script> literal text'},{type:'image',image:img},{type:'table',headers:['A','B'],rows:[['one','two']]},{type:'steps',items:['one','two']},{type:'link',link}],links:[link]}};
 const imagePath='/api/experience/image/'+id+'/1/'+sha;
 try{
  const schema=await(await request('/api/experience/schema')).json();assert.equal(schema.schema_version,3);assert.ok(schema.draft.properties.markdown);assert.ok(schema.legacy_v2_draft.properties.presentation.properties.blocks);
  await request('/api/handbook');
  await DB.prepare("INSERT INTO sf_handbook_index(name,sha,read_sha,active,discovered,read_at,title,summary,category,url) VALUES(?,?,?,1,1,1,'Synthetic','Source','tech',?)").bind(id,git,git,source).run();
  await DB.prepare('INSERT INTO sf_handbook_body VALUES(?,?,?)').bind(id,git,md).run();
  const current=await(await request('/api/experience/source?kind=handbook&id='+id)).json();assert.equal(current.source_sha,git);assert.equal(current.next_editorial_version,1);
  assert.equal((await request('/api/research/experience',d,research)).status,409);
  assert.equal((await request('/api/research/experience/image',{sha256:sha,mime:'image/png',base64})).status,401);
  assert.equal((await request('/api/research/experience/image',{sha256:sha,mime:'image/svg+xml',base64},research)).status,400);
  const asset=await(await request('/api/research/experience/image',{sha256:sha,mime:'image/png',base64},research)).json();assert.equal(asset.database_verified,true);
  assert.equal((await request(imagePath)).status,404);
  assert.equal((await request('/api/review/experience/image/'+sha,undefined,research)).status,401);
  assert.equal((await request('/api/review/experience/image/'+sha,undefined,review)).status,200);
  assert.equal((await request('/api/research/experience',{...d,presentation:{...d.presentation,links:[{...link,url:'javascript:alert(1)'}]}},research)).status,400);
  assert.equal((await request('/api/research/experience',{...d,presentation:{...d.presentation,blocks:[{type:'html',text:'<b>raw</b>'},...d.presentation.blocks]}},research)).status,400);
  const stored=await(await request('/api/research/experience',d,research)).json();assert.equal(stored.database_verified,true);assert.equal(stored.request_sha256,await hash('SHA-256',enc.encode(JSON.stringify(d))));
  const query={items:[{id,version:1,request_sha256:stored.request_sha256}]};assert.equal((await request('/api/research/experience/receipts',query)).status,401);const receipts=await(await request('/api/research/experience/receipts',query,research)).json();assert.equal(receipts.items[0].digest,stored.digest);assert.equal(receipts.items[0].state,'stored-draft');
  const reviewBody={id,version:1,digest:stored.digest,decision:'approve',note:'Synthetic local review',checks:{source:true,claims:true,rights:true,quality:true}};
  assert.equal((await request('/api/review/experience',reviewBody,review)).status,200);
  const detail=(await(await request('/api/handbook?id='+id)).json()).items[0];assert.equal(detail.experience.presentation.blocks[0].text,d.presentation.blocks[0].text);assert.equal(detail.experience.presentation.cover.url,imagePath);assert.equal(detail.markdown,md);
  const list=(await(await request('/api/handbook')).json()).items[0];assert.equal(list.experience.presentation.blocks,undefined);assert.equal(list.experience.presentation.cover.url,imagePath);
  const actual=await request(imagePath);assert.equal(actual.status,200);assert.equal(actual.headers.get('Content-Type'),'image/png');assert.equal(await hash('SHA-256',new Uint8Array(await actual.arrayBuffer())),sha);
  assert.equal((await request('/api/review/experience',{...reviewBody,decision:'revoke'},review)).status,200);assert.equal((await request(imagePath)).status,404);
 }finally{DB.close()}
});

test('Markdown-first analysis preserves free-form prose, optional image assets and old source without forced blocks',async()=>{
 const DB=openDB(':memory:'),research='test-md-research-token-1234567890123456',review='test-md-review-token-123456789012345678',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1',SHOP_HANDBOOK:'1'};
 const id='ch0002.md',md='# Synthetic original\n\nSource fixture.',enc=new TextEncoder(),sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',b)),v=>v.toString(16).padStart(2,'0')).join(''),git=await sha(enc.encode('blob '+enc.encode(md).length+'\0'+md)),source='https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/'+encodeURIComponent('程序员的副业赚钱宝典')+'/'+id;
 const send=(path,d,token)=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(d===undefined?{}:{body:JSON.stringify(d)})}),env);
 const markdown='## 自由分析标题\n\n**原创论述**，不需要固定章节。\n\n- 自定义内容\n\n[来源]('+source+')\n\n| 方案 | 说明 |\n| --- | --- |\n| A | 测试 |\n\n<script>literal</script>';
 const draft={schema_version:3,kind:'handbook',source_id:id,source_sha:git,source_url:source,editorial_version:1,title:'Synthetic markdown proposal',markdown};
 try{await send('/api/handbook');await DB.prepare("INSERT INTO sf_handbook_index(name,sha,read_sha,active,discovered,read_at,title,summary,category,url) VALUES(?,?,?,1,1,1,'Original','Summary','tech',?)").bind(id,git,git,source).run();await DB.prepare('INSERT INTO sf_handbook_body VALUES(?,?,?)').bind(id,git,md).run();
 assert.equal((await send('/api/research/experience',{...draft,markdown:markdown+'\n![x](asset:'+'a'.repeat(64)+')'},research)).status,400);
 const r=await(await send('/api/research/experience',draft,research)).json();assert.equal(r.state,'stored-draft');
 const before=(await(await send('/api/handbook?id='+id)).json()).items[0];assert.equal(before.experience,undefined);
 assert.equal((await send('/api/review/experience',{id,version:1,digest:r.digest,decision:'approve',note:'Synthetic markdown review',checks:{source:true,claims:true,rights:true,quality:true}},review)).status,200);
 const detail=(await(await send('/api/handbook?id='+id)).json()).items[0];assert.equal(detail.experience.markdown,markdown);assert.equal(detail.markdown,md);assert.equal(detail.experience.schema_version,3);
 const list=(await(await send('/api/handbook')).json()).items[0];assert.equal(list.experience.markdown,undefined);assert.equal(list.experience.title,draft.title);
 }finally{DB.close()}
});

test('Benefit Markdown uses source snapshot, keeps official claim and suppresses changed or expired offers',async()=>{
 const DB=openDB(':memory:'),research='test-benefit-research-token-1234567890',review='test-benefit-review-token-123456789012',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1'};
 const id='12345678-1234-1234-1234-123456789abc',claim='https://example.org/claim',source='https://example.org/terms',now=Math.floor(Date.now()/1000);
 const send=(path,d,token)=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(d===undefined?{}:{body:JSON.stringify(d)})}),env);
 try{const {initBenefits}=await import('./benefits.mjs');await initBenefits(DB);await DB.prepare("INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)").bind(id,'Test offer','Test provider','Synthetic summary','Synthetic conditions','ai',source,claim,0,now+3600,now).run();
 const base=await(await send('/api/experience/source?kind=benefit&id='+id)).json();assert.equal(base.kind,'benefit');assert.match(base.source_sha,/^[a-f0-9]{64}$/);assert.equal(base.source_record.claim,claim);
 const draft={schema_version:3,kind:'benefit',source_id:id,source_sha:base.source_sha,source_url:base.source_url,editorial_version:1,title:'Synthetic offer analysis',markdown:'## Test offer analysis\n\nCheck the [official terms]('+source+').',summary:'Synthetic analysis'};
 const r=await(await send('/api/research/experience',draft,research)).json();assert.equal(r.state,'stored-draft');
 const detail=async()=>(await(await send('/api/benefits?id='+id)).json()).items[0];
 assert.equal((await detail()).experience,undefined);
 const approval={id,version:1,digest:r.digest,decision:'approve',note:'Synthetic offer review only',checks:{source:true,claims:true,rights:true,quality:true}};
 assert.equal((await send('/api/review/experience',approval,review)).status,200);
 assert.equal((await detail()).experience.markdown,draft.markdown);assert.equal((await detail()).claim,claim);
 const list=(await(await send('/api/benefits')).json()).items[0];assert.equal(list.experience.title,draft.title);assert.equal(list.experience.markdown,undefined);
 await DB.prepare('UPDATE sf_benefits SET reviewed=? WHERE id=?').bind(now+1,id).run();assert.equal((await detail()).experience.title,draft.title);
 await DB.prepare('UPDATE sf_benefits SET conditions=? WHERE id=?').bind('New conditions',id).run();assert.equal((await detail()).experience,undefined);
 assert.equal((await send('/api/research/experience',{...draft,editorial_version:2},research)).status,409);
 const rec=await(await send('/api/research/experience/receipts',{items:[{id,version:1,request_sha256:r.request_sha256}]},research)).json();assert.equal(rec.items[0].state,'stored-stale');
 await DB.prepare('UPDATE sf_benefits SET expires=? WHERE id=?').bind(now-1,id).run();assert.equal(await detail(),undefined);
 }finally{DB.close()}
});

test('Material Markdown is version-bound and never exposes private delivery or withdrawn kit analysis',async()=>{
 const DB=openDB(':memory:'),research='test-material-rich-research-token-12345678',review='test-material-rich-review-token-123456789',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1'};
 const key='12345678-1234-1234-1234-123456789abc',id='material-'+key,now=Math.floor(Date.now()/1000);
 const send=(path,d,token)=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(d===undefined?{}:{body:JSON.stringify(d)})}),env);
 try{const {initGoods,makeKit}=await import('./goods.mjs');await initGoods(DB);const kit=makeKit('学习复习');
 await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(key,'synthetic-material',kit.title,kit.summary,'original',JSON.stringify(kit),'PRIVATE INTERNAL BASIS',now,now).run();
 const base=await(await send('/api/experience/source?kind=material&id='+id)).json();assert.equal(base.source_record.kit.title,kit.title);assert.doesNotMatch(JSON.stringify(base),/PRIVATE INTERNAL BASIS/);
 const draft={schema_version:3,kind:'material',source_id:id,source_sha:base.source_sha,source_url:base.source_url,editorial_version:1,title:'Synthetic material analysis',markdown:'## Synthetic guide\n\nUse the kit to check your own example.'};
 const r=await(await send('/api/research/experience',draft,research)).json();assert.equal(r.state,'stored-draft');
 const get=async()=>(await(await send('/api/experience/public?id='+id)).json()).experience;assert.equal(await get(),null);
 assert.equal((await send('/api/review/experience',{id,version:1,digest:r.digest,decision:'approve',note:'Synthetic material review',checks:{source:true,claims:true,rights:true,quality:true}},review)).status,200);assert.equal((await get()).markdown,draft.markdown);
 await DB.prepare('UPDATE sf_goods SET version=2 WHERE id=?').bind(key).run();assert.equal(await get(),null);
 await DB.prepare("UPDATE sf_goods SET state='withdrawn' WHERE id=?").bind(key).run();assert.equal((await send('/api/experience/source?kind=material&id='+id)).status,404);
 }finally{DB.close()}
});
test('Learn enrichment exposes only exact reviewed manifest and rejects templates or mismatched bytes',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:secret,SHOP_AWESOME:'1'};
 try{const {initLearn,SOURCES}=await import('./learn-sources.mjs');await initLearn(DB);const [path,sha,id]=SOURCES[0].docs[0];await DB.prepare('INSERT INTO sf_learn_documents VALUES(?,?,?,?,?,?)').bind(id,SOURCES[0].id,sha,'synthetic altered bytes','test license',1).run();
 const r=await worker.fetch(new Request(url+'/api/experience/source?kind=learn&id=learn-'+id),env);assert.equal(r.status,404);
 const t=await worker.fetch(new Request(url+'/api/experience/source?kind=learn&id=learn-template-offer'),env);assert.equal(t.status,404);
 }finally{DB.close()}
});

test('Experience operator inventory and detail are private and display accurate review lifecycle',async()=>{
 const DB=openDB(':memory:'),research='test-admin-experience-research-123456789',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,ASSETS:{fetch:()=>new Response('preview')}};
 const key='12345678-1234-1234-1234-123456789abc',id='material-'+key,now=Math.floor(Date.now()/1000);
 const send=(path,d,h={})=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json',Origin:url}),...h},...(d===undefined?{}:{body:JSON.stringify(d)})}),env);
 try{const {initGoods,makeKit}=await import('./goods.mjs');await initGoods(DB);const kit=makeKit('学习复习');await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(key,'synthetic-operator',kit.title,kit.summary,'original',JSON.stringify(kit),'internal',now,now).run();
 const source=await(await send('/api/experience/source?kind=material&id='+id)).json();const draft={schema_version:3,kind:'material',source_id:id,source_sha:source.source_sha,source_url:source.source_url,editorial_version:1,title:'Synthetic operator review',markdown:'## Synthetic test\n\nThis is an isolated local fixture.'};
 const saved=await(await send('/api/research/experience',draft,{Authorization:'Bearer '+research})).json();assert.equal(saved.state,'stored-draft');
 assert.equal((await send('/api/admin/experience/inventory')).status,401);assert.equal((await send('/api/admin/experience/detail?id='+id+'&version=1',{},{Authorization:'Bearer '+research})).status,401);
 assert.match(await(await send('/admin/experience')).text(),/登录经营工作台/);assert.equal((await send('/admin/experience',undefined,headers)).status,200);
 const inv=async(state)=>(await(await send('/api/admin/experience/inventory?kind=material&state='+state,undefined,headers)).json());assert.equal((await inv('pending')).items[0].id,id);assert.equal((await inv('pending')).items[0].payload,undefined);
 const detail=async()=>(await(await send('/api/admin/experience/detail?id='+id+'&version=1',undefined,headers)).json());assert.equal((await detail()).payload.markdown,draft.markdown);
 const body={id,version:1,digest:saved.digest,decision:'approve',note:'Synthetic local review note',checks:{source:true,claims:true,rights:true,quality:true}};
 assert.equal((await send('/api/admin/experience',body,{...headers,Origin:'https://evil.example'})).status,403);assert.equal((await send('/api/admin/experience',{...body,checks:{}},headers)).status,400);assert.equal((await send('/api/admin/experience',body,headers)).status,200);
 assert.equal((await inv('approved')).items[0].id,id);assert.equal((await detail()).review.decision,'approve');
 await DB.prepare('UPDATE sf_goods SET version=2 WHERE id=?').bind(key).run();assert.equal((await inv('stale')).items[0].id,id);
 assert.equal((await send('/api/admin/experience',{...body,decision:'revoke'},headers)).status,200);assert.equal((await inv('revoked')).items[0].id,id);
 }finally{DB.close()}
});

test('Autonomous publication exact receipt, separate scope, risk gate, version and revocation lifecycle',async()=>{
 const DB=openDB(':memory:'),research='test-auto-research-token-123456789012345',review='test-auto-review-token-12345678901234567';
 const env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1',SHOP_AUTONOMOUS_PUBLISH:'1'};
 const key='12345678-1234-1234-1234-123456789abc',id='material-'+key,now=Math.floor(Date.now()/1000);
 const send=(path,d,token,extra={})=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(d===undefined?{}:{body:JSON.stringify(d)})}),{...env,...extra});
 try{
  const {initGoods,makeKit}=await import('./goods.mjs');await initGoods(DB);const kit=makeKit('学习复习');
  await DB.prepare("INSERT INTO sf_goods VALUES(?,?,?,?,?,'published',1,?,?,?,?)").bind(key,'synthetic-autonomous',kit.title,kit.summary,'original',JSON.stringify(kit),'internal',now,now).run();
  const source=await(await send('/api/experience/source?kind=material&id='+id)).json();
  const excerpts=['Concrete reader deliverable','Specific research finding','Evidence and limitations','Original method comparison','Visual format is sufficient','Complete reusable example'];
  const markdown=excerpts.join('\n')+'\n'+'Synthetic educational fixture without real income or a customer. '.repeat(16)+'\nhttps://git-scm.com/docs/git-diff\nhttps://pre-commit.com/';
  const draft={schema_version:3,kind:'material',source_id:id,source_sha:source.source_sha,source_url:source.source_url,editorial_version:1,title:'Synthetic autonomous policy guide',markdown};
  const ingest=async version=>await(await send('/api/research/experience',{...draft,editorial_version:version},research)).json();
  const r=await ingest(1);assert.equal(r.state,'stored-draft');
  const keys=['utility','research','evidence','originality','visual','completeness'],max=[25,20,20,15,10,10],day=new Date().toISOString().slice(0,10);
  const make=(r,v)=>({policy_version:1,mode:'ai-policy-review',decision:'publish',id,version:v,digest:r.digest,request_sha256:r.request_sha256,risk:Object.fromEntries(['financial-advice','medical','legal-advice','identity-data','unsafe-instructions','unverified-income','copyright-uncertain','paid-claim','sensitive-operation','unverified-offer'].map(k=>[k,false])),checks:{source:true,claims:true,rights:true,quality:true},unresolved:[],evidence:[{url:'https://git-scm.com/docs/git-diff',checked_day:day,finding:'Official documentation supplies command semantics.'},{url:'https://pre-commit.com/',checked_day:day,finding:'Official documentation supplies hook limitations.'}],assessment:Object.fromEntries(keys.map((k,i)=>[k,{score:max[i],excerpt:excerpts[i],finding:'Distinct reviewer assessment for fixture: '+excerpts[i]}])),note:'Synthetic fixture only, explicitly no real customer.',improvement:'Verify the method using additional authorized examples.',visual_mode:'text-sufficient',visual_reason:'A compact text-based example does not need decoration.'});
  const p=make(r,1),path='/api/review/experience/auto',pub=async()=>(await(await send('/api/experience/public?id='+id)).json()).experience;
  assert.equal(await pub(),null);
  assert.equal((await send(path,p,research)).status,401);
  assert.equal((await send(path,p,review,{SHOP_AUTONOMOUS_PUBLISH:'0'})).status,401);
  assert.equal((await send(path,{...p,request_sha256:'a'.repeat(64)},review)).status,409);
  assert.equal((await send(path,{...p,risk:{...p.risk,medical:true}},review)).status,409);
  const low=structuredClone(p);low.assessment.utility.score=1;
  assert.equal((await send(path,low,review)).status,409);
  assert.equal(await pub(),null);
  const result=await(await send(path,p,review)).json();assert.equal(result.state,'approved');assert.equal(result.mode,'ai-policy-review');
  assert.equal((await pub()).markdown,markdown);
  assert.equal((await(await send(path,p,review)).json()).state,'already-approved');
  const r2=await ingest(2);assert.equal(r2.state,'stored-draft');
  assert.equal((await send(path,p,review)).status,409);
  assert.equal((await send('/api/review/experience',{id,version:2,digest:r2.digest,decision:'reject',note:'Synthetic human rejection for test'},review)).status,200);
  assert.equal((await send(path,make(r2,2),review)).status,409);
  assert.equal((await send('/api/review/experience',{id,version:1,digest:r.digest,decision:'revoke',note:'Synthetic withdrawal for test'},review)).status,200);
  assert.equal(await pub(),null);
  assert.equal((await send(path,p,review)).status,409);
 }finally{DB.close()}
});

test('Independent opportunity source is immutable and private until approved; public index honors revocation',async()=>{
 const DB=openDB(':memory:'),research='test-opportunity-research-token-123456789',review='test-opportunity-review-token-1234567890',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1',ASSETS:{fetch:()=>new Response(readFileSync(new URL('./public/research.html',import.meta.url),'utf8'),{headers:{'Content-Type':'text/html; charset=utf-8'}})}};
 const id='opp-synthetic-caption-delivery',primary='https://www.w3.org/TR/webvtt/',record={schema_version:1,id,title:'Synthetic caption research',primary_url:primary,discovered_day:new Date().toISOString().slice(0,10),evidence_urls:[primary,'https://ffmpeg.org/ffmpeg.html'],research_summary:'Synthetic independent discovery fixture. No real users or market evidence.'};
 const send=(path,d,token)=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(d===undefined?{}:{body:JSON.stringify(d)})}),env);
 try{
  assert.equal((await send('/api/research/opportunity-source',record)).status,401);
  const r=await(await send('/api/research/opportunity-source',record,research)).json();assert.equal(r.state,'stored-private-source');assert.equal(r.published,false);assert.equal(r.source_id,id);
  assert.equal((await send('/api/research/opportunity-source',{...record,title:'Changed immutable record'},research)).status,409);
  const draft={schema_version:3,kind:'opportunity',source_id:id,source_sha:r.source_sha,source_url:primary,editorial_version:1,title:'Synthetic research article：合成薄荷便签，独特标题',markdown:'## Example\n\nAn isolated research fixture without any real customer.'};
  const saved=await(await send('/api/research/experience',draft,research)).json();assert.equal(saved.state,'stored-draft');
  const read=async()=>(await(await send('/api/experience/public?id='+id)).json()).experience;
  const list=async()=>(await(await send('/api/opportunities')).json()).items;
  assert.equal(await read(),null);assert.deepEqual(await list(),[]);
  assert.equal((await send('/research?id='+id)).status,404);
  const find=async(q)=>(await(await send('/api/opportunities?q='+encodeURIComponent(q))).json()).items;
  assert.deepEqual(await find('Synthetic research article'),[]);
  assert.doesNotMatch(await(await send('/sitemap.xml')).text(),new RegExp(id));
  assert.equal((await send('/api/experience/source?kind=opportunity&id='+id)).status,400);
  const p={id,version:1,digest:saved.digest,decision:'approve',note:'Synthetic isolated local approval',checks:{source:true,claims:true,rights:true,quality:true}};
  assert.equal((await send('/api/review/experience',p,research)).status,401);
  assert.equal((await send('/api/review/experience',p,review)).status,200);
  assert.equal((await read()).markdown,draft.markdown);assert.equal((await list())[0].id,id);assert.equal((await list())[0].markdown,undefined);
  for(const query of [draft.title,draft.title.normalize('NFKC'),'合成薄荷便签','research','isolated research','real customer'])assert.equal((await find(query))[0].id,id,query);
  for(const query of ['zz_no_match','%','_'])assert.deepEqual(await find(query),[],query);
  assert.equal((await send('/api/opportunities?q='+('x'.repeat(101)))).status,400);
  const topic=async value=>(await(await send('/api/opportunities?topic='+value+'&limit=3')).json());
  assert.deepEqual((await topic('design')).items,[]);
  assert.equal((await send('/api/opportunities?topic=unrecognized')).status,400);

  const page=await send('/research?id='+id+'&ref=private');assert.equal(page.status,200);
  const html=await page.text();assert.ok(html.includes('<title>'+draft.title+' · 外快</title>'));assert.ok(html.includes('An isolated research fixture'));assert.ok(html.includes('rel="canonical" href="'+url+'/research?id='+id+'"'));assert.ok(!html.includes('ref=private'));
  assert.match(await(await send('/sitemap.xml')).text(),new RegExp(id));
  const newer={...draft,editorial_version:2,tags:['插画'],title:'Pending unique unpublished phrase',markdown:'## New\n\nPrivate new version fixture.'};
  const newSaved=await(await send('/api/research/experience',newer,research)).json();assert.equal(newSaved.state,'stored-draft');
  assert.deepEqual(await find('unpublished phrase'),[]);assert.equal((await find(draft.title))[0].editorial_version,1);
  assert.deepEqual((await topic('design')).items,[]);
  const newReview={...p,version:2,digest:newSaved.digest};
  assert.equal((await send('/api/review/experience',newReview,review)).status,200);
  assert.deepEqual(await find(draft.title),[]);assert.equal((await find('unpublished phrase'))[0].editorial_version,2);
  assert.equal((await topic('design')).topic,'design');
  assert.deepEqual((await topic('design')).items.map(row=>row.id),[id]);
  assert.deepEqual((await topic('copy')).items,[]);
  assert.ok((await(await send('/research?id='+id)).text()).includes(newer.title));
  assert.equal((await send('/api/review/experience',{...newReview,decision:'revoke'},review)).status,200);assert.deepEqual(await list(),[]);
  assert.deepEqual((await topic('design')).items,[]);
  assert.equal((await send('/research?id='+id)).status,404);assert.doesNotMatch(await(await send('/sitemap.xml')).text(),new RegExp(id));
  assert.equal((await send('/api/review/experience',{...p,decision:'revoke'},review)).status,200);assert.equal(await read(),null);assert.deepEqual(await list(),[]);
 }finally{DB.close()}
});

test('Opportunity feedback is voluntary, anonymous, version-bound, idempotent and sample-gated',async()=>{
 const DB=openDB(':memory:'),research='test-opportunity-feedback-research-123456789',review='test-opportunity-feedback-review-1234567890',env={DB,SHOP_PASSWORD:secret,SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1'};
 const id='opp-feedback-example',primary='https://www.w3.org/TR/webvtt/',record={schema_version:1,id,title:'Synthetic feedback research',primary_url:primary,discovered_day:new Date().toISOString().slice(0,10),evidence_urls:[primary,'https://ffmpeg.org/ffmpeg.html'],research_summary:'Synthetic feedback lifecycle fixture, not real user behavior.'};
 const send=(path,d,token,origin=url)=>worker.fetch(new Request(url+path,{method:d===undefined?'GET':'POST',headers:{...(d===undefined?{}:{'Content-Type':'application/json',Origin:origin}),...(token?{Authorization:'Bearer '+token}:{})},...(d===undefined?{}:{body:JSON.stringify(d)})}),env);
 const path='/api/opportunities/feedback',v={id,version:1,session:'a'.repeat(32),vote:'useful'};
 try{
  const r=await(await send('/api/research/opportunity-source',record,research)).json();assert.equal(r.state,'stored-private-source');
  const d={schema_version:3,kind:'opportunity',source_id:id,source_sha:r.source_sha,source_url:primary,editorial_version:1,title:'Synthetic feedback article',markdown:'## Example\n\nAn isolated test for feedback.'};
  const saved=await(await send('/api/research/experience',d,research)).json();assert.equal(saved.state,'stored-draft');
  assert.equal((await send(path,v)).status,404);assert.equal((await send(path+'?id='+id)).status,404);
  const approval={id,version:1,digest:saved.digest,decision:'approve',note:'Synthetic feedback fixture review',checks:{source:true,claims:true,rights:true,quality:true}};
  assert.equal((await send('/api/review/experience',approval,review)).status,200);
  assert.equal((await send(path,v,undefined,'https://evil.example')).status,403);
  assert.equal((await send(path,{...v,version:2})).status,404);
  assert.equal((await send(path,{...v,comment:'personal text'})).status,400);
  assert.equal((await send(path,v)).status,201);
  assert.deepEqual(await(await send(path,{...v,vote:'not-for-me'})).json(),{state:'already-recorded',vote:'useful'});
  let summary=await(await send(path+'?id='+id)).json();assert.equal(summary.responses,1);assert.equal(summary.counts,null);assert.equal(summary.unique_people,null);
  for(let i=1;i<=9;i++)assert.equal((await send(path,{...v,session:i.toString(16).padStart(32,'0'),vote:i<=5?'useful':i<=7?'too-general':'not-for-me'})).status,201);
  summary=await(await send(path+'?id='+id)).json();assert.equal(summary.responses,10);assert.equal(summary.state,'sample-available');assert.deepEqual(summary.counts,{useful:6,too_general:2,not_for_me:2});assert.equal(summary.reading_completion,null);
  const stored=await DB.prepare("SELECT session_sha FROM sf_opportunity_feedback").all();assert.equal(stored.results.length,10);assert.ok(stored.results.every(x=>x.session_sha.length===64&&!x.session_sha.includes(v.session)));
  assert.equal((await send('/api/review/experience',{...approval,decision:'revoke'},review)).status,200);
  assert.equal((await send(path,v)).status,404);assert.equal((await send(path+'?id='+id)).status,404);
 }finally{DB.close()}
});

test('research pilot records consent, protects the operator inbox and permits withdrawal',async t=>{
 const DB=openDB(':memory:');
 t.after(()=>DB.close());
 const env={DB,SHOP_PASSWORD:secret,ASSETS:{fetch:req=>new Response(new URL(req.url).pathname)}};
 const read=(path,admin=false)=>worker.fetch(new Request(url+path,{headers:admin?headers:{}}),env);
 const post=(path,payload,admin=false,origin=url)=>worker.fetch(new Request(url+path,{
  method:'POST',headers:{...(admin?headers:{}),Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)
 }),env);
 const fixture={kind:'catalog',frequency:'weekly',description:'这是一条合成研究记录。每周核对两份商品表，再手动核对规格和数量。',consent:true,allowContact:true,email:'fixture@example.test'};
 assert.equal(await (await read('/pilot')).text(),'/pilot.html');
 assert.equal(await (await read('/admin/pilot',true)).text(),'/pilot-admin.html');
 assert.equal((await read('/api/admin/pilot')).status,401);
 assert.equal((await read('/api/pilot')).status,405);
 assert.equal((await post('/api/pilot',fixture,false,'https://other.example')).status,403);
 assert.equal((await post('/api/pilot',{...fixture,allowContact:false})).status,400);
 assert.equal((await post('/api/pilot',{...fixture,consent:false})).status,400);
 assert.equal((await post('/api/pilot',{...fixture,description:fixture.description+'fixture@example.test'})).status,400);
 const created=await post('/api/pilot',fixture);
 assert.equal(created.status,201);
 const {id,withdrawCode}=await created.json();
 assert.match(withdrawCode,/^[a-f0-9]{32}$/);
 const {items}=await (await read('/api/admin/pilot',true)).json();
 assert.equal(items.length,1);
 assert.equal(items[0].id,id);
 assert.equal(items[0].email,fixture.email);
 assert.equal(items[0].stage,'new');
 assert.equal(Object.hasOwn(items[0],'withdraw_hash'),false);
 assert.equal((await post('/api/admin/pilot',{id,stage:'tested'},true,'https://other.example')).status,403);
 assert.equal((await post('/api/admin/pilot',{id,stage:'tested'},true)).status,200);
 assert.equal((await (await read('/api/admin/pilot',true)).json()).items[0].stage,'tested');
 assert.equal((await post('/api/pilot/withdraw',{code:'a'.repeat(32)})).status,404);
 assert.equal((await post('/api/pilot/withdraw',{code:withdrawCode})).status,200);
 assert.deepEqual((await (await read('/api/admin/pilot',true)).json()).items,[]);
 const anonymous=await post('/api/pilot',{...fixture,allowContact:false,email:''});
 assert.equal(anonymous.status,201);
 assert.equal((await (await read('/api/admin/pilot',true)).json()).items[0].email,null);
 await DB.prepare('UPDATE sf_pilot_intake SET expires=0').run();
 assert.deepEqual((await (await read('/api/admin/pilot',true)).json()).items,[]);
 assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM sf_pilot_intake').first()).n,0);
});
