'use strict';
const $=id=>document.getElementById(id);
const admin=location.pathname==='/admin/benefits';
const labels={cloud:'云服务',ai:'AI 模型',software:'软件工具',learning:'学习资源',other:'其他'};
let loadEpoch=0,nextOffset=null,items=[],localSaved=new Set(),accountSaved=new Set(),marked=new Set(),unavailable=[],personalActive=[],storageOK=true,identity="loading",pending=false;
const params=new URLSearchParams(location.search),selected=params.get('item');
const activeSaved=()=>identity==="account"?accountSaved:localSaved;
try{const x=JSON.parse(localStorage.getItem('sf-benefits-saved')||'[]');if(Array.isArray(x))localSaved=new Set(x.filter(v=>typeof v==='string').slice(0,300))}catch{storageOK=false}
const element=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
function link(label,url){const a=element('a',label);try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw Error();a.href=u.href;a.target='_blank';a.rel='noopener noreferrer sponsored'}catch{a.textContent='链接无效'}return a}
const recentClicks=new Map();
let radarCatalog=false;
const radarOffer=x=>x.source==='https://radar.zichuanlan.top/';
function claimLink(x){const a=element('a',radarOffer(x)?'查看原帖与领取方式':x.promoted?'前往领取（推广）':'前往领取');a.href='/benefits/go/'+encodeURIComponent(x.id);a.target='_blank';a.rel='noopener noreferrer sponsored';if(a.hasAttribute('href'))a.addEventListener('click',e=>{if(x.expires&&x.expires*1000<=Date.now()){e.preventDefault();$('benefitMessage').textContent='福利已过期，请刷新目录';load();return}if(!e.isTrusted)return;const t=Date.now();if(t-(recentClicks.get(x.id)||0)<3000)return;recentClicks.set(x.id,t);fetch('/api/benefits/click',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:x.id}),keepalive:true}).catch(()=>{})});return a}
function btn(label,fn,disabled=false){const b=element('button',label,'secondary');b.type='button';b.onclick=fn;b.disabled=disabled;return b}
async function api(path,data){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const d=await r.json();if(!r.ok){const e=Error(d.error||'请求失败');e.status=r.status;throw e}return d}
function date(t){return Number.isFinite(t)&&t>0?new Date(t*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+'（北京时间）':'未注明，以官方为准'}
let radarStamp;
async function loadRadarStamp(epoch){
 if(admin||!radarCatalog)return;
 if(!radarStamp){radarStamp=element('p','正在读取福利更新时间……','muted');radarStamp.setAttribute('role','status');$('benefitStatus').before(radarStamp);}
 try{
  const d=await api('/api/benefits/sync-status');
  if(epoch!==loadEpoch)return;
  if(!d.enabled){radarStamp.textContent='自动同步暂未启用';return;}
  const prefix='每日北京时间 08:17 自动更新';
  radarStamp.textContent=prefix+' · '+(d.synced?'最近成功同步：'+date(d.synced)+' · 本次同步 '+d.imported+' 项':'首次同步尚未完成')+(d.error?' · 最近同步失败，'+(d.synced?'暂展示上次成功数据':'将自动重试'):'');
 }catch{if(epoch===loadEpoch)radarStamp.textContent='更新时间暂不可用，请稍后重试';}
}
async function loadIdentity(){try{const d=await api('/api/customer/benefit-personal?include=1');identity='account';accountSaved=new Set(d.saved);marked=new Set(d.marked);unavailable=d.unavailable||[];personalActive=d.active||[]}catch(e){accountSaved.clear();marked.clear();unavailable=[];personalActive=[];identity=e.status===401?'guest':'error'}if($('accountNav'))$('accountNav').textContent=identity==='account'?'个人空间':'登录 / 注册';$('benefitIdentity').textContent=identity==='account'?'账号收藏与领取标记已同步':identity==='guest'?'访客模式：收藏仅保存在此设备':'暂无法确认账号状态，请重试后操作';$('benefitLogin').hidden=identity!=='guest';$('benefitMarked').disabled=identity!=='account';$('benefitRetry').hidden=identity!=='error';if(identity!=='account')$('benefitMarked').checked=false;}
async function toggle(x,kind){if(pending||identity==='loading'||identity==='error')return;const set=kind==='save'?activeSaved():marked,enabled=!set.has(x.id);if(kind==='mark'&&identity!=='account')return;pending=true;try{if(identity==='account'){await api('/api/customer/benefit-'+kind,{id:x.id,enabled});await loadIdentity();if(identity!=='account')throw Error('账号状态已变化，请重新登录')}else{if(enabled&&set.size>=300)throw Error('本机收藏已达300条，请先清理记录');enabled?set.add(x.id):set.delete(x.id);try{localStorage.setItem('sf-benefits-saved',JSON.stringify([...set]));storageOK=true}catch{storageOK=false;enabled?set.delete(x.id):set.add(x.id);throw Error('本机收藏未保存，请检查浏览器存储权限')}}$('benefitMessage').textContent=kind==='save'?(enabled?'多鱼：好东西先留着，收藏已保存。':'已取消收藏。'):(enabled?'已记下你的领取标记，实际领取请以官方平台为准。':'已取消领取标记。')}catch(e){$('benefitMessage').textContent=e.message;if(e.status===401)await loadIdentity()}finally{pending=false;render()}}
async function share(x){const u=new URL('/benefits',location.origin);u.searchParams.set('item',x.id);const fallback=()=>{const box=$('benefitShare');box.hidden=false;const input=box.querySelector('input');input.value=u.href;input.focus();input.select();$('benefitMessage').textContent='未能自动复制，请手动复制下方链接。'};try{if(!navigator.clipboard?.writeText)return fallback();await navigator.clipboard.writeText(u.href);$('benefitShare').hidden=true;$('benefitMessage').textContent='分享链接已复制'}catch{fallback()}}
function render(){const target=$(admin?'benefitAdminList':'benefitList');target.replaceChildren();const search=$('benefitSearch').value.trim().normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean),cat=$('benefitCategory').value;const history=identity==='account'&&($('benefitSaved').checked||$('benefitMarked').checked)?unavailable.filter(x=>!personalActive.some(y=>y.id===x.id&&(!y.expires||y.expires*1000>Date.now()))):[];const personalView=identity==='account'&&($('benefitSaved').checked||$('benefitMarked').checked);const visible=admin?items:[...new Map([...(personalView?(radarCatalog?personalActive.filter(radarOffer):personalActive):items),...history].map(x=>[x.id,x])).values()].filter(x=>(history.includes(x)||!x.expires||x.expires*1000>Date.now())&&(!selected||x.id===selected)&&(!cat||x.category===cat)&&(!$('benefitSaved').checked||activeSaved().has(x.id))&&(!$('benefitMarked').checked||marked.has(x.id))&&search.every(word=>[x.title,x.provider,x.summary,x.conditions].join(' ').normalize('NFKC').toLowerCase().includes(word)));for(const x of visible){const card=element('article',null,'benefit-card'),expired=x.expires&&x.expires*1000<=Date.now();if(!admin&&history.includes(x)){card.append(element('small',x.provider+' · '+(labels[x.category]||'其他')),element('h2',x.title),element('p',x.active?'福利已过期':'福利已撤回'));const actions=element('div',null,'benefit-actions');if(accountSaved.has(x.id))actions.append(btn('取消收藏',()=>toggle(x,'save'),pending));if(marked.has(x.id))actions.append(btn('取消领取标记',()=>toggle(x,'mark'),pending));card.append(actions);target.append(card);continue}card.append(element('small',x.provider+' · '+(labels[x.category]||'其他')+(x.promoted?' · 推广链接':'')),element('h2',x.title),element('p',x.summary),element('p','领取条件：'+x.conditions,'benefit-conditions'),element('small',(radarOffer(x)?'来源时间：':'最近核实：')+date(x.reviewed)),element('small','有效期：'+date(x.expires)));if(!admin){if(x.promoted)card.append(element('p','推广披露：多鱼可能从此链接获得推广奖励。请以官方条件判断是否领取。','muted'));if(selected===x.id)card.append(element('p','领取前核对：免费额度、是否绑卡、超额费用、自动续费、有效期及地区限制。领取条件未明确说明的项目不代表免费或无限制，请查看官方说明。','muted'))}const actions=element('div',null,'benefit-actions');if(admin){card.append(element('small','近30天记录点击：'+Number(x.clicks_30d||0)),element('small',!x.active?'已撤回':expired?'已过期':'已发布'));actions.append(btn('编辑',()=>edit(x)),btn(x.active?'撤回':'重新启用',()=>change(x)))}else{actions.append(link(radarOffer(x)?'Freebie Radar 来源':'官方说明',x.source),claimLink(x),btn(activeSaved().has(x.id)?'取消收藏':'收藏',()=>toggle(x,'save'),pending||identity==='loading'||identity==='error'),btn('分享',()=>share(x)));if(identity==='account')actions.append(btn(marked.has(x.id)?'取消领取标记':'我已领取（自行标记）',()=>toggle(x,'mark'),pending))}card.append(actions);target.append(card)}if(!admin){const empty=$('benefitEmptyHelp'),filtered=!!(search.length||cat||$('benefitSaved').checked||$('benefitMarked').checked||selected);empty.hidden=visible.length>0||identity==='loading';$('benefitEmptyTitle').textContent=filtered?'暂时没有符合条件的资源':radarCatalog?'等待 Freebie Radar 同步':'多鱼正在核对资源';$('benefitEmptyText').textContent=filtered?'试试清除筛选，也可以先看看其他内容。':radarCatalog?'同步后会显示上游当前的免费福利。':'暂时没有已核实的免费福利。你可以告诉多鱼想找的资源，或先浏览现有资料和工具。';$('benefitClearFilters').hidden=!filtered}$(admin?'benefitAdminStatus':'benefitStatus').textContent=visible.length?'共 '+visible.length+' 项已加载资源'+(nextOffset!==null?' · 可继续加载':'')+(!admin&&identity==='guest'&&!storageOK?' · 浏览器存储不可用，请检查设置':''):admin?'暂无资源，请录入已核实福利。':radarCatalog?'暂无符合条件的福利。':'暂无符合条件的福利。核实后才会更新资源，欢迎稍后再来看看。'}
async function load(more=false){const status=$(admin?'benefitAdminStatus':'benefitStatus'),button=$(admin?'benefitAdminMore':'benefitMore');if(more&&nextOffset===null)return;const epoch=++loadEpoch;button.disabled=true;status.textContent='正在加载……';if(!admin)$('benefitEmptyHelp').hidden=true;try{const d=await api((admin?'/api/admin/benefits':'/api/benefits')+'?offset='+(more?nextOffset:0)+(!admin&&selected?'&id='+encodeURIComponent(selected):'')+(!admin?'&q='+encodeURIComponent($('benefitSearch').value.trim().slice(0,100))+'&category='+encodeURIComponent($('benefitCategory').value):''));if(epoch!==loadEpoch)return;radarCatalog=d.catalog_source==='https://radar.zichuanlan.top/';items=more?[...new Map([...items,...d.items].map(x=>[x.id,x])).values()]:d.items;nextOffset=d.next_offset??null;button.hidden=nextOffset===null;$('benefitRetry').hidden=true;if(!admin)await loadIdentity();render();if(!more)void loadRadarStamp(epoch)}catch(e){if(epoch!==loadEpoch)return;if(!more){items=[];nextOffset=null;button.hidden=true;$(admin?'benefitAdminList':'benefitList').replaceChildren()}status.textContent='读取失败：'+e.message;if(!admin)$('benefitEmptyHelp').hidden=true;if(!admin)$('benefitRetry').hidden=false}finally{if(epoch===loadEpoch)button.disabled=false}}
const form=$('benefitForm');let reenable=false;
function edit(x){reenable=false;for(const k of ['id','title','provider','category','summary','conditions','source','claim'])form.elements[k].value=x[k];form.elements.promoted.checked=!!x.promoted;form.elements.reviewed.checked=false;form.elements.promotion_confirmed.checked=false;const dt=x.expires?new Date(x.expires*1000):null;form.elements.expires.value=dt?new Date(dt.getTime()-dt.getTimezoneOffset()*60000).toISOString().slice(0,16):'';form.scrollIntoView({behavior:'smooth'})}
async function change(x){if(!x.active){edit(x);reenable=true;$('benefitAdminStatus').textContent='重新发布前请更新条件、有效期并勾选复核项，保存后启用。';return}try{await api('/api/admin/benefits/status',{id:x.id,active:false});await load()}catch(e){$('benefitAdminStatus').textContent=e.message}}
$('benefitPublic').hidden=admin;$('benefitAdmin').hidden=!admin;
let searchTimer;$('benefitSearch').oninput=()=>{render();clearTimeout(searchTimer);searchTimer=setTimeout(()=>load(),250)};$('benefitCategory').onchange=()=>load();$('benefitSaved').onchange=render;$('benefitMarked').onchange=render;$('benefitShowAll').hidden=!selected&&!(params.get('view'));$('benefitSaved').checked=params.get('view')==='saved';$('benefitMarked').checked=params.get('view')==='marked';$('benefitClearFilters').onclick=()=>{location.href='/benefits'};$('benefitRetry').onclick=()=>load();$('benefitMore').onclick=()=>load(true);$('benefitAdminMore').onclick=()=>load(true);$('benefitShareClose').onclick=()=>{$('benefitShare').hidden=true};$('benefitReset').onclick=()=>{form.reset();form.elements.id.value='';reenable=false};
form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('[type=submit]');b.disabled=true;try{const d=Object.fromEntries(new FormData(form));for(const k of ['promoted','promotion_confirmed','reviewed'])d[k]=form.elements[k].checked;d.expires=d.expires?Math.floor(new Date(d.expires).getTime()/1000):null;await api('/api/admin/benefits/save',d);if(reenable)await api('/api/admin/benefits/status',{id:d.id,active:true,reviewed:d.reviewed,promotion_confirmed:d.promotion_confirmed});reenable=false;form.reset();form.elements.id.value='';await load()}catch(e){$('benefitAdminStatus').textContent=e.message}finally{b.disabled=false}};

