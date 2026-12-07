'use strict';
(()=>{
 const search=document.getElementById('intelSearch'),filters=[...document.querySelectorAll('[data-filter]')];
 const key='sf-intel-saved-v1';let filter=new URLSearchParams(location.search).get('category')||'all',saved=new Set(),storageOK=true;
 let focus=new URLSearchParams(location.search).get('article')||'';
 if(!/^(intel-\d+|edition-[a-f0-9-]{36})$/.test(focus))focus='';
 function clearFocus(){focus='';document.body.classList.remove('sf-detail-mode');document.getElementById('intelBack').hidden=true}
 if(focus){document.body.classList.add('sf-detail-mode');document.getElementById('intelBack').hidden=false}
 if(!filters.some(b=>b.dataset.filter===filter))filter='all';
 const cards=()=>[...document.querySelectorAll('.intel-card[data-category]')];
 try{const data=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(data))saved=new Set(data.filter(x=>typeof x==='string'&&/^(intel-\d+|edition-[a-f0-9-]{36})$/.test(x)).slice(0,300))}catch{storageOK=false}
 function persist(){try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{storageOK=false}if(!storageOK)document.getElementById('intelStorage').textContent='浏览器存储不可用；收藏仅保留到本页关闭。'}
 function render(){let count=0;const sort=document.getElementById('intelSort');const grid=document.querySelector('.intel-grid');const ordered=cards().map((c,i)=>{if(!c.dataset.originalOrder)c.dataset.originalOrder=String(i+1);return c});if(sort){ordered.sort((a,b)=>sort.value==='title'?(a.querySelector('h2')?.textContent||'').localeCompare(b.querySelector('h2')?.textContent||'','zh-CN'):((Number(b.dataset.published)||0)-(Number(a.dataset.published)||0)||Number(a.dataset.originalOrder)-Number(b.dataset.originalOrder)));for(const c of ordered)grid.append(c)}const query=search.value.trim().toLowerCase();
  for(const c of cards()){const b=c.querySelector('[data-save]'),on=saved.has(b.dataset.save);b.setAttribute('aria-pressed',String(on));b.textContent=on?'已收藏':'收藏';
   const matches=filter==='all'||filter===c.dataset.category||filter==='saved'&&on;
   c.hidden=!(matches&&(!focus||c.id===focus)&&c.textContent.toLowerCase().includes(query));if(!c.hidden)count++;
  }
  for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
  document.getElementById('intelCount').textContent=count+' 条精选';document.getElementById('intelEmpty').hidden=count>0;
 }
 for(const b of filters)b.addEventListener('click',()=>{clearFocus();filter=b.dataset.filter;render()});
 document.querySelector('.intel-grid').addEventListener('click',e=>{const b=e.target.closest('[data-save]');if(!b)return;const id=b.dataset.save;if(saved.has(id))saved.delete(id);else if(saved.size<300)saved.add(id);persist();render()});
 document.addEventListener('sf-editorial-loaded',render);
 search.addEventListener('input',()=>{clearFocus();render()});document.getElementById('intelSearchButton')?.addEventListener('click',()=>{clearFocus();render()});document.getElementById('intelSort')?.addEventListener('change',render);render();
})();
