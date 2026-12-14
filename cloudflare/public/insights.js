'use strict';
(()=>{
 const search=document.getElementById('intelSearch'),filters=[...document.querySelectorAll('[data-filter]')];
 const key='sf-intel-saved-v1';let filter=new URLSearchParams(location.search).get('category')||'all',saved=new Set(),localSaved=new Set(),storageOK=true,mode='loading',busy=false;
 let focus=new URLSearchParams(location.search).get('article')||'';
 if(!/^(intel-\d+|edition-[a-f0-9-]{36})$/.test(focus))focus='';
 function clearFocus(){focus='';document.body.classList.remove('sf-detail-mode');document.getElementById('intelBack').hidden=true;document.getElementById('intelSavedBack').hidden=true}
 if(focus){document.body.classList.add('sf-detail-mode');document.getElementById('intelBack').hidden=false;document.getElementById('intelSavedBack').hidden=false}
 if(!filters.some(b=>b.dataset.filter===filter))filter='all';
 const cards=()=>[...document.querySelectorAll('.intel-card[data-category]')];
 try{const data=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(data))localSaved=new Set(data.filter(x=>typeof x==='string'&&/^(intel-[1-6]|edition-[a-f0-9-]{36})$/.test(x)).slice(0,300))}catch{storageOK=false}
 const status=document.getElementById('intelStorage'),importButton=document.getElementById('intelImport'),retry=document.getElementById('intelRetry');
 function persist(next){try{localStorage.setItem(key,JSON.stringify([...next]));storageOK=true;return true}catch{storageOK=false;return false}}
 function controls(message){
  const nav=document.getElementById('accountNav');if(nav)nav.textContent=mode==='account'?'个人空间':'登录 / 注册';
  const pending=[...localSaved].filter(id=>!saved.has(id)&&cards().some(c=>c.id===id));
  importButton.hidden=mode!=='account'||pending.length===0;importButton.disabled=busy;
  retry.hidden=mode!=='error';retry.disabled=busy;
  status.textContent=message||(mode==='account'?'收藏同步至当前账号，可跨设备查看。本机游客收藏独立保留。':mode==='guest'?(storageOK?'游客收藏仅保存在当前浏览器。登录后可选择导入。':'浏览器存储不可用；收藏未保存，请检查设置。'):mode==='error'?'收藏服务连接失败，未切换到本机收藏；请重试。':'正在检查收藏状态…');
 }
 async function api(path,data){
  const r=await fetch('/api/customer/'+path,data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(r.status===401){const e=Error('登录状态已变化，请刷新或重新登录。');e.status=401;throw e}
  const j=await r.json();if(!r.ok)throw Error(j.error||'收藏请求失败');if(!Array.isArray(j.items))throw Error('收藏数据异常');return j;
 }
 async function initialize(){
  busy=true;mode='loading';saved=new Set();controls();render();
  try{const j=await api('editorial-bookmarks');mode='account';saved=new Set(j.items)}
  catch(e){if(e.status===401){mode='guest';saved=localSaved}else mode='error'}
  finally{busy=false;controls();render()}
 }
 async function toggle(id){
  if(busy||!['account','guest'].includes(mode))return;
  if(mode==='guest'){const next=new Set(localSaved);if(next.has(id))next.delete(id);else if(next.size<300)next.add(id);else{controls('本机收藏已达300条。');return}if(!persist(next)){controls('本机收藏未保存，请检查浏览器存储权限。');return}localSaved=next;saved=next;controls();render();if(next.has(id))celebrate(id);return}
  const adding=!saved.has(id);let confirmed=false;busy=true;render();controls('正在同步收藏…');
  try{const j=await api('editorial-bookmarks',{id,saved:!saved.has(id)});saved=new Set(j.items);confirmed=adding&&saved.has(id);controls()}
  catch(e){if(e.status===401){mode='error';saved=new Set()}controls(e.message)}
  finally{busy=false;render();if(confirmed)celebrate(id);importButton.disabled=false;retry.disabled=false}
 }
 retry.onclick=initialize;
 importButton.onclick=async()=>{if(mode!=='account'||busy)return;
  const ids=[...localSaved].filter(id=>!saved.has(id)&&cards().some(c=>c.id===id)).slice(0,20);if(!ids.length)return;
  if(!confirm('将当前浏览器的这些游客收藏添加到当前账号？本机原收藏仍会保留。'))return;
  busy=true;render();controls('正在导入本机收藏…');
  try{const j=await api('editorial-bookmarks-import',{ids,confirm:true});saved=new Set(j.items);controls('已同步 '+j.accepted+' / '+j.requested+' 条本机收藏。')}
  catch(e){if(e.status===401){mode='error';saved=new Set()}controls(e.message)}
  finally{busy=false;render();importButton.disabled=false;retry.disabled=false}
 };
 function celebrate(id){if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const b=cards().find(c=>c.querySelector('[data-save]')?.dataset.save===id)?.querySelector('[data-save]');if(b&&b.getAttribute('aria-pressed')==='true'&&typeof b.animate==='function')b.animate([{transform:'scale(.96)'},{transform:'scale(1.06)',offset:.48},{transform:'scale(1)'}],{duration:350,easing:'cubic-bezier(.22,.8,.24,1)'})}
 function render(){let count=0;const sort=document.getElementById('intelSort');const grid=document.querySelector('.intel-grid');const ordered=cards().map((c,i)=>{if(!c.dataset.originalOrder)c.dataset.originalOrder=String(i+1);return c});if(sort){ordered.sort((a,b)=>sort.value==='title'?(a.querySelector('h2')?.textContent||'').localeCompare(b.querySelector('h2')?.textContent||'','zh-CN'):((Number(b.dataset.published)||0)-(Number(a.dataset.published)||0)||Number(a.dataset.originalOrder)-Number(b.dataset.originalOrder)));for(const c of ordered)grid.append(c)}const query=search.value.trim().toLowerCase();
  for(const c of cards()){const b=c.querySelector('[data-save]'),on=saved.has(b.dataset.save);b.setAttribute('aria-pressed',String(on));b.textContent=on?'已收藏':'收藏';const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('class','wk-bookmark-icon');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M6 4.5h12v15l-6-4-6 4z');icon.append(path);b.prepend(icon);b.disabled=busy||!['account','guest'].includes(mode);
   const matches=filter==='all'||filter===c.dataset.category||filter==='idea'&&c.dataset.idea==='true'||filter==='saved'&&on;
   c.hidden=!(matches&&(!focus||c.id===focus)&&c.textContent.toLowerCase().includes(query));if(!c.hidden){count++;if(focus&&!c.dataset.focusExpanded){const d=c.querySelector('.intel-action');if(d)d.open=true;c.dataset.focusExpanded='1'}}
  }
  for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
  document.getElementById('intelCount').textContent=count+' 条精选';document.getElementById('intelEmpty').hidden=count>0;
 }
 for(const b of filters)b.addEventListener('click',()=>{clearFocus();filter=b.dataset.filter;render()});
 document.querySelector('.intel-grid').addEventListener('click',e=>{const b=e.target.closest('[data-save]');if(!b)return;toggle(b.dataset.save)});
 document.addEventListener('sf-editorial-loaded',()=>{render();controls()});
 search.addEventListener('input',()=>{clearFocus();render()});document.getElementById('intelSearchButton')?.addEventListener('click',()=>{clearFocus();render()});document.getElementById('intelSort')?.addEventListener('change',render);window.addEventListener('pageshow',e=>{if(e.persisted&&!busy)initialize()});initialize();
})();
