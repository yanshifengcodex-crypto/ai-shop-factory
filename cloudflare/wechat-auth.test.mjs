import {test} from 'node:test';
import assert from 'node:assert/strict';
import {customer} from './customer.mjs';
import {initBenefits} from './benefits.mjs';
import {body, json} from './http.mjs';
import {openDB} from './domestic/sqlite.mjs';
import {initWechat, wechatRoute, exchangeWechatCode} from './wechat-auth.mjs';

const origin = 'https://aiwaik.cn';
const appid = 'wx1234567890abcdef';
const webAppid = 'wxfedcba0987654321';
const secret = 'a'.repeat(32);
const webSecret = 'b'.repeat(32);
const loginCode = {code: 'native-alice', consent: true};
const t = Math.floor(Date.now() / 1000);

function fixture(fetcher = provider) {
 const DB = openDB(':memory:');
 const env = {
  DB, SHOP_PASSWORD: 'ci-password-long-enough', SHOP_PUBLIC_REFRESH: '1',
  SHOP_WECHAT_ENABLED: '1', SHOP_WECHAT_APPID: appid, SHOP_WECHAT_SECRET: secret
 };
 const call = (path, options, host = origin, time = t) => {
  const req = new Request(host + '/api/wechat/' + path, options);
  return wechatRoute(req, env, new URL(req.url).pathname, fetcher, time);
 };
 const customerCall = (path, options) =>
  customer(new Request(origin + '/api/customer/' + path, options), env, {json, body});
 return {DB, env, call, customerCall};
}

function configureWeb(env) {
 Object.assign(env, {
  SHOP_WECHAT_WEB_APPID: webAppid,
  SHOP_WECHAT_WEB_SECRET: webSecret,
  SHOP_WECHAT_WEB_ORIGIN: origin
 });
}

function post(data, headers = {}) {
 return {method: 'POST', headers: {...headers, 'Content-Type': 'application/json'}, body: JSON.stringify(data)};
}

function bearer(token) { return {Authorization: 'Bearer ' + token}; }
function cookiePair(cookie) { return cookie.split(';', 1)[0]; }
function webSession(response) { return response.headers.getSetCookie().find(cookie => /^sf_user=[a-f0-9]{64};/.test(cookie)); }

async function provider(rawUrl, options) {
 const url = new URL(rawUrl);
 assert.equal(url.origin, 'https://api.weixin.qq.com');
 assert.equal(options.redirect, 'manual');
 assert.equal(url.searchParams.get('grant_type'), 'authorization_code');
 if (url.pathname === '/sns/jscode2session') {
  assert.equal(url.searchParams.get('appid'), appid);
  assert.equal(url.searchParams.get('secret'), secret);
  const code = url.searchParams.get('js_code');
  if (code === 'native-local') return Response.json({openid: 'native-local-id'});
  if (code === 'native-bob') return Response.json({openid: 'native-bob-id', unionid: 'union-bob-account'});
  if (code === 'native-alice-no-union') return Response.json({openid: 'native-alice-id'});
  if (code === 'native-conflict') return Response.json({openid: 'native-alice-id', unionid: 'union-bob-account'});
  assert.ok(['native-alice', 'native-alice-retry'].includes(code));
  return Response.json({openid: 'native-alice-id', unionid: 'union-alice-account', session_key: 'never-store-this'});
 }
 assert.equal(url.pathname, '/sns/oauth2/access_token');
 assert.equal(url.searchParams.get('appid'), webAppid);
 assert.equal(url.searchParams.get('secret'), webSecret);
 const code = url.searchParams.get('code');
 if (code === 'web-no-union') return Response.json({openid: 'web-no-union-id', access_token: 'never-store-this'});
 if (code === 'web-alice-no-union') return Response.json({openid: 'web-alice-id', access_token: 'never-store-this'});
 if (code === 'web-bob-code') {
  // This app's OpenID happens to equal Alice's native OpenID. Its UnionID is Bob's.
  return Response.json({openid: 'native-alice-id', unionid: 'union-bob-account', access_token: 'never-store-this'});
 }
 assert.equal(code, 'web-alice');
 return Response.json({openid: 'web-alice-id', unionid: 'union-alice-account', access_token: 'never-store-this'});
}

