import assert from 'node:assert/strict';
const base='http://127.0.0.1:18765', auth={Authorization:'Basic '+btoa('shop:ci-local-test-password-123')};
async function get(path,authorized=true){return fetch(base+path,{headers:authorized?auth:{}})}
async function post(path,data){return fetch(base+path,{method:'POST',headers:{...auth,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)})}
assert.equal((await get('/health',false)).status,200);
assert.match(await (await get('/',false)).text(),/把生活里的/);
assert.match(await (await get('/admin',false)).text(),/登录商品工厂/);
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
const guests=await (await cust('catalog')).json();assert.equal(guests.registered,false);assert.equal(guests.products.length,2);
async function register(nickname){const r=await postCustomer('register',{nickname,agree:true});assert.equal(r.status,201,await r.clone().text());const j=await r.json();assert.match(j.access_key,/^sf_[a-f0-9]{64}$/);return {key:j.access_key,cookie:r.headers.get('Set-Cookie').split(';')[0],uid:j.user.id}}
const ca=await register('CI customer A'),cb=await register('CI customer B'),cc=await register('CI customer C');
assert.notEqual(ca.uid,cb.uid);
assert.equal((await fetch(base+'/api/projects',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await fetch(base+'/api/admin/evolution',{headers:{Cookie:ca.cookie}})).status,401);
assert.equal((await postCustomer('entry',{product:'home',label:'before claim',note:'',status:'待反馈'},ca.cookie)).status,403);
for(const account of [ca,cb,cc]){
 assert.equal((await postCustomer('claim',{product:'home'},account.cookie)).status,200);
 assert.equal((await postCustomer('vote',{topic:'career'},account.cookie)).status,200);
 assert.equal((await postCustomer('request',{topic:'CI custom demand',consent:true},account.cookie)).status,200);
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
const result=await evolution.json();assert.equal(result.spend,0);assert.equal(result.generated_sales,0);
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
