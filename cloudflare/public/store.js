'use strict';
const $=id=>document.getElementById(id);
const campaignCode=/^[a-z0-9][a-z0-9-]{2,31}$/;
const campaignFromURL=new URLSearchParams(location.search).get('ref')||'';
let campaignRef=campaignCode.test(campaignFromURL)?campaignFromURL:'';
try{
 const firstTouch=sessionStorage.getItem('sidedo-campaign')||'';
 if(campaignCode.test(firstTouch))campaignRef=firstTouch;
 else if(campaignRef)sessionStorage.setItem('sidedo-campaign',campaignRef);
}catch{
 // A campaign can still be attributed on the landing page when storage is disabled.
}

let emailView='login',wechatWebsiteReady=false,webWechatStatusRequest;
let publicRefresh=false,user=null,products=[],topics=[],votes=[],active=null,entries=[],busy=false,key='',ready=false,resumeView=null,historyEpoch=0,emailAuthReady=false,emailDeleteReady=false,emailAuthMode='legacy',registrationOpen=false,securitySnapshot=null;
async function api(path,data){const r=await fetch('/api/customer/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let j;try{j=await r.json()}catch{throw Error('服务返回异常，请稍后重试')}if(!r.ok){const e=Error(j.error||'操作失败');e.status=r.status;throw e}return j}
function el(tag,s,cls){const e=document.createElement(tag);e.textContent=s;if(cls)e.className=cls;return e}
function button(s,fn,cls='secondary'){const b=el('button',s,cls);b.type='button';b.onclick=fn;return b}
function say(s){$('notice').textContent=s}
function renderWechatAccount(){
 const wechatUser=user?.auth_method==='wechat';
 $('wechatMemberSettings').hidden=!wechatUser;
 $('wechatDelete').hidden=!wechatWebsiteReady;
 $('wechatDeleteUnavailable').hidden=wechatWebsiteReady;
 $('wechatLogin').hidden=!wechatWebsiteReady||!!user||emailView!=='login';
 if(!$('wechatLogin').hidden){
  const next=location.pathname+location.search+'#my';
  $('wechatLoginLink').href='/api/wechat/web-start?'+new URLSearchParams({next});
 }
}
function refreshWechatStatus(){
 if(webWechatStatusRequest)return;
 webWechatStatusRequest=fetch('/api/wechat/status',{cache:'no-store'})
  .then(response=>{if(!response.ok)throw Error();return response.json()})
  .then(status=>{wechatWebsiteReady=status.web_login===true;renderWechatAccount()})
  .catch(()=>{webWechatStatusRequest=undefined});
}
function showWechatNotice(){
 const where=new URL(location.href);
 const error=where.searchParams.get('wechat_error');
 const messages={
  cancelled:'微信授权已取消，你可以重新扫码。',
  unavailable:'暂时无法完成微信授权，请稍后重试。',
  identity:'无法确认外快账号，请重新扫码，或使用已验证的邮箱登录。',
  session:'微信授权或登录会话已失效，请重新操作。'
 };
 if(!Object.hasOwn(messages,error))return;
 $('wechatNotice').textContent=messages[error];
 $('wechatNotice').hidden=false;
 where.searchParams.delete('wechat_error');
 history.replaceState(history.state,'',where);
}
$('wechatDelete').onsubmit=e=>{
 e.preventDefault();
 if(!ready||busy||!wechatWebsiteReady||user?.auth_method!=='wechat')return;
 // Use top-level navigation for OAuth. The site's form-action policy stays same-origin.
 const form=e.currentTarget;
 location.assign(form.action+'?'+new URLSearchParams(new FormData(form)));
};
showWechatNotice();
function accountButtons(){$('emailDelete').querySelector('button').disabled=busy||!ready||!emailDeleteReady||user?.auth_method!=='email';$('wechatDelete').querySelector('button').disabled=busy||!ready;const migrationEnabled=!!user&&!['email','wechat'].includes(user.auth_method)&&ready&&emailAuthReady&&registrationOpen&&!key&&!busy;for(const form of [$('emailLinkStart'),$('emailLinkFinish')])form.querySelector('button[type=submit]').disabled=!migrationEnabled;$('profileForm').querySelector('button').disabled=busy||!ready||!user;$('readSessions').disabled=busy||!ready||!user;$('revokeSessions').disabled=busy||!ready||!user||!(securitySnapshot?.other_sessions>0);for(const b of document.querySelectorAll('#emailAuth form button[type=submit]'))b.disabled=busy||!ready||!emailAuthReady||(!registrationOpen&&['emailRegister','emailVerify'].includes(b.form.id));$('emailResend').disabled=busy||!ready||!emailAuthReady||!registrationOpen;$('catalogRetry').disabled=busy;$('rotateKey').querySelector('button').disabled=busy||!ready||!!key;$('loadHistory').disabled=busy||!ready||!user;for(const id of ['register','login'])$(id).querySelector('button.primary').disabled=busy||!ready;$('accountRetry').disabled=busy;$('accountResumeButton').disabled=busy||!!key||!ready}
const routes={'/account':'my','/resources':'goods','/tools':'catalog','/orders':'premium','/request':'demand'};
const sections=new Set(['my','goods','catalog','premium','demand','help','privacy']);
function routeView(){const hash=location.hash.slice(1);if(hash==='sf-main'&&document.body.dataset.storeView)return;const requested=sections.has(hash)?hash:routes[location.pathname]||'home';const view=publicRefresh&&requested==='premium'?'my':requested;const main=document.querySelector('main');document.body.dataset.storeView=view;document.title=({home:'外快 · AI 副业平台',my:'个人空间',goods:'免费资料 · 外快资料库',catalog:'工具',premium:'订单与交付',demand:'需求征集',help:'使用帮助',privacy:'数据与使用说明'})[view]+(view==='home'?'':' · 外快');for(const child of main.children)if(!['notice','catalogConnection'].includes(child.id))child.hidden=sections.has(child.id)?child.id!==view:view!=='home';if(view==='home'){const demand=main.querySelector('.sf-demand-strip');if(demand)demand.after($('notice'))}else main.prepend($('notice'));for(const a of document.querySelectorAll('.nav nav a')){const target=a.getAttribute('href');if(target==='#'+view||target===Object.keys(routes).find(k=>routes[k]===view))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}const brand=document.querySelector('.nav .brand');if(view==='home')brand?.setAttribute('aria-current','page');else brand?.removeAttribute('aria-current');if(view!=='home'&&hash!=='sf-main')window.scrollTo({top:0,behavior:'instant'});document.dispatchEvent(new CustomEvent('sf-store-view',{detail:{view}}));if(view==='my'){renderWechatAccount();refreshWechatStatus()}}
window.addEventListener('hashchange',routeView);routeView();
for(const b of document.querySelectorAll('[data-account-jump]'))b.addEventListener('click',()=>{const target=document.getElementById(b.dataset.accountJump);if(!target||document.body.dataset.storeView!=='my')return;target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'})});
const resumeLabels={catalog:'继续领取工具',goods:'继续领取资料',premium:'继续查看订单',demand:'继续提交需求'};
// A public resource ID in the URL preserves the intended destination across an auth-page refresh.
if(location.pathname==='/resources'&&location.hash==='#my'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(new URLSearchParams(location.search).get('kit')||''))resumeView='goods';
function requireLogin(view,message){resumeView=Object.hasOwn(resumeLabels,view)?view:null;location.hash='my';routeView();say(message);account()}
document.addEventListener('sf-login-required',e=>requireLogin(e.detail?.view,e.detail?.message||'请先登录个人空间'));
$('accountResumeButton').onclick=()=>{if(!resumeView||key)return;const view=resumeView;resumeView=null;location.hash=view;routeView();account()};
const quick=$('quickDemand');if(quick)quick.addEventListener('submit',e=>{e.preventDefault();const topic=$('quickDemandText').value.trim();if(!topic)return;const form=$('request');form.elements.topic.value=topic.slice(0,form.elements.topic.maxLength>0?form.elements.topic.maxLength:120);location.hash='demand';routeView();form.elements.topic.focus();demandCount()});
let homeFilter='all';function renderHomeFilter(){const grid=document.querySelector('.intel-home-grid');if(!grid)return;let n=0;for(const c of grid.querySelectorAll('.intel-home-item')){c.hidden=homeFilter!=='all'&&c.dataset.evidence!==homeFilter;if(!c.hidden)n++}const empty=$('homeFilterEmpty');if(empty)empty.hidden=n>0;for(const b of document.querySelectorAll('[data-home-filter]'))b.setAttribute('aria-pressed',String(b.dataset.homeFilter===homeFilter))}
for(const b of document.querySelectorAll('[data-home-filter]'))b.onclick=()=>{homeFilter=b.dataset.homeFilter;renderHomeFilter()};document.addEventListener('sf-editorial-loaded',renderHomeFilter);
async function run(fn){if(busy){say('正在处理，请勿重复提交。');return}busy=true;accountButtons();try{say('');await fn()}catch(e){if(e.status===401&&user){user=null;votes=[];ready=false;products=[];key='';$('newKey').textContent='';account();cards();counts({});document.dispatchEvent(new CustomEvent('sf-account-change',{detail:{goods:[],offers:[],registered:false}}));offline();location.hash='my';routeView();say('登录已失效，请重试连接后重新登录。')}else say(e.message)}finally{busy=false;accountButtons()}}
const data=id=>Object.fromEntries(new FormData($(id)));
function account(){const on=!!user;$('profileNickname').value=on?user.nickname:'';securitySnapshot=null;$('sessionStatus').textContent='尚未读取登录会话。';const nav=$('accountNav');if(nav)nav.textContent=on?'个人空间':'登录 / 注册';$('guest').hidden=on;$('member').hidden=!on;$('accountBadge').textContent=on?'已登录':'游客';const emailMember=on&&user.auth_method==='email';const legacyMember=on&&!['email','wechat'].includes(user.auth_method);$('emailMigration').hidden=!legacyMember;$('emailMigrationReady').textContent=emailAuthReady&&registrationOpen?'可使用已验证的新邮箱升级旧账号。':'邮箱迁移服务暂未开放。';$('emailLinkStart').reset();$('emailLinkFinish').reset();syncMigrationMethod();$('emailMigrationMessage').textContent='';$('emailMemberSettings').hidden=!emailMember;$('emailDeleteReady').textContent=emailDeleteReady?'需要重新验证邮箱和密码。':'注销服务暂不可用。请勿在需求反馈中提交邮箱、密码或其他敏感信息。';$('emailDelete').reset();$('rotateKey').closest('details').hidden=!legacyMember;$('deleteAccount').closest('details').hidden=!legacyMember;$('wechatDelete').reset();renderWechatAccount();$('welcome').textContent=on?'你好，'+user.nickname+'。':'';$('accountResume').hidden=!(on&&resumeView);const kit=new URLSearchParams(location.search).get('kit')||'';const resumeGoods=resumeView==='goods'&&location.pathname==='/resources'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(kit);$('guestResume').hidden=on||!resumeGoods;$('guestResumeLink').href=resumeGoods?'/resources?kit='+encodeURIComponent(kit):'/resources';$('accountResumeText').textContent=resumeView?resumeLabels[resumeView]:'';accountButtons();if(!on){clearHistory();$('rotateKey').reset();$('deleteAccount').reset();active=null;entries=[];$('tool').hidden=true;$('entries').replaceChildren();$('keyBox').hidden=true}}
let toolFilter=new URLSearchParams(location.search).get('view')==='claimed'?'claimed':'all';
const toolSearch=$('toolSearch');toolSearch.value=(new URLSearchParams(location.search).get('q')||'').slice(0,100);const toolFilters=[...document.querySelectorAll('[data-tool-filter]')];
toolSearch.addEventListener('input',cards);for(const b of toolFilters)b.onclick=()=>{toolFilter=b.dataset.toolFilter;cards()};
const demandInput=$('request').elements.topic;function demandCount(){$('requestCount').textContent=demandInput.value.length+' / 80'}demandInput.addEventListener('input',demandCount);
// One-time, same-tab draft handoff; nothing is submitted until the user uses the existing form.
if(location.pathname==='/request'){try{const raw=sessionStorage.getItem('sf-demand-prefill');sessionStorage.removeItem('sf-demand-prefill');if(raw){const draft=JSON.parse(raw);if(typeof draft.topic==='string'&&Number.isFinite(draft.created)&&Date.now()>=draft.created&&Date.now()-draft.created<600000&&!demandInput.value){demandInput.value=draft.topic.trim().slice(0,80);demandCount()}}}catch{/* No storage permission: ordinary request form still works. */}}
function toolIcon(id){
 const ns='http://www.w3.org/2000/svg',wrap=el('div','','picon sf-tool-symbol'),svg=document.createElementNS(ns,'svg');wrap.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
 const paths=id==='home'?['M3 10.5 12 3l9 7.5','M5 10v10h14V10','M9 15l2 2 4-4']:id==='renovation'?['M6 3h12v18l-3-2-3 2-3-2-3 2Z','M9 8l3 3 3-3','M12 11v6M9.5 13h5M9.5 15h5']:['M7 4h10a2 2 0 0 1 2 2v14H5V6a2 2 0 0 1 2-2Z','M9 4V2h6v2','M8 12l2 2 5-5','M8 17h8'];
 for(const d of paths){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path)}wrap.append(svg);return wrap;
}
function cards(){
 const q=toolSearch.value.trim().toLowerCase(),shown=products.filter(p=>(toolFilter==='all'||p.claimed)&&[p.name,p.description,p.tag].join(' ').toLowerCase().includes(q));
 for(const b of toolFilters)b.setAttribute('aria-pressed',String(b.dataset.toolFilter===toolFilter));
 $('toolCount').textContent=ready?'显示 '+shown.length+' / '+products.length+' 个工具':'工具目录尚未连接';
 $('cards').replaceChildren();$('catalogEmpty').hidden=shown.length>0;$('catalogEmpty').textContent=ready?(toolFilter==='claimed'&&!user?'登录后可查看已领取工具。':'暂无符合条件的工具。'):'正在连接工具目录，请稍后或重新连接。';
 for(const p of shown){const d=el('article','','card sf-tool-card'),top=el('div','','sf-tool-card-top');top.append(toolIcon(p.id),el('span',p.claimed?'已领取':p.tag,'tag'));d.append(top,el('h3',p.name),el('p',p.description));
 if(p.id==='sidecheck'&&!user){const sample=el('a','免费体验（无需注册）','primary');sample.href='/practice?route=check';d.append(sample)}
 d.append(button(p.claimed?'打开我的工具':p.id==='sidecheck'&&!user?'登录领取正式工具':p.cta,()=>run(async()=>{if(!user){requireLogin('catalog','请先注册或登录，再免费领取。');return}if(!p.claimed){await api('claim',{product:p.id});await refresh()}await openTool(p.id);location.hash='my'}),'primary'));$('cards').append(d)}
 $('claimed').replaceChildren();for(const p of products.filter(x=>x.claimed))$('claimed').append(button(p.name,()=>run(()=>openTool(p.id)),p.id===active?'active':'secondary'));
 if(!products.some(p=>p.claimed))$('claimed').append(el('p','还没有领取工具，去工具集选一个开始使用吧。','muted'));
 $('votes').replaceChildren();$('voteEmpty').hidden=topics.length>0;demandCount();for(const t of topics)$('votes').append(button(t.name+(votes.includes(t.id)?' · 已投票':''),()=>run(async()=>{if(!user){requireLogin('demand','登录后可以投票。');return}await api('vote',{topic:t.id});await refresh();say('需求已记录')}),votes.includes(t.id)?'active':'secondary'))
}
function clearHistory(){historyEpoch++;$('myLibraryRows').replaceChildren();$('personalHistory').hidden=true;$('historyStatus').textContent='点击读取你领取过的资料。'}
function dateLabel(n){return Number.isFinite(n)&&n>0?new Date(n*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—'}
function rowLink(label,href){const link=el('a',label,'secondary');link.href=href;return link}
function renderHistory(library){
 const lib=$('myLibraryRows');lib.replaceChildren();
 for(const r of library.items||[]){const row=el('article','','sf-history-card');row.append(el('strong',r.title),el('small','领取：'+dateLabel(r.claimed)),el('small',r.version==null?'尚未获取内容':'版本 v'+r.version+' · 获取：'+dateLabel(r.delivered)),rowLink('查看该资料','/resources?kit='+encodeURIComponent(r.id)));lib.append(row)}
 if(!lib.childElementCount)lib.append(el('p','尚未领取资料。','muted'));
 $('personalHistory').hidden=false;$('historyStatus').textContent='已读取领取记录 · 时间为北京时间';
}
function syncMigrationMethod(){
 const f=$('emailLinkFinish'),usePassword=f.elements.method.value==='password';
 $('emailLinkCodeWrap').hidden=usePassword;f.elements.code.disabled=usePassword;f.elements.code.required=!usePassword;f.elements.code.value='';
 $('emailLinkPasswordWrap').hidden=!usePassword;f.elements.password.disabled=!usePassword;f.elements.password.required=usePassword;f.elements.password.value='';
}
$('emailLinkMethod').onchange=syncMigrationMethod;
function clearMigrationSecrets(f){for(const i of f.querySelectorAll('input[type=password],input[name=code]'))i.value=''}
$('emailLinkStart').onsubmit=e=>{e.preventDefault();const f=$('emailLinkStart');run(async()=>{
 try{if(!emailAuthReady||!registrationOpen||!user||key)return;const p=data('emailLinkStart');if(p.password!==p.confirm_password)throw Error('两次输入的密码不一致');delete p.confirm_password;p.agree=f.elements.agree.checked;
 const r=await api('email-link-start',p);$('emailLinkFinish').elements.email.value=p.email;$('emailMigrationMessage').textContent=r.message}
 catch(e){$('emailMigrationMessage').textContent=e.message;throw e}
 finally{clearMigrationSecrets(f)}
 })};
$('emailLinkFinish').onsubmit=e=>{e.preventDefault();const f=$('emailLinkFinish');run(async()=>{
 try{if(!emailAuthReady||!registrationOpen||!user||key)return;const p=data('emailLinkFinish');p.confirm=f.elements.confirm.checked;const r=await api('email-link',p);user=r.user;key='';$('newKey').textContent='';$('keyBox').hidden=true;ready=false;account();await afterAuth('账号已升级为邮箱登录，原记录保留，旧密钥已失效')}
 catch(e){$('emailMigrationMessage').textContent=e.message;throw e}
 finally{clearMigrationSecrets(f)}
 })};
$('profileForm').onsubmit=e=>{e.preventDefault();run(async()=>{const nickname=$('profileNickname').value.trim();if(!nickname)throw Error('请输入昵称');const r=await api('update-profile',{nickname});user=r.user;account();say('个人资料已保存')})};
async function readSecurity(){const r=await api('account-security');securitySnapshot=r;$('sessionStatus').textContent='当前 '+r.active_sessions+' 个有效会话，其中 '+r.other_sessions+' 个为其他会话。';accountButtons()}
$('readSessions').onclick=()=>run(readSecurity);
$('revokeSessions').onclick=()=>run(async()=>{if(!securitySnapshot?.other_sessions)return;if(!confirm('退出其他所有外快登录会话？本次登录将保留。'))return;await api('logout-other-sessions',{confirm:true});await readSecurity();say('其他登录会话已退出')});
$('loadHistory').onclick=()=>run(async()=>{const epoch=++historyEpoch,uid=user?.id;$('historyStatus').textContent='正在读取个人记录…';try{const library=await api('library-history');if(historyEpoch===epoch&&user?.id===uid)renderHistory(library)}catch(e){if(historyEpoch===epoch){clearHistory();$('historyStatus').textContent='读取失败，请重试。'}throw e}});
function counts(d){$('myToolCount').textContent=(d.products||[]).filter(x=>x.claimed).length;$('myGoodsCount').textContent=(d.goods||[]).filter(x=>x.claimed).length}
document.addEventListener('sf-catalog-counts',e=>{if(ready&&!!e.detail?.registered===!!user){counts(e.detail);if(user)clearHistory()}});
async function refresh(){document.body.dataset.catalogState='loading';const d=await api('catalog?identity=1');let u=d.user||null,v=d.votes||[];if(d.registered&&!u){const m=await api('me');u=m.user;v=m.votes}products=d.products;topics=d.topics;user=u;votes=v;ready=true;document.body.dataset.catalogState='ready';$('catalogConnection').hidden=true;$('accountRetry').hidden=true;emailAuthMode=d.auth_mode||'legacy';emailAuthReady=d.email_auth_ready===true;emailDeleteReady=d.email_delete_ready===true;registrationOpen=d.registration_open===true;publicRefresh=d.legacy_customer_disabled===true;for(const a of document.querySelectorAll('[data-public-legacy]'))a.hidden=publicRefresh;if(publicRefresh&&document.body.dataset.storeView==='premium')routeView();$('register').hidden=!registrationOpen||emailAuthMode==='email';$('legacyAuth').classList.toggle('v2-legacy-only',emailAuthMode==='email');$('legacyAuthToggle').hidden=d.legacy_customer_disabled===true||emailAuthMode!=='email';if(emailAuthMode!=='email')$('legacyAuth').hidden=false;else if(d.legacy_customer_disabled||$('legacyAuthToggle').getAttribute('aria-expanded')!=='true')$('legacyAuth').hidden=true;$('emailAuthHint').textContent=emailAuthReady?'使用邮箱和密码访问你的账号。':'邮箱账号服务尚未完成配置，暂不能发送真实邮件。';$('accountReady').textContent=emailAuthMode==='email'?'':'账号服务已就绪 · 旧版兼容体验模式（邮箱认证尚未上线）。';counts(d);account();cards();document.dispatchEvent(new CustomEvent('sf-account-change',{detail:d}))}
function offline(){ready=false;document.body.dataset.catalogState='error';$('catalogConnection').hidden=false;$('toolCount').textContent='目录连接失败，请重试';$('accountRetry').hidden=false;$('accountReady').textContent='账号服务暂不可用，请重试连接。';accountButtons()}
async function refreshOrRetry(){try{await refresh()}catch(e){offline();throw e}}
async function afterAuth(message){try{await refresh();say(message)}catch{offline();say(message+'；个人空间暂未同步，请重试连接。')}}
$('accountRetry').onclick=()=>run(refreshOrRetry);$('catalogRetry').onclick=()=>run(refreshOrRetry);

$('legacyAuthToggle').onclick=()=>{const show=$('legacyAuth').hidden;$('legacyAuth').hidden=!show;$('legacyAuthToggle').setAttribute('aria-expanded',String(show));$('legacyAuthToggle').textContent=show?'收起旧版登录':'旧版账号登录'};
function emailMessage(s){$('emailAuthMessage').textContent=s}
function showEmailView(view,carry=''){
 const titles={login:'登录外快',register:'创建账号',verify:'验证邮箱',recover:'找回密码',reset:'设置新密码'};
 if(!Object.hasOwn(titles,view))return;
 emailView=view;$('emailFormTitle').textContent=titles[view];renderWechatAccount();
 for(const form of document.querySelectorAll('[data-email-form]')){
  const show=form.dataset.emailForm===view;form.hidden=!show;
  for(const i of form.querySelectorAll('input[autocomplete=new-password],input[autocomplete=current-password]')){i.type='password';i.value=''}
  for(const b of form.querySelectorAll('[data-password-toggle]')){b.setAttribute('aria-pressed','false');b.textContent='显示'}
  if(show&&carry&&form.elements.email)form.elements.email.value=carry;
 }
 for(const b of document.querySelectorAll('.v2-auth-tabs [data-email-view]'))b.setAttribute('aria-pressed',String(b.dataset.emailView===view));
 emailMessage('');accountButtons();
}
for(const b of document.querySelectorAll('[data-email-view]'))b.addEventListener('click',()=>{
 const form=document.querySelector('[data-email-form="'+emailView+'"]');
 showEmailView(b.dataset.emailView,form?.elements.email?.value||'');
});
for(const b of document.querySelectorAll('[data-password-toggle]'))b.addEventListener('click',()=>{
 const i=b.parentElement.querySelector('input');const visible=i.type==='password';i.type=visible?'text':'password';b.textContent=visible?'隐藏':'显示';b.setAttribute('aria-pressed',String(visible));
});
function emailAction(form,endpoint,done){
 form.onsubmit=e=>{e.preventDefault();if(busy||!emailAuthReady)return;run(async()=>{
  const payload=Object.fromEntries(new FormData(form));if(payload.confirm_password!==undefined){if(payload.password!==payload.confirm_password){emailMessage('两次输入的密码不一致，请重新确认。');form.elements.confirm_password.focus();return}delete payload.confirm_password}
  if(endpoint==='email-register')payload.agree=form.elements.agree.checked;
  if(endpoint==='email-register'||endpoint==='email-login'||endpoint==='email-verify')payload.ref=campaignRef;
  emailMessage('正在处理…');
  try{const result=await api(endpoint,payload);await done(result,payload)}
  catch(error){emailMessage(error.message);throw error}
  finally{for(const p of form.querySelectorAll('input[type=password],input[autocomplete=new-password],input[autocomplete=current-password]')){p.value='';p.type='password'}for(const b of form.querySelectorAll('[data-password-toggle]')){b.textContent='显示';b.setAttribute('aria-pressed','false')}}
 })};
}
async function finishEmailAuth(r){user=r.user;key='';votes=[];ready=false;account();for(const f of document.querySelectorAll('[data-email-form]'))f.reset();await afterAuth('登录成功');showEmailView('login')}
emailAction($('emailLogin'),'email-login',finishEmailAuth);
emailAction($('emailRegister'),'email-register',async(r,p)=>{showEmailView('verify',p.email);emailMessage(r.message)});
emailAction($('emailVerify'),'email-verify',finishEmailAuth);
emailAction($('emailRecover'),'email-recover',async(r,p)=>{showEmailView('reset',p.email);emailMessage(r.message)});
emailAction($('emailReset'),'email-reset',async(r,p)=>{showEmailView('login',p.email);emailMessage(r.message)});
$('emailResend').onclick=()=>run(async()=>{if(!emailAuthReady)return;const email=$('emailVerify').elements.email;if(!email.reportValidity())return;try{const r=await api('email-resend',{email:email.value});emailMessage(r.message)}catch(e){emailMessage(e.message);throw e}});

const keyInput=$('loginKey'),toggle=$('toggleLoginKey');
function hideLoginKey(){keyInput.type='password';toggle.textContent='显示';toggle.setAttribute('aria-pressed','false')}
toggle.onclick=()=>{const show=keyInput.type==='password';keyInput.type=show?'text':'password';toggle.textContent=show?'隐藏':'显示';toggle.setAttribute('aria-pressed',String(show))};
function editClear(){const f=$('entry');f.reset();f.elements.id.value=''}
const cash=n=>'¥'+(n/100).toFixed(2);
async function openTool(id){const p=products.find(x=>x.id===id&&x.claimed);if(!p)return;active=id;editClear();$('tool').hidden=false;$('toolName').textContent=p.name;$('toolDesc').textContent=p.description;$('labelText').firstChild.textContent=p.fields[0];$('noteText').firstChild.textContent=p.fields[1];$('statusWrap').hidden=p.kind==='money';$('moneyWrap').hidden=p.kind!=='money';const s=$('entry').elements.status;s.replaceChildren(...(p.statuses||[]).map(x=>el('option',x)));s.required=p.kind!=='money';$('yes').textContent=p.helpful===1?'有帮助 ✓':'有帮助';$('no').textContent=p.helpful===0?'需要改进 ✓':'需要改进';cards();await loadEntries()}
async function loadEntries(){if(!active)return;const p=products.find(x=>x.id===active);entries=await api('entries?product='+encodeURIComponent(active));$('entries').replaceChildren();if(p.kind==='money'){const a=entries.reduce((s,x)=>s+x.planned,0),b=entries.reduce((s,x)=>s+x.actual,0);$('toolStats').textContent='约定 '+cash(a)+' · 实际 '+cash(b)+' · 差额 '+cash(b-a)}else $('toolStats').textContent='共 '+entries.length+' 条记录 · '+(p.statuses||[]).map(s=>s+' '+entries.filter(e=>e.status===s).length).join(' · ');
 for(const e of entries){const row=el('div','','entry-row'),detail=el('div'),actions=el('div','','buttons');detail.append(el('strong',e.label),el('p',p.kind==='money'?'约定 '+cash(e.planned)+' · 实际 '+cash(e.actual):e.status),el('p',e.note,'muted'));actions.append(button('编辑',()=>{const f=$('entry');for(const k of ['id','label','note','status'])f.elements[k].value=e[k];for(const k of ['planned','actual'])f.elements[k].value=(e[k]/100).toFixed(2);f.scrollIntoView({block:'center'})}),button('删除',()=>run(async()=>{if(!confirm('删除此条记录？'))return;await api('remove-entry',{product:active,id:e.id});await loadEntries()})));row.append(detail,actions);$('entries').append(row)}if(!entries.length)$('entries').append(el('p','暂无记录，添加第一条吧。','muted'))}
$('register').onsubmit=e=>{e.preventDefault();run(async()=>{const d=data('register'),r=await api('register',{nickname:d.nickname,agree:$('register').elements.agree.checked,ref:campaignRef});key=r.access_key;user=r.user;votes=[];ready=false;account();$('newKey').textContent=key;$('keyBox').hidden=false;$('keyTitle').textContent='保存你的专属登录密钥';$('register').reset();await afterAuth('注册成功，请保存密钥');$('keyBox').hidden=false})};
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{const access_key=keyInput.value.trim();if(!/^sf_[a-f0-9]{64}$/.test(access_key))throw Error('密钥格式不正确，请核对 sf_ 开头的完整密钥。');const r=await api('login',{access_key});user=r.user;votes=[];ready=false;account();$('login').reset();hideLoginKey();await afterAuth('登录成功')})};
$('rotateKey').onsubmit=e=>{e.preventDefault();run(async()=>{if(key)return;const access_key=data('rotateKey').access_key.trim();if(!/^sf_[a-f0-9]{64}$/.test(access_key))throw Error('请核对完整原密钥。');if(!confirm('确认更新密钥？其他设备将退出，旧密钥无法再登录。'))return;const r=await api('rotate-key',{access_key,confirm:'ROTATE'});key=r.access_key;user=r.user;$('rotateKey').reset();$('keyTitle').textContent='保存新的专属登录密钥';$('newKey').textContent=key;$('keyBox').hidden=false;accountButtons();await afterAuth('密钥已更新，请立即保存新密钥；旧密钥与旧会话已失效。');$('keyBox').hidden=false;$('keyBox').scrollIntoView({block:'center'})})};
$('copyKey').onclick=()=>run(async()=>{await navigator.clipboard.writeText(key);say('已复制，请保存在安全位置')});
$('hideKey').onclick=()=>{key='';$('newKey').textContent='';$('keyBox').hidden=true;accountButtons()};
$('logout').onclick=()=>run(async()=>{if(key&&!confirm('新密钥仍未确认保存。退出后无法再次显示，确定退出？'))return;await api('logout',{});key='';resumeView=null;user=null;votes=[];products=[];ready=false;$('newKey').textContent='';$('login').reset();hideLoginKey();account();cards();counts({});document.dispatchEvent(new CustomEvent('sf-account-change',{detail:{goods:[],offers:[],registered:false}}));await afterAuth('已退出')});
$('emailDelete').onsubmit=e=>{e.preventDefault();run(async()=>{if(!emailDeleteReady||user?.auth_method!=='email')return;if(!confirm('确认永久注销邮箱账号？无法撤销。'))return;const r=await api('delete-account',{...data('emailDelete'),confirm:'DELETE'});$('emailDelete').reset();key='';$('newKey').textContent='';resumeView=null;user=null;votes=[];products=[];ready=false;account();cards();counts({});document.dispatchEvent(new CustomEvent('sf-account-change',{detail:{goods:[],offers:[],registered:false}}));await afterAuth(r.message||'注销申请已受理')})};
$('deleteAccount').onsubmit=e=>{e.preventDefault();run(async()=>{if(!confirm('永久删除账号和个人记录，无法撤销。继续吗？'))return;await api('delete-account',{...data('deleteAccount'),confirm:'DELETE'});$('deleteAccount').reset();key='';$('newKey').textContent='';resumeView=null;user=null;votes=[];products=[];ready=false;account();cards();counts({});document.dispatchEvent(new CustomEvent('sf-account-change',{detail:{goods:[],offers:[],registered:false}}));await afterAuth('账号已删除')})};
$('entry').onsubmit=e=>{e.preventDefault();run(async()=>{const d=data('entry'),p=products.find(x=>x.id===active),payload={product:active,label:d.label,note:d.note,id:d.id};if(p.kind==='money'){payload.planned=Math.round(Number(d.planned)*100);payload.actual=Math.round(Number(d.actual)*100)}else payload.status=d.status;await api('entry',payload);editClear();await loadEntries();say('又完成一小步。记录已保存。');document.dispatchEvent(new Event('sf-duoyu-success'))})};
$('cancelEdit').onclick=editClear;
for(const [id,helpful] of [['yes',true],['no',false]])$(id).onclick=()=>run(async()=>{await api('feedback',{product:active,helpful});await refresh();const p=products.find(x=>x.id===active);$('yes').textContent=p.helpful===1?'有帮助 ✓':'有帮助';$('no').textContent=p.helpful===0?'需要改进 ✓':'需要改进';say('外快：收到，谢谢你的真实反馈。')});
$('request').onsubmit=e=>{e.preventDefault();run(async()=>{if(!user){requireLogin('demand','登录后可以提交需求');return}await api('request',{topic:data('request').topic,consent:$('request').elements.consent.checked,ai_consent:$('request').elements.ai_consent.checked});$('request').reset();demandCount();say('需求已提交')})};
function csvCell(x){let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
$('export').onclick=()=>{if(!active)return;const p=products.find(x=>x.id===active),money=p.kind==='money',rows=[money?['项目','备注','约定金额','实际金额']:['事项','备注','状态'],...entries.map(e=>money?[e.label,e.note,(e.planned/100).toFixed(2),(e.actual/100).toFixed(2)]:[e.label,e.note,e.status])];const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=p.id+'-records.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

// Shared, session-scoped reader for free and paid digital goods. No persistent browser storage.
window.SFKitReader=(()=>{
 const dialog=$('kitReader'),body=$('kitReaderBody'),title=$('kitReaderTitle'),meta=$('kitReaderMeta');
 let currentKit=null,base='',opener=null;
 const clear=()=>{currentKit=null;base='';body.replaceChildren();title.textContent='阅读资料';meta.textContent=''};
 const close=()=>{if(dialog.open)dialog.close();clear()};
 dialog.addEventListener('close',()=>{if(dialog.open)return;clear();if(opener?.isConnected&&opener.getClientRects().length)opener.focus();opener=null});
 $('kitReaderClose').onclick=close;
 document.addEventListener('sf-account-change',close);
 document.addEventListener('sf-store-view',close);
 window.addEventListener('pagehide',close);
 function open(kit,filename,versionLabel){
  if(!user||!ready)throw Error('请先登录并连接账号服务');
  if(!kit||typeof kit.title!=='string'||typeof kit.summary!=='string'||!Array.isArray(kit.sections)||!Array.isArray(kit.rows)||typeof kit.limitations!=='string')throw Error('资料内容异常，请重新获取');
  if(typeof dialog.showModal!=='function')throw Error('当前浏览器不支持在线阅读，请使用文件下载');
  opener=document.activeElement;
  clear();currentKit=kit;base=String(filename).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80)||'shiyong-kit';
  title.textContent=kit.title;meta.textContent=versionLabel||'已授权内容';
  body.append(el('p',kit.summary,'v2-reader-summary'));
  for(const s of kit.sections){const section=el('section','');section.append(el('h3',s.heading),el('p',s.body));body.append(section)}
  const tableSection=el('section',''),table=el('table',''),thead=el('thead',''),tr=el('tr',''),tbody=el('tbody','');
  for(const h of ['阶段','行动事项','状态','备注']){const th=el('th',h);th.scope='col';tr.append(th)}
  thead.append(tr);
  for(const row of kit.rows){const line=el('tr','');for(const value of row)line.append(el('td',String(value)));tbody.append(line)}
  table.append(thead,tbody);
  const tableWrap=el('div','','v2-reader-table');tableWrap.tabIndex=0;tableWrap.setAttribute('role','region');tableWrap.setAttribute('aria-label','行动表格');
  tableWrap.append(table);tableSection.append(el('h3','行动表格'),tableWrap);body.append(tableSection);
  const limits=el('section','','v2-reader-limits');limits.append(el('h3','使用说明'),el('p',kit.limitations));body.append(limits);
  if(!dialog.open)dialog.showModal();body.scrollTop=0;$('kitReaderClose').focus();
 }
 $('kitReaderText').onclick=()=>{
  if(!currentKit||!user||!dialog.open)return;
  const k=currentKit,content=[k.title,k.summary,...k.sections.flatMap(s=>[s.heading,s.body]),'行动表格',...k.rows.map(r=>r.join(' | ')),'使用说明',k.limitations].join('\r\n\r\n');
  const url=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=base+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return Object.freeze({open,close});
})();

document.addEventListener('DOMContentLoaded',()=>run(refreshOrRetry),{once:true});