async function startWeb(call, next = '/resources?kit=kit-one#my') {
 const response = await call('web-start?' + new URLSearchParams({next}), {headers:{'Sec-Fetch-Site':'same-origin'}});
 assert.ok([302, 303].includes(response.status), 'web login must redirect to WeChat');
 const location = new URL(response.headers.get('Location'));
 assert.equal(location.origin + location.pathname, 'https://open.weixin.qq.com/connect/qrconnect');
 assert.equal(location.searchParams.get('response_type'), 'code');
 assert.equal(location.searchParams.get('scope'), 'snsapi_login');
 assert.equal(location.searchParams.get('appid'), webAppid);
 assert.equal(location.searchParams.get('redirect_uri'), origin + '/api/wechat/web-callback');
 assert.equal(location.searchParams.has('secret'), false);
 const state = location.searchParams.get('state');
 assert.match(state, /^[A-Za-z0-9_-]{24,256}$/);
 const cookie = response.headers.getSetCookie()[0];
 assert.match(cookie, /HttpOnly/i);
 assert.match(cookie, /SameSite=Lax/i);
 assert.match(cookie, /Secure/i);
 return {state, cookie: cookiePair(cookie)};
}

function finishWeb(call, challenge, code = 'web-alice') {
 return call('web-callback?' + new URLSearchParams({code, state: challenge.state}), {
  headers: challenge.cookie ? {Cookie: challenge.cookie} : {}
 });
}

test('WeChat access is gated independently and obsolete pairing is unavailable', async () => {
 let calls = 0;
 const {DB, env, call} = fixture(async () => { calls++; });
 try {
  assert.equal((await (await call('status')).json()).enabled, true);
  assert.equal((await (await call('status')).json()).web_login, false);
  assert.ok([404, 503].includes((await call('web-start')).status));
  assert.equal((await call('login', post({code: 'native-alice'}))).status, 400);
  assert.equal((await call('login', post({...loginCode, openid: 'injected-openid'}))).status, 400);
  for (const removed of ['pair', 'approve', 'binding', 'unlink', 'web-approve', 'web-complete']) {
   assert.ok([404, 410].includes((await call(removed, post({}))).status), removed);
  }
  configureWeb(env);
  assert.equal((await (await call('status')).json()).web_login, true);
  const workersOrigin = 'https://alternate.workers.dev';
  assert.ok([400, 403, 404, 503].includes((await call('web-start', {}, workersOrigin)).status));
  env.SHOP_WECHAT_ENABLED = '0';
  assert.equal((await (await call('status')).json()).enabled, false);
  assert.equal((await call('login', post(loginCode))).status, 503);
  assert.equal(calls, 0);
 } finally { DB.close(); }
});

test('native first sign-in creates one UID under concurrent requests without requiring email or UnionID', async () => {
 const {DB, call, customerCall} = fixture();
 try {
  const results = await Promise.all([
   call('login', post(loginCode)),
   call('login', post({code: 'native-alice-retry', consent: true}))
  ]);
  assert.deepEqual(results.map(response => response.status), [200, 200]);
  const [first, second] = await Promise.all(results.map(response => response.json()));
  assert.equal(first.state, 'signed-in');
  assert.equal(first.user.id, second.user.id);
  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.notEqual(first.token, second.token);
  assert.doesNotMatch(JSON.stringify(first), /never-store-this|union-alice-account|native-alice-id/);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n, 1);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_email_identities').first()).n, 0);
  const noUnion = await (await call('login', post({code: 'native-alice-no-union', consent: true}))).json();
  assert.equal(noUnion.user.id, first.user.id);
  const localOnly = await call('login', post({code: 'native-local', consent: true}));
  assert.equal(localOnly.status, 200);
  assert.notEqual((await localOnly.json()).user.id, first.user.id);

  const signed = {headers: bearer(first.token)};
  assert.equal((await (await call('me', signed)).json()).user.id, first.user.id);
  assert.equal((await customerCall('me', {headers: {Cookie: 'sf_user=' + first.token}})).status, 401);
  assert.equal((await call('logout', post({}, signed.headers))).status, 200);
  assert.equal((await call('me', signed)).status, 401);
  const secondSession = {headers: bearer(second.token)};
  assert.equal((await call('me', secondSession)).status, 200);
  await DB.prepare('DELETE FROM sf_users WHERE id=?').bind(first.user.id).run();
  assert.equal((await call('me', secondSession)).status, 401);
 } finally { DB.close(); }
});

