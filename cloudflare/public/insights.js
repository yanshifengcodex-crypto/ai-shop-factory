'use strict';
(()=>{
 const search=document.getElementById('intelSearch'),cards=[...document.querySelectorAll('.intel-card[data-category]')],filters=[...document.querySelectorAll('[data-filter]')];
 const key='sf-intel-saved-v1';let filter=new URLSearchParams(location.search).get('category')||'all',saved=new Set(),storageOK=true;
 if(!filters.some(b=>b.dataset.filter===filter))filter='all';
 const valid=new Set(cards.map(c=>c.querySelector('[data-save]').dataset.save));
 try{const data=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(data))saved=new Set(data.filter(x=>valid.has(x)))}catch{storageOK=false}
 function persist(){try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{storageOK=false}if(!storageOK)document.getElementById('intelStorage').textContent='浏览器存储不可用；收藏仅保留到本页关闭。'}
 function render(){let count=0;const query=search.value.trim().toLowerCase();
  for(const c of cards){const b=c.querySelector('[data-save]'),on=saved.has(b.dataset.save);b.setAttribute('aria-pressed',String(on));b.textContent=on?'已收藏':'收藏';
   const matches=filter==='all'||filter===c.dataset.category||filter==='saved'&&on;
   c.hidden=!(matches&&c.textContent.toLowerCase().includes(query));if(!c.hidden)count++;
  }
  for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
  document.getElementById('intelCount').textContent=count+' 条精选';document.getElementById('intelEmpty').hidden=count>0;
 }
 for(const b of filters)b.addEventListener('click',()=>{filter=b.dataset.filter;render()});
 for(const c of cards){const b=c.querySelector('[data-save]');b.addEventListener('click',()=>{const id=b.dataset.save;if(saved.has(id))saved.delete(id);else saved.add(id);persist();render()})}
 search.addEventListener('input',render);render();
})();