let skillDraftOffset=null,skillBusy=false;
async function loadSkillStatus(){
 const status=$('skillSyncStatus');
 try{const d=await api('/api/editorial/skill-status');const rows=d.runs||[];status.textContent=(d.enabled?'自动同步已启用':'自动同步未启用')+' · '+(rows.length?rows.map(x=>x.day+' '+x.state+'：情报 '+x.editorial+'，福利 '+x.benefits+'，资料 '+x.materials+'，未匹配 '+x.skipped).join('；'):'尚无真实同步回执')}
 catch(e){status.textContent='同步回执读取失败：'+e.message}
}
function skillReviewCard(x){
 const card=element('article',null,'benefit-card');card.append(element('small',x.provider+' · '+(labels[x.category]||'其他')),element('h2',x.title),element('p',x.summary),element('p',x.conditions),link('官方来源',x.source),link('官方入口',x.claim));
 for(const evidence of x.evidence||[])card.append(link('核验依据',evidence));
 if(x.decision){card.append(element('p',x.decision==='approve'?'已批准并创建公开资源':'已拒绝，不会发布'));return card}
 const form=element('form',null,'benefit-form');const conditions=element('textarea');conditions.name='conditions';conditions.maxLength=1000;conditions.required=true;conditions.value=x.conditions;const cl=element('label','核验后的领取条件（如需更正请修改）');cl.append(conditions);form.append(cl);
 for(const [key,title] of [['source_checked','已核对官方来源与链接'],['conditions_checked','已核实免费范围、资格、有效期与费用'],['rights_checked','已核实许可与适用范围'],['quality_checked','已确认内容准确、有使用价值']]){
  const label=element('label',null,'benefit-check'),check=document.createElement('input');check.type='checkbox';check.name=key;check.required=true;label.append(check,document.createTextNode(title));form.append(label)
 }
 const resolved=[];for(const item of x.missing||[]){const label=element('label',null,'benefit-check'),check=document.createElement('input');check.type='checkbox';check.required=true;label.append(check,document.createTextNode('已解决：'+item));form.append(label);resolved.push({check,item})}
 const note=element('textarea');note.required=true;note.minLength=10;note.maxLength=1000;const nl=element('label','审核依据（至少10字，记录实际核验事实）');nl.append(note);form.append(nl);
 const accept=element('button','审核通过并发布','primary');accept.type='submit';const reject=btn('拒绝候选',()=>review('reject'));const msg=element('p');msg.setAttribute('role','status');form.append(accept,reject,msg);
 async function review(decision){
  if(skillBusy)return;if(note.value.trim().length<10){msg.textContent='请填写至少10字的真实审核依据。';note.focus();return}
  if(decision==='approve'&&!form.reportValidity())return;
  skillBusy=true;accept.disabled=true;reject.disabled=true;
  try{
   const payload={id:x.id,decision,note:note.value.trim()};
   if(decision==='approve'){for(const k of ['source_checked','conditions_checked','rights_checked','quality_checked'])payload[k]=form.elements[k].checked;payload.resolved=resolved.filter(v=>v.check.checked).map(v=>v.item);payload.conditions=conditions.value}
   await api('/api/admin/benefits/drafts/review',payload);await loadSkillDrafts();await load();$('skillBenefitStatus').textContent=decision==='approve'?'审核通过，已刷新公开福利目录。':'已拒绝该候选。'
  }catch(e){msg.textContent='审核失败：'+e.message}
  finally{skillBusy=false;accept.disabled=false;reject.disabled=false}
 }
 form.onsubmit=e=>{e.preventDefault();review('approve')};card.append(form);return card
}
async function loadSkillDrafts(more=false){
 const target=$('skillBenefitDrafts'),status=$('skillBenefitStatus'),button=$('skillBenefitMore');
 if(more&&skillDraftOffset===null)return;button.disabled=true;status.textContent='正在读取待审候选……';
 try{const d=await api('/api/admin/benefits/drafts?offset='+(more?skillDraftOffset:0));if(!more)target.replaceChildren();for(const x of d.items)target.append(skillReviewCard(x));skillDraftOffset=d.next_offset??null;button.hidden=skillDraftOffset===null;status.textContent=target.children.length?'已加载 '+target.children.length+' 项候选（含审核记录）':'暂无福利待审候选。'}
 catch(e){status.textContent='读取失败：'+e.message}finally{button.disabled=false}
}
if(admin){
 $('skillBenefitMore').onclick=()=>loadSkillDrafts(true);
 $('skillSyncNow').onclick=async()=>{const b=$('skillSyncNow');if(skillBusy)return;skillBusy=true;b.disabled=true;$('skillSyncStatus').textContent='正在同步待审内容……';try{const d=await api('/api/admin/skill-inbox/sync',{confirm:true});await loadSkillStatus();await loadSkillDrafts();if(d.state==='disabled')$('skillSyncStatus').textContent='同步未启用。'}catch(e){$('skillSyncStatus').textContent='同步失败：'+e.message}finally{skillBusy=false;b.disabled=false}};
 loadSkillStatus();loadSkillDrafts()
}

load();
window.addEventListener('pageshow',e=>{if(e.persisted&&!admin){accountSaved.clear();marked.clear();unavailable=[];identity='loading';render();load()}});
