import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initBenefits,personalBenefits} from './benefits.mjs';
import {json} from './http.mjs';
import {openDB} from './domestic/sqlite.mjs';
import {initWechat,wechatRoute,exchangeWechatCode} from './wechat-auth.mjs';
const origin='https://aiwaik.cn',appid='wx1234567890abcdef',secret='a'.repeat(32),t=Math.floor(Date.now()/1000);
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const mock=async(url,opts)=>{const u=new URL(url);assert.equal(u.hostname,'api.weixin.qq.com');assert.equal(u.pathname,'/sns/jscode2session');assert.equal(u.searchParams.get('appid'),appid);assert.equal(opts.redirect,'manual');return Response.json({openid:u.searchParams.get('js_code')==='code-other'?'other-openid-123':'valid-openid-123',session_key:'never-store-this'})};
function req(op,method='GET',d=null,headers={}){return new Request(origin+'/api/wechat/'+op,{method,headers:{...headers,...(d?{'Content-Type':'application/json'}:{})},body:d?JSON.stringify(d):undefined})}
test('disabled feature fails closed and makes no provider request',async()=>{let called=false;const p=await wechatRoute(req('login','POST',{code:'valid-code',consent:true}),{},'/api/wechat/login',async()=>{called=true});assert.equal(p.status,503);assert.equal(called,false);assert.equal((await (await wechatRoute(req('status'),{},'/api/wechat/status')).json()).enabled,false)});
test('existing email identity binding, scoped sessions, conflict, logout and cascade',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:'ci-password-long-enough',SHOP_WECHAT_ENABLED:'1',SHOP_WECHAT_APPID:appid,SHOP_WECHAT_SECRET:secret};
 const call=(op,method='GET',d=null,headers={})=>wechatRoute(req(op,method,d,headers),env,'/api/wechat/'+op,mock,t);
 const uid='11111111-1111-4111-8111-111111111111',uid2='22222222-2222-4222-8222-222222222222',cookie='b'.repeat(64),cookie2='c'.repeat(64);
 try{
  await initWechat(DB);
  for(const [id,key,c] of [[uid,'one',cookie],[uid2,'two',cookie2]]){
   await DB.prepare('INSERT INTO sf_users VALUES(?,?,?,?)').bind(id,'CI fixture',key,t).run();
   await DB.prepare('INSERT INTO sf_email_identities VALUES(?,?)').bind('provider-'+key,id).run();
   await DB.prepare('INSERT INTO sf_sessions VALUES(?,?,?)').bind(await sha(c),id,t+3600).run();
  }
  const code={code:'valid-code',consent:true},web={Origin:origin,Cookie:'sf_user='+cookie},other={Origin:origin,Cookie:'sf_user='+cookie2};
  assert.equal((await call('login','POST',code)).status,409);
  const p=await (await call('pair','POST',code)).json();assert.match(p.code,/^[a-f0-9]{32}$/);
  assert.equal((await call('approve','POST',{code:p.code,confirm:true})).status,403);
  assert.equal((await call('approve','POST',{code:p.code,confirm:true},{...web,Origin:'https://evil.test'})).status,403);
  assert.equal((await call('approve','POST',{code:p.code,confirm:true},web)).status,200);
  assert.equal((await call('approve','POST',{code:p.code,confirm:true},other)).status,409);
  const l=await (await call('login','POST',code)).json();assert.equal(l.user.id,uid);assert.match(l.token,/^[a-f0-9]{64}$/);assert.equal(JSON.stringify(l).includes('session_key'),false);
  const bearer={Authorization:'Bearer '+l.token};
  assert.equal((await (await call('me','GET',null,bearer)).json()).user.id,uid);
  assert.equal((await call('binding','GET',null,{Cookie:'sf_user='+l.token})).status,401);
  assert.equal((await call('benefit-personal','GET',null,bearer)).status,200);
  assert.equal((await call('benefit-save','POST',{id:'missing',enabled:true},bearer)).status,400);
  const bid='12345678-1234-4234-8234-123456789abc';
  assert.equal((await call('benefit-save','POST',{id:bid,enabled:true},bearer)).status,404);
  await initBenefits(DB);
  await DB.prepare('INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)').bind(bid,'CI resource','CI provider','Synthetic summary','Synthetic conditions','ai','https://example.com','https://example.com/claim',0,t+3600,t).run();
  assert.equal((await call('benefit-save','POST',{id:bid,enabled:true},bearer)).status,200);
  const webRead=await (await personalBenefits(DB,uid,'benefit-personal','GET',{include:'1'},json,t)).json();
  assert.deepEqual(webRead.saved,[bid]);
  assert.deepEqual((await (await personalBenefits(DB,uid2,'benefit-personal','GET',{include:'1'},json,t)).json()).saved,[]);
  await personalBenefits(DB,uid,'benefit-save','POST',{id:bid,enabled:false},json,t);
  assert.deepEqual((await (await call('benefit-personal','GET',null,bearer)).json()).saved,[]);
  const expired=await (await call('pair','POST',{code:'code-other',consent:true})).json();
  await DB.prepare('UPDATE sf_wechat_pairs SET expires=? WHERE code_hash=?').bind(t-1,await sha(expired.code)).run();
  assert.equal((await call('approve','POST',{code:expired.code,confirm:true},other)).status,409);
  const next=await (await call('pair','POST',{code:'code-other',consent:true})).json();
  assert.equal((await call('approve','POST',{code:next.code,confirm:true},web)).status,409);
  assert.equal((await call('logout','POST',{},bearer)).status,200);assert.equal((await call('me','GET',null,bearer)).status,401);
  const l2=await (await call('login','POST',code)).json();await DB.prepare('DELETE FROM sf_sessions WHERE uid=? AND token_hash<>?').bind(uid,await sha(cookie)).run();
  assert.equal((await call('me','GET',null,{Authorization:'Bearer '+l2.token})).status,401);
  const l3=await (await call('login','POST',code)).json();
  assert.equal((await call('unlink','POST',{confirm:true},web)).status,200);
  assert.equal((await call('me','GET',null,{Authorization:'Bearer '+l3.token})).status,401);
  assert.equal((await call('login','POST',code)).status,409);
  const p2=await (await call('pair','POST',code)).json();assert.equal((await call('approve','POST',{code:p2.code,confirm:true},web)).status,200);
  await DB.prepare('DELETE FROM sf_users WHERE id=?').bind(uid).run();
  assert.equal((await call('login','POST',code)).status,409);
  assert.equal((await DB.prepare('SELECT COUNT(*) n FROM sf_wechat_identities').first()).n,0);
 }finally{DB.close()}
});
test('provider rejection is classified without exposing upstream details',async()=>{
 const DB=openDB(':memory:');
 const env={DB,SHOP_PASSWORD:'ci-password-long-enough',SHOP_WECHAT_ENABLED:'1',SHOP_WECHAT_APPID:appid,SHOP_WECHAT_SECRET:secret};
 try{
  assert.deepEqual(await exchangeWechatCode(env,'bad',mock),{failure:'credential-rejected'});
  const input={code:'valid-code',consent:true};
  for(const [errcode,status,state] of [
   [40029,401,'credential-rejected'],
   [40125,503,'provider-configuration'],
   [45011,429,'provider-rate-limited'],
   [-1,503,'provider-unavailable']
  ]){
   const response=await wechatRoute(req('login','POST',input),env,'/api/wechat/login',
    async()=>Response.json({errcode,errmsg:'private diagnostic',session_key:'private session value'}),t);
   assert.equal(response.status,status);
   const data=await response.json();
   assert.equal(data.state,state);
   assert.deepEqual(Object.keys(data).sort(),['error','state']);
   assert.doesNotMatch(JSON.stringify(data),/private|errcode/);
  }
  const transport=await exchangeWechatCode(env,input.code,async()=>{throw Error('private transport detail')});
  assert.deepEqual(transport,{failure:'provider-connection-failed',connection:'other'});
  const malformed=await exchangeWechatCode(env,input.code,async()=>new Response('unexpected response'));
  assert.deepEqual(malformed,{failure:'provider-response-error'});
  const redirect=await exchangeWechatCode(env,input.code,async()=>Response.redirect('https://example.test/other',307));
  assert.deepEqual(redirect,{failure:'provider-redirect'});
 }finally{DB.close()}
});

