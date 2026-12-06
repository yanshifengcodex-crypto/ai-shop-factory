import assert from 'node:assert/strict';
const base='http://127.0.0.1:18765', auth={Authorization:'Basic '+btoa('shop:ci-local-test-password-123')};
async function get(path,authorized=true){return fetch(base+path,{headers:authorized?auth:{}})}
async function post(path,data){return fetch(base+path,{method:'POST',headers:{...auth,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)})}
assert.equal((await get('/health',false)).status,200);
assert.match(await (await get('/',false)).text(),/登录商品工厂/);
const login=await fetch(base+'/login',{method:'POST',redirect:'manual',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'shop',password:'ci-local-test-password-123'})});assert.equal(login.status,303);const cookie=login.headers.get('Set-Cookie').split(';')[0];
const fallback=await fetch(base+'/login',{method:'POST',redirect:'manual',headers:{Origin:'null','Sec-Fetch-Site':'same-origin','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'shop',password:'ci-local-test-password-123'})});assert.equal(fallback.status,303);assert.equal((await fetch(base+'/api/projects',{headers:{Cookie:cookie}})).status,200);
assert.equal((await get('/defect_tracker.html',false)).status,401);
const home=await get('/');assert.equal(home.status,200);assert.match(await home.text(),/云端体验/);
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