test('official web login and native login resolve the same UID in both signup orders', async () => {
 const {DB, env, call, customerCall} = fixture();
 try {
  configureWeb(env);
  const native = await (await call('login', post(loginCode))).json();
  const browser = await startWeb(call);
  const landed = await finishWeb(call, browser);
  assert.ok([302, 303].includes(landed.status));
  const target = new URL(landed.headers.get('Location'), origin);
  assert.equal(target.href, origin + '/resources?kit=kit-one#my');
  const webCookie = webSession(landed);
  assert.ok(webCookie);
  assert.match(webCookie, /HttpOnly/i);
  assert.match(webCookie, /Secure/i);
  assert.notEqual(cookiePair(webCookie), 'sf_user=' + native.token);
  const webHeaders = {Cookie: cookiePair(webCookie)};
  const webUser = await (await customerCall('me', {headers: webHeaders})).json();
  assert.equal(webUser.user.id, native.user.id);
  assert.equal(webUser.user.auth_method, 'wechat');
  assert.equal((await call('me', {headers: bearer(cookiePair(webCookie).split('=')[1])})).status, 401);

  const bid = '12345678-1234-4234-8234-123456789abc';
  await initBenefits(DB);
  await DB.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)')
   .bind(bid, 'CI resource', 'CI provider', 'Synthetic summary', 'Synthetic conditions', 'ai', 'https://example.com', 'https://example.com/claim', 0, t + 3600, t).run();
  assert.equal((await call('benefit-save', post({id: bid, enabled: true}, bearer(native.token)))).status, 200);
  const saves = await (await customerCall('benefit-personal?include=1', {headers: webHeaders})).json();
  assert.deepEqual(saves.saved, [bid]);

  const existingWeb = await finishWeb(call, await startWeb(call), 'web-alice-no-union');
  const existingCookie = webSession(existingWeb);
  assert.ok(existingCookie);
  const existingUser = await (await customerCall('me', {headers: {Cookie: cookiePair(existingCookie)}})).json();
  assert.equal(existingUser.user.id, native.user.id);

  const bobWeb = await finishWeb(call, await startWeb(call), 'web-bob-code');
  const bobCookie = webSession(bobWeb);
  assert.ok(bobCookie);
  const bobWebUser = await (await customerCall('me', {headers: {Cookie: cookiePair(bobCookie)}})).json();
  const bobNative = await (await call('login', post({code: 'native-bob', consent: true}))).json();
  assert.notEqual(bobWebUser.user.id, native.user.id);
  assert.equal(bobWebUser.user.id, bobNative.user.id);
  const conflict = await call('login', post({code: 'native-conflict', consent: true}));
  assert.equal(conflict.status, 409);
  assert.equal((await (await call('me', {headers: bearer(native.token)})).json()).user.id, native.user.id);
  assert.equal((await (await call('me', {headers: bearer(bobNative.token)})).json()).user.id, bobNative.user.id);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n, 2);
 } finally { DB.close(); }
});

