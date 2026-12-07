(()=>{'use strict';
 const $=id=>document.getElementById(id),cards=$('benefitCards'),status=$('benefitStatus'),empty=$('benefitEmpty');
 const categories={cloud:'云服务器 / 部署',ai:'AI 模型 / 算力',data:'数据库 / 存储',dev:'开发 / 自动化',learn:'学习 / 学生'},types={ongoing:'长期免费',quota:'限量免费',trial:'限时试用',eligible:'资格专享'};
 const states={reachable:'来源可访问',redirect:'来源发生跳转，需复核',review_needed:'来源响应异常，需复核',unreachable:'来源暂不可访问',first_observation:'首次观察',unchanged:'片段未变化',changed:'片段变化，需复核'};
 const allowedHosts=new Set(['developers.cloudflare.com','docs.oracle.com','cloud.tencent.com','help.aliyun.com','ai.google.dev','modelscope.cn','supabase.com','docs.github.com','education.github.com','aws.amazon.com','developers.google.com','huggingface.co']);
 let items=[],loading=false,available=false,referrals={},observations={};
 const savedKey='sf-benefit-saved-v1',idPattern=/^[a-z0-9][a-z0-9-]{2,39}$/;
 let localSaved=new Set(),saved=new Set(),mode='loading',savedOnly=new URL(location.href).searchParams.get('view')==='saved',writing=false,storageOK=true;
 let focusId=new URL(location.href).searchParams.get('id');if(!idPattern.test(focusId||''))focusId=null;
 try{const d=JSON.parse(localStorage.getItem(savedKey)||'[]');if(Array.isArray(d))localSaved=new Set(d.filter(x=>typeof x==='string'&&idPattern.test(x)).slice(0,100))}catch{storageOK=false}
 function persist(){try{localStorage.setItem(savedKey,JSON.stringify([...localSaved]))}catch{storageOK=false}}
 function updateCollection(message=''){
  const active=new Set(items.map(x=>x.id)),count=[...saved].filter(x=>active.has(x)).length;
  $('benefitSavedCount').textContent=String(count);
  $('benefitAll').setAttribute('aria-pressed',String(!savedOnly));$('benefitSaved').setAttribute('aria-pressed',String(savedOnly));
  $('benefitSaved').disabled=mode==='loading'||mode==='error'||writing;
  $('benefitImport').hidden=mode!=='account'||![...localSaved].some(id=>active.has(id)&&!saved.has(id));$('benefitImport').disabled=writing;
  $('benefitResetFocus').hidden=!focusId;
  $('benefitSignIn').hidden=mode!=='guest';
  $('benefitStorage').textContent=message||(mode==='account'?'收藏已连接当前账号，可跨设备同步。':mode==='guest'?(storageOK?'游客收藏仅保存在此浏览器，登录后可选择导入。':'浏览器存储不可用，收藏仅在本次页面有效。'):mode==='error'?'收藏服务暂不可用，请刷新重试。':'正在连接收藏服务…');
 }
 async function bookmarkApi(path,data){
  const r=await fetch('/api/customer/'+path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
  if(r.status===401){const e=Error('登录已失效');e.status=401;throw e}
  const d=await r.json();if(!r.ok||!Array.isArray(d.items))throw Error(d.error||'收藏服务暂不可用');return d;
 }
 async function connectCollection(){
  mode='loading';saved=new Set();updateCollection();
  try{saved=new Set((await bookmarkApi('benefit-bookmarks')).items);mode='account'}
  catch(e){if(e.status===401){mode='guest';saved=new Set(localSaved)}else{mode='error';saved=new Set()}}
 }
 async function toggleSaved(id){
  if(writing||!available||!['guest','account'].includes(mode))return;
  writing=true;updateCollection();let message='';
  try{
   if(mode==='guest'){
    if(localSaved.has(id))localSaved.delete(id);else if(localSaved.size<100)localSaved.add(id);else throw Error('本机收藏已达100条上限');
    persist();saved=new Set(localSaved);
   }else saved=new Set((await bookmarkApi('benefit-bookmarks',{id,saved:!saved.has(id)})).items);
  }catch(e){message=e.message;if(e.status===401){mode='error';saved=new Set();savedOnly=false}}
  finally{writing=false;render();updateCollection(message)}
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
  const filtered=items.filter(x=>(!focusId||x.id===focusId)&&(!savedOnly||saved.has(x.id))&&(!category||x.category===category)&&(!type||x.type===type)&&(!q||[x.provider,x.title,x.quota,x.use,categories[x.category],types[x.type]].some(v=>String(v).toLowerCase().includes(q))));
  if(sort==='latest')filtered.sort((a,b)=>b.reviewed.localeCompare(a.reviewed)||a.id.localeCompare(b.id));
  if(sort==='ending')filtered.sort((a,b)=>(a.expires||'9999-12-31').localeCompare(b.expires||'9999-12-31')||a.id.localeCompare(b.id));
  empty.textContent=focusId?'这个宝藏可能已过期或下架，去看看其他资源吧。':savedOnly?'还没有符合条件的收藏，去发现新的宝藏吧。':'没有符合条件的福利，请调整筛选条件。';
  status.textContent='显示 '+filtered.length+' / '+items.length+' 项官方资源；领取资格以官方为准。';empty.hidden=filtered.length!==0;
  for(const x of filtered){
   const article=make('article',null,'benefit-card');article.dataset.benefit=x.id;
   const tag=make('div',null,'benefit-card-tags');tag.append(make('span',categories[x.category]),make('span',types[x.type],'benefit-type'));
   article.append(tag,make('p',x.provider,'benefit-provider'),make('h3',x.title),make('p',x.quota,'benefit-quota'),make('p',x.use));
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
   const referral=referrals[x.id];
   if(referral&&referral.path==='/go/benefit/'+x.id){
    article.append(make('p',referral.disclosure,'benefit-disclosure'));
    const a=make('a','通过小拾的推广入口领取 →','primary');a.href=referral.path;a.rel='nofollow sponsored noopener';a.target='_blank';article.append(a);
   }
   const href=official(x.url);if(href){const a=make('a','查看官方条件 →','primary');a.href=href;a.target='_blank';a.rel='noopener noreferrer';article.append(a)}
   if(!focusId){const details=make('a','领取指南与详情 →','benefit-detail-link');details.href='/benefits?id='+encodeURIComponent(x.id);article.append(details)}
   const actions=make('div',null,'benefit-card-actions');
   const save=make('button',saved.has(x.id)?'已收藏':'收藏','secondary');save.type='button';save.setAttribute('aria-pressed',String(saved.has(x.id)));save.disabled=writing||!['guest','account'].includes(mode);save.onclick=()=>toggleSaved(x.id);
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
  if(loading||writing)return;loading=true;available=false;cards.replaceChildren();empty.hidden=true;$('benefitRefresh').disabled=true;status.textContent='正在读取福利目录…';
  try{const r=await fetch('/api/benefits',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const d=await r.json();if(!Array.isArray(d.items))throw Error('invalid');items=d.items.filter(x=>x&&categories[x.category]&&types[x.type]&&official(x.url));observations=d.observations&&typeof d.observations==='object'?d.observations:{};referrals=d.referrals&&typeof d.referrals==='object'?d.referrals:{};renderDaily(d.latest);await connectCollection();available=true;render()}
  catch{items=[];referrals={};mode='error';saved=new Set();updateCollection();renderDaily(null);status.textContent='暂时无法读取福利目录，请刷新重试。'}
  finally{loading=false;$('benefitRefresh').disabled=false}
 }
 $('benefitAll').onclick=()=>{savedOnly=false;focusId=null;const u=new URL(location.href);u.searchParams.delete('id');u.searchParams.delete('view');history.replaceState(null,'',u);render()};
 $('benefitSaved').onclick=()=>{savedOnly=true;focusId=null;const u=new URL(location.href);u.searchParams.delete('id');u.searchParams.set('view','saved');history.replaceState(null,'',u);$('benefitSearch').value='';$('benefitCategory').value='';$('benefitType').value='';render()};
 $('benefitResetFocus').onclick=()=>{$('benefitAll').click()};$('benefitImport').onclick=importSaved;
 window.addEventListener('pageshow',e=>{if(e.persisted)load()});
 $('benefitSearch').addEventListener('input',render);$('benefitCategory').addEventListener('change',render);$('benefitType').addEventListener('change',render);$('benefitSort').addEventListener('change',render);$('benefitRefresh').addEventListener('click',load);load();
})();
