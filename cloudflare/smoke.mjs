import assert from 'node:assert/strict';
const base='http://127.0.0.1:18765', auth={Authorization:'Basic '+btoa('shop:ci-local-test-password-123')};
async function get(path,authorized=true){return fetch(base+path,{headers:authorized?auth:{}})}
async function post(path,data){return fetch(base+path,{method:'POST',headers:{...auth,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)})}
assert.equal((await get('/health',false)).status,200);
assert.match(await (await get('/',false)).text(),/主业之外/);
assert.match(await (await get('/admin',false)).text(),/登录经营工作台/);
const login=await fetch(base+'/login',{method:'POST',redirect:'manual',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'shop',password:'ci-local-test-password-123'})});assert.equal(login.status,303);const cookie=login.headers.get('Set-Cookie').split(';')[0];
const fallback=await fetch(base+'/login',{method:'POST',redirect:'manual',headers:{Origin:'null','Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'shop',password:'ci-local-test-password-123'})});assert.equal(fallback.status,303);assert.equal((await fetch(base+'/api/projects',{headers:{Cookie:cookie}})).status,200);
assert.equal((await get('/defect_tracker.html',false)).status,401);
const home=await get('/admin');assert.equal(home.status,200);assert.match(await home.text(),/经营者后台/);
assert.equal((await get('/defect_tracker.html')).status,200);
const created=await post('/api/projects',{topic:'CI 验收',audience:'测试',problem:'测试项目',price:1990});
assert.equal(created.status,201,await created.clone().text());
const {id}=await created.json(),path='/api/projects/'+id;
assert.equal((await post(path+'/evidence',{url:'https://example.com/test',note:'测试',verified:true})).status,201);
const day=new Date().toISOString().slice(0,10),trial={day,channel:'CI',variant:'A',visits:10,orders:1,revenue:1990,refund:0,spend:100,budget:10000};
assert.equal((await post(path+'/trials',trial)).status,201);
assert.equal((await post(path+'/trials',trial)).status,409);
const detail=await get(path+'/detail');assert.equal(detail.status,200);
const d=await detail.json();assert.equal(d.evidence.length,1);assert.equal(d.totals.orders,1);assert.equal(d.totals.net,1890);
assert.equal((await get('/api/projects',false)).status,401);
console.log('Local Workers and D1 integration smoke passed (synthetic test data).');

const cust=(path,opts={})=>fetch(base+'/api/customer/'+path,{...opts,headers:{...(opts.method==='POST'?{Origin:base,'Content-Type':'application/json'}:{}),...(opts.headers||{})}});
const postCustomer=(path,data,cookie)=>cust(path,{method:'POST',body:JSON.stringify(data),headers:cookie?{Cookie:cookie}:{}});
assert.equal((await cust('entries?product=home')).status,401);
const guests=await (await cust('catalog')).json();assert.equal(guests.registered,false);assert.equal(guests.products.length,4);assert.ok(guests.products.some(x=>x.id==='sidebudget'));assert.ok(guests.products.some(x=>x.id==='sidecheck'));
async function register(nickname){const r=await postCustomer('register',{nickname,agree:true,ref:'ci-demo'});assert.equal(r.status,201,await r.clone().text());const j=await r.json();assert.match(j.access_key,/^sf_[a-f0-9]{64}$/);return {key:j.access_key,cookie:r.headers.get('Set-Cookie').split(';')[0],uid:j.user.id}}
assert.equal((await post('/api/admin/growth/campaign',{code:'ci-demo',name:'CI channel',channel:'CI',product:'home'})).status,201);
assert.equal((await post('/api/admin/growth/campaign',{code:'ci-demo',name:'duplicate',channel:'CI',product:'home'})).status,409);
const ca=await register('CI customer A'),cb=await register('CI customer B'),cc=await register('CI customer C');
assert.notEqual(ca.uid,cb.uid);
assert.equal((await fetch(base+'/api/projects',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await fetch(base+'/api/admin/evolution',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await postCustomer('entry',{product:'home',label:'before claim',note:'',status:'待反馈'},ca.cookie)).status,403);
for(const account of [ca,cb,cc]){
 assert.equal((await postCustomer('claim',{product:'home'},account.cookie)).status,200);
 assert.equal((await postCustomer('vote',{topic:'career'},account.cookie)).status,200);
 assert.equal((await postCustomer('request',{topic:'家庭旅行行李清单',consent:true},account.cookie)).status,200);
}
const er=await postCustomer('entry',{product:'home',label:'only A',note:'private',status:'待反馈'},ca.cookie);assert.equal(er.status,201,await er.clone().text());
const ae=await (await cust('entries?product=home',{headers:{Cookie:ca.cookie}})).json();assert.equal(ae.length,1);
const be=await (await cust('entries?product=home',{headers:{Cookie:cb.cookie}})).json();assert.equal(be.length,0);
assert.equal((await postCustomer('entry',{id:ae[0].id,product:'home',label:'B overwrite',note:'',status:'待反馈'},cb.cookie)).status,404);
assert.equal((await postCustomer('remove-entry',{product:'home',id:ae[0].id},cb.cookie)).status,404);
assert.equal((await postCustomer('feedback',{product:'home',helpful:true},ca.cookie)).status,200);
assert.equal((await postCustomer('logout',{},ca.cookie)).status,200);
assert.equal((await cust('me',{headers:{Cookie:ca.cookie}})).status,401);
const relog=await postCustomer('login',{access_key:ca.key});assert.equal(relog.status,200);
ca.cookie=relog.headers.get('Set-Cookie').split(';')[0];
assert.equal((await (await cust('entries?product=home',{headers:{Cookie:ca.cookie}})).json())[0].label,'only A');
const evolution=await post('/api/admin/evolution/run',{});assert.equal(evolution.status,200,await evolution.clone().text());
const result=await evolution.json();assert.equal(result.factory.status,'draft-created');assert.equal(result.spend,0);assert.equal(result.generated_sales,0);
assert.ok(result.actions.some(x=>x.kind==='draft'&&x.status==='executed'));
assert.equal((await (await post('/api/admin/evolution/run',{})).json()).duplicate,true);
assert.equal((await postCustomer('claim',{product:'career'},ca.cookie)).status,400);
assert.equal((await post('/api/admin/evolution/publish',{product:'career',original:true,quality:true,claims:true,platform:false})).status,400);
assert.equal((await post('/api/admin/evolution/publish',{product:'career',original:true,quality:true,claims:true,platform:true})).status,200);
assert.equal((await postCustomer('claim',{product:'career'},ca.cookie)).status,200);
assert.equal((await postCustomer('delete-account',{confirm:'DELETE',access_key:cb.key},cb.cookie)).status,200);
assert.equal((await postCustomer('login',{access_key:cb.key})).status,401);
const adminSnapshot=await (await get('/api/admin/evolution')).json();assert.ok(adminSnapshot.history.length);assert.ok(adminSnapshot.current.drafts.some(x=>x.pid==='career'&&x.state==='published'));
console.log('Dual platform integration passed: customer access, ownership, session revocation, demand-driven draft, approval, daily idempotency, account deletion.');

const goodsAdmin=await get('/api/admin/goods');assert.equal(goodsAdmin.status,200);
const gd=await goodsAdmin.json();assert.equal(gd.goods.length,1);
const g=gd.goods[0];assert.equal(g.state,'draft');assert.equal(g.kit.rows.length,6);
assert.equal((await fetch(base+'/api/admin/goods',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await (await cust('catalog')).json()).goods.length,0);
assert.equal((await postCustomer('goods-download',{id:g.id},ca.cookie)).status,404);
assert.equal((await post('/api/admin/goods/revise',{id:g.id,kit:{}})).status,400);
assert.equal((await post('/api/admin/goods/revise',{id:g.id,kit:{...g.kit,title:'出行准备行动工具包 · 修订'}})).status,200);
assert.equal((await post('/api/admin/goods/publish',{id:g.id,original:true,quality:true,claims:true,platform:false})).status,400);
assert.equal((await post('/api/admin/goods/publish',{id:g.id,original:true,quality:true,claims:true,platform:true})).status,200);
assert.equal((await (await cust('catalog')).json()).goods.length,1);
assert.equal((await postCustomer('goods-download',{id:g.id},ca.cookie)).status,403);
assert.equal((await postCustomer('goods-claim',{id:g.id},ca.cookie)).status,200);
assert.equal((await postCustomer('goods-claim',{id:g.id},ca.cookie)).status,200);
const dl=await postCustomer('goods-download',{id:g.id},ca.cookie);assert.equal(dl.status,200);const kit=await dl.json();assert.equal(kit.version,2);assert.equal(kit.kit.sections.length,6);
assert.equal((await postCustomer('goods-download',{id:g.id},cc.cookie)).status,403);
assert.equal((await postCustomer('goods-feedback',{id:g.id,version:2,helpful:true},ca.cookie)).status,200);
const summary=await (await get('/api/admin/goods')).json();assert.equal(summary.goods[0].claims,1);assert.equal(summary.goods[0].helpful_yes,1);
assert.equal((await post('/api/admin/goods/revise',{id:g.id,kit:g.kit})).status,409);
console.log('Factory integration passed: real demand, generated artifact, review, release, claim isolation and feedback.');

const growth=await get('/api/admin/growth');assert.equal(growth.status,200);
const growthData=await growth.json();assert.equal(growthData.campaigns[0].registrations,2);assert.equal(growthData.campaigns[0].activated,2);
assert.equal((await fetch(base+'/api/admin/growth',{headers:{Cookie:ca.cookie}})).status,401);
const date=new Date().toISOString().slice(0,10);
const receipt={platform:'ci-platform',ref:'ci-001',kind:'commission',status:'pending',amount:1000,code:'ci-demo',day:date,evidence:'synthetic test fixture',confirm:true};
assert.equal((await post('/api/admin/growth/money',receipt)).status,201);
assert.equal((await (await get('/api/admin/growth')).json()).totals.net,0);
assert.equal((await (await get('/api/admin/growth')).json()).totals.pending,1000);
assert.equal((await post('/api/admin/growth/money',{...receipt,status:'settled'})).status,200);
assert.equal((await (await post('/api/admin/growth/money',{...receipt,status:'settled'})).json()).duplicate,true);
assert.equal((await post('/api/admin/growth/money',{...receipt,status:'settled',amount:2000})).status,409);
assert.equal((await post('/api/admin/growth/money',{...receipt,ref:'ci-fee-1',kind:'fee',status:'settled',amount:200})).status,201);
assert.equal((await post('/api/admin/growth/money',{...receipt,ref:'ci-unconfirmed',confirm:false})).status,400);
const fin=await (await get('/api/admin/growth')).json();assert.equal(fin.totals.net,800);assert.equal(fin.totals.pending,0);assert.equal(fin.campaigns[0].net,800);
const evo=await (await get('/api/admin/evolution')).json();assert.ok(evo.plan.actions.some(x=>x.kind==='growth'&&x.detail.includes('账本净额为正')));
console.log('Growth attribution and reconciliation passed (synthetic records only).');

const ai0=await (await get('/api/admin/ai')).json();assert.equal(ai0.enabled,false);assert.equal(ai0.bound,true);
assert.equal((await fetch(base+'/api/admin/ai',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await post('/api/admin/ai/settings',{enabled:true,confirm:false})).status,400);
assert.equal((await post('/api/admin/ai/topic',{topic:'手机号13800138000',confirm:true})).status,400);
assert.equal((await post('/api/admin/ai/topic',{topic:'办公室会议效率工具包',confirm:true})).status,201);
assert.equal((await (await post('/api/admin/ai/run',{confirm:true})).json()).state,'disabled');
assert.equal((await post('/api/admin/ai/settings',{enabled:true,confirm:true})).status,200);
const aiRun=await post('/api/admin/ai/run',{confirm:true});assert.equal(aiRun.status,200,await aiRun.clone().text());assert.equal((await aiRun.json()).state,'draft-created');
assert.equal((await (await post('/api/admin/ai/run',{confirm:true})).json()).duplicate,true);
const aiGoods=await (await get('/api/admin/goods')).json();assert.ok(aiGoods.goods.some(x=>x.mode==='workers-ai'&&x.state==='draft'));
assert.equal((await post('/api/admin/ai/settings',{enabled:false})).status,200);
console.log('AI workflow passed using deterministic mock, NOT live inference.');

const cd=await register('CI customer D');
assert.equal((await postCustomer('goods-feedback',{id:g.id,version:2,helpful:false},cc.cookie)).status,403);
for(const account of [ca,cc,cd]){
 assert.equal((await postCustomer('goods-claim',{id:g.id},account.cookie)).status,200);
 assert.equal((await postCustomer('goods-download',{id:g.id,version:2},account.cookie)).status,200);
 assert.equal((await postCustomer('goods-feedback',{id:g.id,version:2,helpful:false},account.cookie)).status,200);
}
const vm0=await (await get('/api/admin/versions')).json();assert.ok(vm0.metrics.some(x=>x.id===g.id&&x.no===3&&x.decision==='revise'));
assert.equal((await fetch(base+'/api/admin/versions',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await post('/api/admin/ai/settings',{enabled:true,confirm:true})).status,200);
const next=await fetch(base+'/__ci/next-day',{headers:auth});assert.equal(next.status,200,await next.clone().text());
const vm1=await (await get('/api/admin/versions')).json();assert.ok(vm1.memory.some(x=>x.gid===g.id&&x.no===3&&x.decision==='revise'));
const draft=vm1.revisions.find(x=>x.gid===g.id&&x.base_version===2);assert.equal(draft.state,'draft');
assert.equal((await postCustomer('goods-download',{id:g.id,version:3},ca.cookie)).status,404);
const approval={id:g.id,version:2,original:true,quality:true,claims:true,platform:true};
assert.equal((await post('/api/admin/versions/publish',{...approval,quality:false})).status,400);
assert.equal((await post('/api/admin/versions/publish',approval)).status,200);
assert.equal((await post('/api/admin/versions/publish',approval)).status,409);
const oldKit=await (await postCustomer('goods-download',{id:g.id,version:2},ca.cookie)).json();assert.equal(oldKit.version,2);
const currentKit=await (await postCustomer('goods-download',{id:g.id},ca.cookie)).json();assert.equal(currentKit.version,3);assert.notDeepEqual(currentKit.kit,oldKit.kit);
assert.equal((await postCustomer('goods-feedback',{id:g.id,version:3,helpful:true},ca.cookie)).status,200);
const vm2=await (await get('/api/admin/versions')).json();assert.ok(vm2.history.some(x=>x.gid===g.id&&x.version===2&&x.no===3));assert.ok(vm2.history.some(x=>x.gid===g.id&&x.version===3&&x.yes===1&&x.no===0));
assert.equal((await post('/api/admin/ai/settings',{enabled:false})).status,200);
console.log('Version evolution passed: actual version-specific feedback, mock AI revision, review, atomic promotion, preserved old downloads and memory.');

const coldResponse=await get('/__ci/cold-test');assert.equal(coldResponse.status,200,await coldResponse.clone().text());const cold=await coldResponse.json();
assert.equal(cold.users,0);assert.equal(cold.receipts,0);assert.equal(cold.result.state,'research-leads');assert.equal(cold.result.published,true);assert.equal(cold.pilots,1);assert.equal(cold.tasks,1);assert.equal(cold.page,200);assert.equal(cold.sitemap,true);assert.equal(cold.duplicate,true);
{const detail=await get('/p/'+g.id,false);assert.equal(detail.status,200);const html=await detail.text();assert.match(html,/SideDo/);assert.doesNotMatch(html,/拾用|AI SHOP FACTORY/);assert.match(html,/href="\/benefits"/);assert.match(html,/href="\/search"/);}
assert.equal((await get('/api/admin/cold',false)).status,401);
console.log('Cold-start passed in a separate empty local DB: zero users, mocked public leads, published preapproved sample, campaign, public page, no fake income.');

const cbx=base+'/__ci/commerce';
const ch={...auth,Origin:base,'Content-Type':'application/json'};
const cadmin=(p,d)=>fetch(cbx+p,d===undefined?{headers:auth}:{method:'POST',headers:ch,body:JSON.stringify(d)});
assert.equal((await cadmin('/api/admin/commerce/prepare',{})).status,200);
const shop=(await (await cadmin('/api/admin/commerce')).json());assert.equal(shop.offers.length,1);
const offer=shop.offers[0];assert.equal(offer.state,'draft');
const activate={id:offer.id,kit:offer.kit,price:990,checkout:'https://buy.stripe.com/CIFixtureNotARealLink',link_id:'plink_CIFixture',terms:'CI only, no real payment or customer',original:true,quality:true,price_confirmed:true,terms_confirmed:true,merchant_authorized:true};
assert.equal((await cadmin('/api/admin/commerce/activate',{...activate,merchant_authorized:false})).status,400);
assert.equal((await cadmin('/api/admin/commerce/activate',{...activate,checkout:'https://buy.stripe.com.evil.invalid/fixture'})).status,400);
assert.equal((await cadmin('/api/admin/commerce/activate',activate)).status,200);
async function commerceCustomer(n){
 const r=await fetch(cbx+'/api/customer/register',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({nickname:n,agree:true})});assert.equal(r.status,201,await r.clone().text());return r.headers.get('Set-Cookie').split(';')[0];
}
const buyer=await commerceCustomer('CI buyer'),other=await commerceCustomer('CI other');
const cp=(cookie,p,d)=>fetch(cbx+'/api/customer/'+p,{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(d)});
const o=await cp(buyer,'order-create',{id:offer.id});assert.equal(o.status,200,await o.clone().text());const order=await o.json();assert.equal(new URL(order.checkout).searchParams.get('client_reference_id'),order.id);
const again=await (await cp(buyer,'order-create',{id:offer.id})).json();assert.equal(again.id,order.id);
assert.equal((await cp(buyer,'order-download',{id:order.id})).status,403);
const event={id:'evt_CIFixturePaid',livemode:true,type:'checkout.session.completed',data:{object:{id:'cs_live_CIFixture',mode:'payment',payment_status:'paid',client_reference_id:order.id,payment_intent:'pi_CIFixture',currency:'cny',amount_total:990,payment_link:'plink_CIFixture'}}};
async function notify(e,valid=true){
 const raw=JSON.stringify(e),t=Math.floor(Date.now()/1000),key=await crypto.subtle.importKey('raw',new TextEncoder().encode('whsec_CI_fixture_not_a_real_secret'),{name:'HMAC',hash:'SHA-256'},false,['sign']),sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(t+'.'+raw))),x=>x.toString(16).padStart(2,'0')).join('');
 return fetch(cbx+'/api/payments/stripe',{method:'POST',headers:{'Stripe-Signature':'t='+t+',v1='+(valid?sig:'0'.repeat(64)),'Content-Type':'application/json'},body:raw});
}
assert.equal((await notify(event,false)).status,400);
assert.equal((await notify({...event,livemode:false})).status,400);
const wrong=structuredClone(event);wrong.id='evt_CIFixtureWrong';wrong.data.object.amount_total=100;assert.equal((await (await notify(wrong)).json()).review,true);
assert.equal((await cp(buyer,'order-download',{id:order.id})).status,403);
assert.equal((await notify(event)).status,200);
assert.equal((await (await notify(event)).json()).duplicate,true);
assert.equal((await cp(buyer,'order-download',{id:order.id})).status,200);
assert.equal((await cp(other,'order-download',{id:order.id})).status,403);
const dup=structuredClone(event);dup.id='evt_CIFixtureDuplicatePayment';dup.data.object.id='cs_live_CIFixtureDuplicate';dup.data.object.payment_intent='pi_CIFixtureDuplicate';assert.equal((await (await notify(dup)).json()).review,true);
const status=await (await cadmin('/api/admin/commerce')).json();assert.equal(status.totals.paid_orders,1);assert.equal(status.totals.paid_gross,990);
assert.equal((await (await cadmin('/api/admin/growth')).json()).totals.inflow,0);
assert.equal((await notify({id:'evt_CIFixtureRefund',livemode:true,type:'charge.refunded',data:{object:{payment_intent:'pi_CIFixture',currency:'cny',amount:990,amount_refunded:990}}})).status,200);
assert.equal((await cp(buyer,'order-download',{id:order.id})).status,403);
assert.equal((await cadmin('/api/admin/commerce/pause',{id:offer.id})).status,200);
assert.equal((await cp(other,'order-create',{id:offer.id})).status,503);
console.log('Commerce integration passed using signed synthetic provider events, NOT real checkout or money.');

const manualId=crypto.randomUUID(), manualKit={...g.kit,title:'手工创建的原创资料'};
const manualDraft={id:manualId,kit:manualKit};
assert.equal((await post('/api/admin/goods/draft',manualDraft)).status,201);
assert.equal((await post('/api/admin/goods/draft',manualDraft)).status,200);
assert.equal((await postCustomer('goods-download',{id:manualId},ca.cookie)).status,404);
assert.equal((await post('/api/admin/goods/revise',{...manualDraft,version:1})).status,200);
const manualApproval={id:manualId,version:1,original:true,quality:true,claims:true,platform:true};
assert.equal((await post('/api/admin/goods/publish',manualApproval)).status,409);
assert.equal((await post('/api/admin/goods/publish',{...manualApproval,version:2})).status,200);
assert.ok((await (await cust('catalog')).json()).goods.some(item=>item.id===manualId));
assert.equal((await postCustomer('goods-download',{id:manualId},ca.cookie)).status,403);
assert.equal((await postCustomer('goods-claim',{id:manualId},ca.cookie)).status,200);
const manualDelivery=await (await postCustomer('goods-download',{id:manualId},ca.cookie)).json();
assert.equal(manualDelivery.version,2);
assert.deepEqual(manualDelivery.kit,manualKit);
assert.equal((await postCustomer('goods-download',{id:manualId},cc.cookie)).status,403);
console.log('Manual goods draft, retry, version-bound review, publication, claim and isolated delivery passed.');