test('a linked mini program user can approve one browser session without sharing the native bearer',async()=>{
 const DB=openDB(':memory:'),env={DB,SHOP_PASSWORD:'ci-password-long-enough',SHOP_WECHAT_ENABLED:'1',SHOP_WECHAT_APPID:appid,SHOP_WECHAT_SECRET:secret};
 const uid='11111111-1111-4111-8111-111111111111',initialCookie='b'.repeat(64);
 const web={Origin:origin};
 const call=(op,data,headers={})=>wechatRoute(req(op,'POST',data,headers),env,'/api/wechat/'+op,mock,t);
 try{
  await initWechat(DB);
  await DB.prepare('INSERT INTO sf_users VALUES(?,?,?,?)').bind(uid,'Fixture','key',t).run();
  await DB.prepare('INSERT INTO sf_email_identities VALUES(?,?)').bind('email-fixture',uid).run();
  await DB.prepare('INSERT INTO sf_sessions VALUES(?,?,?)').bind(await sha(initialCookie),uid,t+3600).run();
  const email={...web,Cookie:'sf_user='+initialCookie};
  const nativeLogin={code:'valid-code',consent:true};
  const link=await (await call('pair',nativeLogin)).json();
  assert.equal((await call('approve',{code:link.code,confirm:true},email)).status,200);
  const native=await (await call('login',nativeLogin)).json();
  const bearer={Authorization:'Bearer '+native.token};
  assert.equal((await call('web-start',{}, {Origin:'https://elsewhere.test'})).status,403);
  const opened=await call('web-start',{},web);
  const {code}=await opened.json();
  assert.match(code,/^[a-f0-9]{12}$/);
  assert.match(opened.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  const browser={...web,Cookie:opened.headers.get('set-cookie').split(';')[0]};
  assert.equal((await call('web-complete',{},browser)).status,409);
  assert.equal((await call('web-approve',{code,confirm:true})).status,401);
  assert.equal((await call('web-approve',{code,confirm:false},bearer)).status,400);
  assert.equal((await call('web-approve',{code,confirm:true},bearer)).status,200);
  assert.equal((await call('web-complete',{},web)).status,401);
  const finished=await call('web-complete',{},browser);
  assert.equal(finished.status,200);
  const [session,clear]=finished.headers.getSetCookie();
  assert.match(session,/^sf_user=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Strict/);
  assert.match(clear,/^sf_wx_browser=;.*Max-Age=0/);
  assert.notEqual(session.split(';')[0],'sf_user='+native.token);
  assert.equal((await call('web-complete',{},browser)).status,409);
  const signedWeb={...web,Cookie:session.split(';')[0]};
  assert.equal((await wechatRoute(req('binding','GET',null,signedWeb),env,'/api/wechat/binding',mock,t)).status,200);
  assert.equal((await call('unlink',{confirm:true},signedWeb)).status,403);
  assert.equal((await call('unlink',{confirm:true},email)).status,200);
  assert.equal((await wechatRoute(req('binding','GET',null,signedWeb),env,'/api/wechat/binding',mock,t)).status,401);
 }finally{DB.close()}
});


test('default provider transport keeps the Workers global fetch receiver',async t=>{
 const DB=openDB(':memory:');
 const env={DB,SHOP_PASSWORD:'ci-password-long-enough',SHOP_WECHAT_ENABLED:'1',SHOP_WECHAT_APPID:appid,SHOP_WECHAT_SECRET:secret};
 try{
  t.mock.method(globalThis,'fetch',function(url,options){
   assert.equal(this,globalThis);
   return mock(url,options);
  });
  const response=await wechatRoute(req('login','POST',{code:'valid-code',consent:true}),env,'/api/wechat/login');
  assert.equal(response.status,409);
  assert.deepEqual(await response.json(),{state:'binding-required'});
 }finally{DB.close()}
});