test('website callbacks bind to the initiating browser, use state once and never redirect off-site', async () => {
 let upstreamCalls = 0;
 const {DB, env, call} = fixture((...args) => { upstreamCalls++; return provider(...args); });
 try {
  configureWeb(env);
  const host = 'https://untrusted.test';
  const unsafe = await call('web-start?' + new URLSearchParams({next: host}));
  if ([302, 303].includes(unsafe.status)) {
   const location = new URL(unsafe.headers.get('Location'), origin);
   assert.equal(location.hostname, 'open.weixin.qq.com');
   const state = location.searchParams.get('state');
   const callbackCookie = cookiePair(unsafe.headers.getSetCookie()[0]);
   const result = await finishWeb(call, {state, cookie: callbackCookie});
   assert.equal(new URL(result.headers.get('Location'), origin).origin, origin);
  } else {
   assert.ok(unsafe.status >= 400 && unsafe.status < 500);
  }
  const baseline = upstreamCalls;
  const alice = await startWeb(call);
  const differentBrowser = await startWeb(call);
  for (const challenge of [
   {state: alice.state},
   {...alice, cookie: differentBrowser.cookie},
   {...alice, state: 'invalid-state-12345678901234567890'}
  ]) {
   assert.equal(webSession(await finishWeb(call, challenge)), undefined);
  }
  assert.equal(upstreamCalls, baseline);
  const concurrent = await Promise.all([finishWeb(call, alice), finishWeb(call, alice)]);
  assert.equal(concurrent.filter(webSession).length, 1);
  assert.equal(upstreamCalls, baseline + 1);
  assert.equal(webSession(await finishWeb(call, alice)), undefined);
  assert.equal(upstreamCalls, baseline + 1);
  const expired = await startWeb(call);
  const late = await call('web-callback?' + new URLSearchParams({code: 'web-alice', state: expired.state}), {
   headers: {Cookie: expired.cookie}
  }, origin, t + 901);
  assert.equal(webSession(late), undefined);
  assert.equal(upstreamCalls, baseline + 1);

  const before = (await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n;
  const noUnion = await finishWeb(call, await startWeb(call), 'web-no-union');
  assert.equal(webSession(noUnion), undefined);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n, before);
 } finally { DB.close(); }
});

test('an existing WeChat mapping retains its UID and enriches it for website OAuth', async () => {
 const {DB, env, call, customerCall} = fixture();
 try {
  configureWeb(env);
  await initWechat(DB);
  const uid = '11111111-1111-4111-8111-111111111111';
  const bytes = new TextEncoder().encode('waikuai-wechat-v1:' + appid + ':native-alice-id');
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
  await DB.prepare('INSERT INTO sf_users VALUES(?,?,?,?)').bind(uid, 'Old customer', 'fixture-key', t).run();
  await DB.prepare('INSERT INTO sf_email_identities VALUES(?,?)').bind('provider-subject', uid).run();
  await DB.prepare('INSERT INTO sf_wechat_identities VALUES(?,?,?)').bind(digest, uid, t).run();

  const signed = await (await call('login', post(loginCode))).json();
  assert.equal(signed.user.id, uid);
  const website = await finishWeb(call, await startWeb(call));
  const existing = await (await customerCall('me', {headers: {Cookie: cookiePair(webSession(website))}})).json();
  assert.equal(existing.user.id, uid);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users').first()).n, 1);
 } finally { DB.close(); }
});

test('native account deletion rechecks the current WeChat identity and revokes its sessions', async () => {
 const {DB, env, call, customerCall} = fixture();
 try {
  configureWeb(env);
  const native = await (await call('login', post(loginCode))).json();
  const web = await finishWeb(call, await startWeb(call));
  const cookie = cookiePair(webSession(web));
  const signed = bearer(native.token);
  assert.equal((await call('delete', post({code: 'native-alice', confirm: true}))).status, 401);
  assert.equal((await call('delete', post({code: 'native-alice', confirm: false}, signed))).status, 400);
  const mismatch = await call('delete', post({code: 'native-bob', confirm: true}, signed));
  assert.ok([401, 403, 409].includes(mismatch.status));
  assert.equal((await call('me', {headers: signed})).status, 200);
  assert.equal((await customerCall('me', {headers: {Cookie: cookie}})).status, 200);

  const deleted = await call('delete', post({code: 'native-alice', confirm: true}, signed));
  assert.equal(deleted.status, 200);
  assert.equal((await call('me', {headers: signed})).status, 401);
  assert.equal((await customerCall('me', {headers: {Cookie: cookie}})).status, 401);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_users WHERE id=?').bind(native.user.id).first()).n, 0);
 } finally { DB.close(); }
});

