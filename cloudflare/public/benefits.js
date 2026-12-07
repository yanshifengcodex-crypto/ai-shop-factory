(()=>{'use strict';
 const $=id=>document.getElementById(id),cards=$('benefitCards'),status=$('benefitStatus'),empty=$('benefitEmpty');
 const categories={cloud:'云服务器 / 部署',ai:'AI 模型 / 算力',data:'数据库 / 存储',dev:'开发 / 自动化',learn:'学习 / 学生'},types={ongoing:'长期免费',quota:'限量免费',trial:'限时试用',eligible:'资格专享'};
 const states={reachable:'来源可访问',redirect:'来源发生跳转，需复核',review_needed:'来源响应异常，需复核',unreachable:'来源暂不可访问',first_observation:'首次观察',unchanged:'片段未变化',changed:'片段变化，需复核'};
 const allowedHosts=new Set(['developers.cloudflare.com','docs.oracle.com','cloud.tencent.com','help.aliyun.com','ai.google.dev','modelscope.cn','supabase.com','docs.github.com','education.github.com','aws.amazon.com','developers.google.com','huggingface.co','docs.cloud.google.com']);
 let items=[],loading=false,available=false,referrals={},observations={},feedback={},ranking=[];
 let recordedFocus=null,managing=false,selected=new Set(),visibleSaved=[];
 const progressLabels={applying:'领取中',claimed:'已领取（本人记录）',blocked:'遇到困难',none:'未记录'},issueLabels={expired:'活动已结束',broken_link:'官方链接失效',unexpected_cost:'出现意外费用',eligibility_changed:'领取资格有变化',guide_outdated:'领取教程过时',other:'其他问题'};
 let progressOnly=new URL(location.href).searchParams.get('view')==='progress',activity=null,activityBusy=false;
 const savedKey='sf-benefit-saved-v1',idPattern=/^[a-z0-9][a-z0-9-]{2,39}$/;
 let localSaved=new Set(),saved=new Set(),mode='loading',savedOnly=new URL(location.href).searchParams.get('view')==='saved',writing=false,storageOK=true;
 let focusId=new URL(location.href).searchParams.get('id');if(!idPattern.test(focusId||''))focusId=null;
 try{const d=JSON.parse(localStorage.getItem(savedKey)||'[]');if(Array.isArray(d))localSaved=new Set(d.filter(x=>typeof x==='string'&&idPattern.test(x)).slice(0,100))}catch{storageOK=false}
 function persist(){try{localStorage.setItem(savedKey,JSON.stringify([...localSaved]))}catch{storageOK=false}}
 function updateManagement(){
  const enabled=savedOnly&&['guest','account'].includes(mode)&&available;
  $('benefitManage').hidden=!enabled;
  if(!enabled){managing=false;selected.clear()}
  $('benefitBatchActions').hidden=!managing;
  $('benefitManageToggle').setAttribute('aria-pressed',String(managing));
  $('benefitManageToggle').textContent=managing?'完成管理':'批量管理';
  $('benefitManageToggle').disabled=writing;
  $('benefitSelectAll').disabled=writing||!visibleSaved.length;
  $('benefitClearSelection').disabled=writing||!selected.size;
  $('benefitRemoveSelected').disabled=writing||!selected.size;
  $('benefitRemoveSelected').textContent='取消收藏（'+selected.size+'）';
  $('benefitManageStatus').textContent=managing?'已选择 '+selected.size+' 项；仅操作当前收藏，不影响领取记录。':'';
 }
 async function removeSelected(){
  const ids=[...selected].filter(id=>saved.has(id));
  if(writing||!ids.length||!confirm('确认取消 '+ids.length+' 项收藏？领取记录不会被删除。'))return;
  writing=true;updateManagement();let message='';
  try{
   if(mode==='guest'){for(const id of ids)localSaved.delete(id);persist();saved=new Set(localSaved)}
   else if(mode==='account')saved=new Set((await bookmarkApi('benefit-bookmarks-remove',{ids,confirm:true})).items);
   else return;
   selected.clear();message='已取消所选收藏。';
  }catch(e){message=e.message;if(e.status===401){mode='error';saved=new Set();selected.clear()}}
  finally{writing=false;render();$('benefitManageStatus').textContent=message;updateCollection(message)}
 }
 function updateCollection(message=''){
  if(message)document.dispatchEvent(new CustomEvent('sf-feedback',{detail:{message}}));
  const returnPath=location.pathname+location.search; $('benefitSignIn').href='/account?return='+encodeURIComponent(returnPath);
  const active=new Set(items.map(x=>x.id)),count=[...saved].filter(x=>active.has(x)).length;
  $('benefitSavedCount').textContent=String(count);
  $('benefitAll').setAttribute('aria-pressed',String(!savedOnly&&!progressOnly));
  $('benefitProgress').setAttribute('aria-pressed',String(progressOnly));$('benefitProgress').disabled=mode==='loading'||mode==='error'||activityBusy||writing;$('benefitProgressCount').textContent=String(activity?.progress?.length||0);$('benefitSaved').setAttribute('aria-pressed',String(savedOnly));
  $('benefitSaved').disabled=mode==='loading'||mode==='error'||writing;
  $('benefitImport').hidden=mode!=='account'||![...localSaved].some(id=>active.has(id)&&!saved.has(id));$('benefitImport').disabled=writing;
  $('benefitResetFocus').hidden=!focusId;
  $('benefitSignIn').hidden=mode!=='guest';
  updateManagement();
  $('benefitStorage').textContent=message||(mode==='account'?'收藏已连接当前账号，可跨设备同步。':mode==='guest'?(storageOK?'游客收藏仅保存在此浏览器，登录后可选择导入。':'浏览器存储不可用，收藏仅在本次页面有效。'):mode==='error'?'收藏服务暂不可用，请刷新重试。':'正在连接收藏服务…');
 }
 async function bookmarkApi(path,data){
  const r=await fetch('/api/customer/'+path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
  if(r.status===401){const e=Error('登录已失效');e.status=401;throw e}
  const d=await r.json();if(!r.ok||!Array.isArray(d.items))throw Error(d.error||'收藏服务暂不可用');return d;
 }
 async function activityApi(path,data){const r=await fetch('/api/customer/'+path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const d=await r.json();if(!r.ok){const e=Error(d.error||'领取记录连接失败');e.status=r.status;throw e}if(!Array.isArray(d.progress)||!Array.isArray(d.reports))throw Error('领取记录异常');return d}
 async function connectActivity(){activity=null;if(mode!=='account')return;try{activity=await activityApi('benefit-activity')}catch(e){$('benefitActivityStatus').textContent='领取记录暂不可用，请刷新重试。';if(e.status===401){mode='error';saved=new Set()}}}
 async function writeActivity(path,data){if(mode!=='account'||!activity||activityBusy||writing||loading)return;activityBusy=true;let message='';try{activity=await activityApi(path,data);message=path==='benefit-report'?'反馈已提交，等待小拾核对。':'已保存你的领取记录。'}catch(e){message=e.message;if(e.status===401){activity=null;mode='error';saved=new Set()}}finally{activityBusy=false;render();$('benefitActivityStatus').textContent=message;if(message)document.dispatchEvent(new CustomEvent('sf-feedback',{detail:{message}}))}}
 function activityPanel(item){
  const section=make('section',null,'benefit-claim-guide benefit-activity');section.append(make('h4','我的领取进度'));
  const current=activity?.progress.find(x=>x.id===item.id),report=activity?.reports.find(x=>x.id===item.id);
  section.append(make('p',current?'当前：'+progressLabels[current.state]:'还没有领取记录。'));
  if(mode==='guest'){const link=make('a','登录后记录领取进度与反馈 →');link.href='/account?return='+encodeURIComponent(location.pathname+location.search);section.append(link);return section}
  if(!activity){section.append(make('p','领取记录暂不可用，请刷新目录。'));return section}
  const controls=make('div',null,'benefit-activity-actions');for(const [state,label] of Object.entries(progressLabels)){const b=make('button',state==='none'?'清除记录':label,'secondary');b.type='button';b.dataset.progress=state;b.disabled=activityBusy||writing||(state==='none'&&!current);b.setAttribute('aria-pressed',String(current?.state===state));b.onclick=()=>writeActivity('benefit-progress',{id:item.id,state});controls.append(b)}section.append(controls,make('p','仅记录你自己的真实体验，不代表平台或官方已验证领取。'));
  const form=make('form',null,'benefit-report-form'),label=make('label','发现问题？'),select=make('select');select.name='reason';select.required=true;const blank=make('option','请选择问题类型');blank.value='';select.append(blank);for(const [value,text] of Object.entries(issueLabels)){const o=make('option',text);o.value=value;select.append(o)}label.append(select);const confirmLabel=make('label',null,'check'),check=make('input');check.type='checkbox';check.required=true;confirmLabel.append(check,document.createTextNode(' 我确实遇到了此问题，仅提交问题类别，不提交个人信息。'));const button=make('button','提交反馈','secondary');button.type='submit';button.disabled=activityBusy||writing;form.append(label,confirmLabel,button);form.onsubmit=e=>{e.preventDefault();writeActivity('benefit-report',{id:item.id,reason:select.value,confirm:check.checked})};if(report)section.append(make('p','最近反馈：'+issueLabels[report.reason]+' · '+(report.reviewed?'已处理核对':'待核对')));section.append(form);return section;
 }
 async function connectCollection(){
  mode='loading';saved=new Set();updateCollection();
  try{saved=new Set((await bookmarkApi('benefit-bookmarks')).items);mode='account'}
  catch(e){if(e.status===401){mode='guest';saved=new Set(localSaved)}else{mode='error';saved=new Set()}}
 }
 async function toggleSaved(id){
  if(writing||!available||!['guest','account'].includes(mode))return;
  const wasSaved=saved.has(id),hadFocus=document.activeElement?.dataset.saveBenefit===id;
  writing=true;updateCollection();let message='';
  try{
   if(mode==='guest'){
    if(localSaved.has(id))localSaved.delete(id);else if(localSaved.size<100)localSaved.add(id);else throw Error('本机收藏已达100条上限');
    persist();saved=new Set(localSaved);
   }else saved=new Set((await bookmarkApi('benefit-bookmarks',{id,saved:!saved.has(id)})).items);
   message=wasSaved?'已取消收藏。':'已收藏到我的宝藏。';
  }catch(e){message=e.message;if(e.status===401){mode='error';saved=new Set();savedOnly=false}}
  finally{writing=false;render();updateCollection(message);if(hadFocus){const next=[...cards.querySelectorAll('[data-save-benefit]')].find(b=>b.dataset.saveBenefit===id&&!b.disabled);(next||$('benefitSaved')).focus({preventScroll:true})}}
 }
 async function importSaved(){
  const valid=new Set(items.map(x=>x.id)),ids=[...localSaved].filter(id=>valid.has(id)&&!saved.has(id)).slice(0,20);
  if(mode!=='account'||writing||!ids.length||!confirm('将这 '+ids.length+' 条本机收藏导入当前账号？'))return;
  writing=true;updateCollection();let message='';
  try{const d=await bookmarkApi('benefit-bookmarks-import',{ids,confirm:true});saved=new Set(d.items);message='已同步 '+d.accepted+' / '+d.requested+' 条本机收藏。'}
  catch(e){message=e.message;if(e.status===401){mode='error';saved=new Set();savedOnly=false}}
  finally{writing=false;render();updateCollection(message)}
 }
 async function share(item){
  const u=new URL('/benefits',location.origin);u.searchParams.set('id',item.id);
  try{if(typeof navigator.share==='function'){await navigator.share({title:item.title+' · 小拾寻宝',url:u.href});return}if(!navigator.clipboard?.writeText)throw Error('clipboard');await navigator.clipboard.writeText(u.href);$('benefitShareStatus').textContent='已复制宝藏分享链接。'}
  catch(e){if(e.name==='AbortError')return;const box=$('benefitShareStatus');box.replaceChildren(document.createTextNode('可复制此链接： '));const a=make('a',u.href);a.href=u.href;box.append(a)}
 }
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
 function official(raw){try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&allowedHosts.has(u.hostname)&&!u.port)return u.href}catch{}return null}
 function render(){
  cards.replaceChildren();empty.hidden=true;if(!available)return;
  document.body.classList.toggle('benefit-detail-mode',!!focusId);$('benefitTitle').textContent=focusId?'宝藏详情':'小拾的宝藏清单';
  const q=$('benefitSearch').value.trim().toLowerCase(),category=$('benefitCategory').value,type=$('benefitType').value,sort=$('benefitSort').value;
  updateCollection();
  const filtered=items.filter(x=>(!focusId||x.id===focusId)&&(!savedOnly||saved.has(x.id)&&(!$('benefitSavedCategory').value||x.category===$('benefitSavedCategory').value))&&(!progressOnly||activity?.progress.some(p=>p.id===x.id))&&(!category||x.category===category)&&(!type||x.type===type)&&(!q||[x.provider,x.title,x.quota,x.use,categories[x.category],types[x.type]].some(v=>String(v).toLowerCase().includes(q))));
  if(sort==='latest')filtered.sort((a,b)=>b.reviewed.localeCompare(a.reviewed)||a.id.localeCompare(b.id));
  $('benefitRankNote').hidden=sort!=='popular';const popularity=new Map(ranking.map(x=>[x.id,x.accounts]));
  if(sort==='popular'){for(let i=filtered.length-1;i>=0;i--)if(!popularity.has(filtered[i].id))filtered.splice(i,1);filtered.sort((a,b)=>popularity.get(b.id)-popularity.get(a.id)||a.id.localeCompare(b.id))}
  if(sort==='ending')filtered.sort((a,b)=>(a.expires||'9999-12-31').localeCompare(b.expires||'9999-12-31')||a.id.localeCompare(b.id));
  empty.textContent=focusId?'这个宝藏可能已过期或下架，去看看其他资源吧。':savedOnly?'还没有符合条件的收藏，去发现新的宝藏吧。':'没有符合条件的福利，请调整筛选条件。';
  const archived=$('benefitUnavailable');archived.replaceChildren();archived.hidden=true;if(progressOnly){if(mode==='guest'){empty.textContent='登录后即可记录领取进度。'}else if(!activity)empty.textContent='领取记录暂不可用，请刷新重试。';else {empty.textContent='还没有正在使用的福利领取记录。';for(const p of activity.progress.filter(x=>!x.available)){archived.hidden=false;const row=make('div',null,'benefit-claim-guide');row.append(make('p','已下架资源 '+p.id+' · '+progressLabels[p.state]));const b=make('button','清除历史记录','secondary');b.type='button';b.onclick=()=>writeActivity('benefit-progress',{id:p.id,state:'none'});row.append(b);archived.append(row)}}}
  if(sort==='popular'&&!filtered.length)empty.textContent='暂无足够真实关注样本，试试推荐顺序。';
  visibleSaved=filtered.filter(x=>saved.has(x.id)).map(x=>x.id);for(const id of [...selected])if(!visibleSaved.includes(id))selected.delete(id);updateManagement();
  status.textContent='显示 '+filtered.length+' / '+items.length+' 项官方资源；领取资格以官方为准。';empty.hidden=filtered.length!==0;
  for(const x of filtered){
   const article=make('article',null,'benefit-card');article.dataset.benefit=x.id;
   if(managing&&savedOnly){const label=make('label',null,'benefit-select-row'),check=make('input');check.type='checkbox';check.checked=selected.has(x.id);check.disabled=writing;check.setAttribute('aria-label','选择 '+x.title);check.onchange=()=>{if(check.checked)selected.add(x.id);else selected.delete(x.id);updateManagement()};label.append(check,document.createTextNode('选择此收藏'));article.append(label)}
   const tag=make('div',null,'benefit-card-tags');tag.append(make('span',categories[x.category]),make('span',types[x.type],'benefit-type'));
   article.append(tag,make('p',x.provider,'benefit-provider'),make('h3',x.title),make('p',x.quota,'benefit-quota'),make('p',x.use));
   if(sort==='popular'&&popularity.has(x.id))article.append(make('p','近30天 '+popularity.get(x.id)+' 个账号收藏或记录领取。'));
   if(x.expires)article.append(make('p','活动截至：'+x.expires));
   const dl=make('dl');
   for(const [label,value] of (focusId?[['适用条件',x.eligibility||'需核对官方当前账户资格。'],['领取前准备',x.requirements||'核对地区、账户验证、费用与期限。'],['如何领取',x.steps],['小拾的避坑提醒',x.risk]]:[['如何领取',x.steps],['费用与限制',x.risk]]))dl.append(make('dt',label),make('dd',value));article.append(dl);
   if(focusId){
    const guide=make('section',null,'benefit-claim-guide');guide.append(make('h4','一步步领取'));
    const list=make('ol');for(const line of (x.guide||x.steps).split('\n').filter(Boolean))list.append(make('li',line));guide.append(list);
    guide.append(make('p','领取前先确认账户实际显示的资格、免费费用与续费规则。这里是操作参考，不代表小拾已替你领取。'));article.append(guide);
   }
   const proof=make('div',null,'benefit-proof');const observation=observations[x.id]||x.source_check;proof.append(make('p','官方资料核对：'+x.reviewed+(x.review_status==='review_due'?' · 待重新核对':'')),make('p',observation?(states[observation.state]||'需复核')+' · '+observation.checked:'尚无自动来源观察记录'));
   article.append(proof);
   if(focusId||progressOnly){const counts=feedback[x.id]||{};article.append(make('p',counts.claimed||counts.blocked?'历史用户自报：'+(counts.claimed?counts.claimed+' 人已领取；':'')+(counts.blocked?counts.blocked+' 人遇到困难。':'')+'不代表当前权益有效。':'暂无足够样本展示历史领取反馈。'));article.append(activityPanel(x))}
   const referral=referrals[x.id];
   if(referral&&referral.path==='/go/benefit/'+x.id){
    article.append(make('p',referral.disclosure,'benefit-disclosure'));
    const a=make('a','通过小拾的推广入口领取 →','primary');a.href=referral.path;a.rel='nofollow sponsored noopener';a.target='_blank';article.append(a);
   }
   const href=official(x.url);if(href){const a=make('a','查看官方条件 →','primary');a.href=href;a.target='_blank';a.rel='noopener noreferrer';article.append(a)}
   if(!focusId){const details=make('a','领取指南与详情 →','benefit-detail-link');details.href='/benefits?id='+encodeURIComponent(x.id);article.append(details)}
   const actions=make('div',null,'benefit-card-actions');
   const save=make('button',saved.has(x.id)?'已收藏':'收藏','secondary');save.type='button';save.dataset.saveBenefit=x.id;save.setAttribute('aria-pressed',String(saved.has(x.id)));save.disabled=writing||managing||!['guest','account'].includes(mode);save.onclick=()=>toggleSaved(x.id);
   const copy=make('button','分享','secondary');copy.type='button';copy.onclick=()=>share(x);actions.append(save,copy);article.append(actions);
   cards.append(article);
  }
 }
 function renderDaily(latest){
  const list=$('benefitDailyItems');list.replaceChildren();
  if(!latest){$('benefitDaily').textContent='今天的寻宝记录还没有生成，先逛逛已核对的宝藏吧。';return}
  $('benefitDaily').textContent=latest.day+' · 已观察 '+latest.observed+' 个官方来源，'+latest.changed+' 个来源文本变化（不代表优惠变化）。'+(latest.state==='model-reviewed'?' AI 已完成证据梳理，候选待复核。':' 今日以来源观察为准。');
  const labels={first_observation:'首次观察',unchanged:'片段未变',changed:'片段有变化，待核对',redirect:'跳转，待核对',unreachable:'暂不可访问',review_needed:'待核对'};
  for(const item of latest.items||[])list.append(make('p',item.provider+' · '+(labels[item.state]||'待核对')));
  const leadTypes={review_offer:'福利线索',review_terms:'条款待核对',review_partner:'推广计划待核对'};
  for(const lead of latest.leads||[]){
   const href=official(lead.url);if(!href||!leadTypes[lead.action])continue;
   const article=make('article',null,'benefit-card');article.append(make('strong','小拾发现 · '+lead.provider+' · '+leadTypes[lead.action]),make('p','官方原文节选：'+lead.quote),make('p','这是待核对线索，尚未确认可领取或可获佣金。'));
   const a=make('a','查看官方出处 →');a.href=href;a.target='_blank';a.rel='noopener noreferrer';article.append(a);list.append(article);
  }
 }
 async function load(){
  if(loading||writing||activityBusy)return;managing=false;selected.clear();loading=true;available=false;cards.replaceChildren();empty.hidden=true;$('benefitRefresh').disabled=true;status.textContent='正在读取福利目录…';
  try{const r=await fetch('/api/benefits',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const d=await r.json();if(!Array.isArray(d.items))throw Error('invalid');items=d.items.filter(x=>x&&categories[x.category]&&types[x.type]&&official(x.url));observations=d.observations&&typeof d.observations==='object'?d.observations:{};referrals=d.referrals&&typeof d.referrals==='object'?d.referrals:{};feedback=d.feedback&&typeof d.feedback==='object'?d.feedback:{};ranking=Array.isArray(d.ranking)?d.ranking:[];renderDaily(d.latest);await connectCollection();await connectActivity();available=true;render();if(mode==='account'&&focusId&&recordedFocus!==focusId&&items.some(x=>x.id===focusId)){const id=focusId;try{const p=await fetch('/api/customer/personal-discovery',{cache:'no-store'});if(p.ok&&(await p.json()).preferences?.history===true){const r=await fetch('/api/customer/discovery-view',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});if(r.ok)recordedFocus=id}}catch{}}}
  catch{items=[];referrals={};mode='error';saved=new Set();activity=null;updateCollection();renderDaily(null);status.textContent='暂时无法读取福利目录，请刷新重试。'}
  finally{loading=false;$('benefitRefresh').disabled=false}
 }
 $('benefitAll').onclick=()=>{savedOnly=false;progressOnly=false;managing=false;selected.clear();focusId=null;const u=new URL(location.href);u.searchParams.delete('id');u.searchParams.delete('view');history.replaceState(null,'',u);render()};
 $('benefitSaved').onclick=()=>{savedOnly=true;progressOnly=false;managing=false;selected.clear();$('benefitSavedCategory').value='';$('benefitSort').value='default';focusId=null;const u=new URL(location.href);u.searchParams.delete('id');u.searchParams.set('view','saved');history.replaceState(null,'',u);$('benefitSearch').value='';$('benefitCategory').value='';$('benefitType').value='';render()};
 $('benefitProgress').onclick=()=>{progressOnly=true;savedOnly=false;managing=false;selected.clear();$('benefitSort').value='default';focusId=null;const u=new URL(location.href);u.searchParams.delete('id');u.searchParams.set('view','progress');history.replaceState(null,'',u);$('benefitSearch').value='';$('benefitCategory').value='';$('benefitType').value='';render()};
 $('benefitSavedCategory').onchange=()=>{selected.clear();render()};
 $('benefitManageToggle').onclick=()=>{managing=!managing;selected.clear();render()};
 $('benefitSelectAll').onclick=()=>{selected=new Set(visibleSaved);render()};
 $('benefitClearSelection').onclick=()=>{selected.clear();render()};
 $('benefitRemoveSelected').onclick=removeSelected;
 $('benefitResetFocus').onclick=()=>{$('benefitAll').click()};$('benefitImport').onclick=importSaved;
 window.addEventListener('pageshow',e=>{if(e.persisted)load()});
 $('benefitSearch').addEventListener('input',render);$('benefitCategory').addEventListener('change',render);$('benefitType').addEventListener('change',render);$('benefitSort').addEventListener('change',render);$('benefitRefresh').addEventListener('click',load);load();
})();