test('provider rejection is classified without exposing upstream details', async () => {
 const {DB, env} = fixture();
 const req = () => new Request(origin + '/api/wechat/login', post(loginCode));
 try {
  assert.deepEqual(await exchangeWechatCode(env, 'bad', provider), {failure: 'credential-rejected'});
  for (const [errcode, status, state] of [
   [40029, 401, 'credential-rejected'],
   [40125, 503, 'provider-configuration'],
   [45011, 429, 'provider-rate-limited'],
   [-1, 503, 'provider-unavailable']
  ]) {
   const response = await wechatRoute(req(), env, '/api/wechat/login',
    async () => Response.json({errcode, errmsg: 'private diagnostic', session_key: 'private session value'}), t);
   assert.equal(response.status, status);
   const data = await response.json();
   assert.equal(data.state, state);
   assert.deepEqual(Object.keys(data).sort(), ['error', 'state']);
   assert.doesNotMatch(JSON.stringify(data), /private|errcode/);
  }
  const transport = await exchangeWechatCode(env, loginCode.code, async () => { throw Error('private transport detail'); });
  assert.deepEqual(transport, {failure: 'provider-connection-failed', connection: 'other'});
  const malformed = await exchangeWechatCode(env, loginCode.code, async () => new Response('unexpected response'));
  assert.deepEqual(malformed, {failure: 'provider-response-error'});
  const redirect = await exchangeWechatCode(env, loginCode.code, async () => Response.redirect('https://example.test/other', 307));
  assert.deepEqual(redirect, {failure: 'provider-redirect'});
 } finally { DB.close(); }
});

test('default provider transport keeps the Workers global fetch receiver', async t => {
 const {DB, env} = fixture();
 try {
  t.mock.method(globalThis, 'fetch', function (url, options) {
   assert.equal(this, globalThis);
   return provider(url, options);
  });
  const req = new Request(origin + '/api/wechat/login', post(loginCode));
  const response = await wechatRoute(req, env, '/api/wechat/login');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).state, 'signed-in');
 } finally { DB.close(); }
});

test('native profile edits validate the nickname without accepting any other identity fields', async () => {
 const {DB,call}=fixture();
 try{
  assert.equal((await call('update-profile',post({nickname:'外快读者'}))).status,401);
  const login=await (await call('login',post(loginCode))).json();
  const headers=bearer(login.token);
  for(const input of [{nickname:'bad\u0000name'},{nickname:'abc',phone:'123'},{nickname:' '.repeat(50)}]){
   assert.equal((await call('update-profile',post(input,headers))).status,400);
  }
  const update=await call('update-profile',post({nickname:' 外快读者 '},headers));
  assert.equal(update.status,200);
  assert.deepEqual((await update.json()).user,{id:login.user.id,nickname:'外快读者',auth_method:'wechat',phone_enabled:false,phone_last4:null});
  assert.equal((await (await call('me',{headers})).json()).user.nickname,'外快读者');
 }finally{DB.close()}
});

test('native phone verification uses the app token, reserves the one-time code, and stores only the tail', async () => {
 let tokenCalls=0,phoneCalls=0;
 const accessToken='phone_fixture_token_only';
 const syntheticPhone='13800002649';
 const authorised='synthetic-authorised-phone-code';
 const expired='synthetic-expired-phone-code';
 const foreign='synthetic-foreign-phone-code';
 const {DB,env,call}=fixture((raw,options)=>{
  const url=new URL(raw);
  if(url.pathname==='/sns/jscode2session')return provider(raw,options);
  assert.equal(url.origin,'https://api.weixin.qq.com');
  assert.equal(options.method,'POST');
  assert.equal(options.redirect,'manual');
  const data=JSON.parse(options.body);
  if(url.pathname==='/cgi-bin/stable_token'){
   tokenCalls++;
   assert.equal(url.search,'');
   assert.deepEqual(data,{appid,secret,grant_type:'client_credential',force_refresh:false});
   return Response.json({access_token:accessToken,expires_in:7200});
  }
  assert.equal(url.pathname,'/wxa/business/getuserphonenumber');
  assert.equal(url.searchParams.get('access_token'),accessToken);
  assert.deepEqual(Object.keys(data),['code']);
  phoneCalls++;
  if(data.code===expired)return Response.json({errcode:40029});
  assert.ok([authorised,foreign].includes(data.code));
  return Response.json({errcode:0,phone_info:{purePhoneNumber:syntheticPhone,watermark:{appid:data.code===authorised?appid:webAppid}}});
 });
 try{
  const login=await (await call('login',post(loginCode))).json();
  const auth=bearer(login.token);
  assert.equal(login.user.phone_enabled,false);
  assert.equal((await call('verify-phone',post({code:authorised},auth))).status,503);
  env.SHOP_WECHAT_PHONE_ENABLED='1';
  assert.equal((await (await call('status')).json()).phone_enabled,true);
  assert.equal((await call('verify-phone',post({code:authorised}))).status,401);
  assert.equal((await call('verify-phone',post({code:authorised,phone:syntheticPhone},auth))).status,400);
  assert.equal(tokenCalls,0);
  assert.equal(phoneCalls,0);
  const replies=await Promise.all([call('verify-phone',post({code:authorised},auth)),call('verify-phone',post({code:authorised},auth))]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(await replies.find(r=>r.ok).json(),{phone_last4:'2649'});
  assert.equal(tokenCalls,1);
  assert.equal(phoneCalls,1);
  const stored=await DB.prepare('SELECT * FROM sf_wechat_verified_phones').first();
  assert.deepEqual({...stored},{uid:login.user.id,last4:'2649',verified_at:t});
  const me=await (await call('me',{headers:auth})).json();
  assert.equal(me.user.phone_last4,'2649');
  assert.equal(JSON.stringify(me).includes(syntheticPhone),false);
  const secondLogin=await (await call('login',post({code:'native-alice-retry',consent:true}))).json();
  assert.equal(secondLogin.user.phone_last4,'2649');
  assert.equal((await call('verify-phone',post({code:expired},auth))).status,422);
  assert.equal((await call('verify-phone',post({code:foreign},auth))).status,503);
  assert.equal(phoneCalls,3);
  assert.equal(tokenCalls,1);
  assert.equal((await call('me',{headers:auth})).status,200);
  assert.equal((await call('delete',post({code:'native-alice-retry',confirm:true},auth))).status,200);
  assert.equal(await DB.prepare('SELECT * FROM sf_wechat_verified_phones').first(),null);
 }finally{DB.close()}
});

test('phone consent cannot write if the native session is revoked during the provider call', async () => {
 let entered,release;
 const phoneEntered=new Promise(resolve=>{entered=resolve});
 const response=new Promise(resolve=>{release=resolve});
 const {DB,env,call}=fixture((raw,opts)=>{
  const path=new URL(raw).pathname;
  if(path==='/sns/jscode2session')return provider(raw,opts);
  if(path==='/cgi-bin/stable_token')return Response.json({access_token:'synthetic_rule_token',expires_in:7200});
  assert.equal(path,'/wxa/business/getuserphonenumber');
  entered();
  return response;
 });
 try{
  env.SHOP_WECHAT_PHONE_ENABLED='1';
  const login=await (await call('login',post(loginCode))).json();
  const auth=bearer(login.token);
  const pending=call('verify-phone',post({code:'fixture-phone-revoked'},auth));
  await phoneEntered;
  assert.equal((await call('logout',post({},auth))).status,200);
  release(Response.json({errcode:0,phone_info:{purePhoneNumber:'13800000143',watermark:{appid}}}));
  assert.equal((await pending).status,401);
  assert.equal(await DB.prepare('SELECT * FROM sf_wechat_verified_phones').first(),null);
 }finally{DB.close()}
});
