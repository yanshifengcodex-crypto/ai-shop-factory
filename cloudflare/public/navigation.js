(()=>{'use strict';
const symbols={sky:'☁',leaf:'✿',sun:'☀',moon:'☾',spark:'✦',wave:'≈'};
const mail=document.querySelector('.sf-nav-actions a[href="/inbox"]'),avatar=document.querySelector('.sf-nav-avatar');
if(!mail||!avatar)return;
const count=document.createElement('span');count.className='sf-unread-count';count.hidden=true;count.setAttribute('aria-hidden','true');mail.append(count);
const face=document.createElement('span');face.className='sf-avatar-face';face.hidden=true;face.setAttribute('aria-hidden','true');avatar.append(face);
const svg=avatar.querySelector('svg');let epoch=0,known=null;
function unread(n){const valid=Number.isInteger(n)&&n>0;count.hidden=!valid;count.textContent=valid?String(Math.min(n,99))+(n>99?'+':''):'';mail.setAttribute('aria-label',valid?'小拾的来信，'+n+'条未读':'小拾的来信');mail.title=valid?n+' 条未读消息':'小拾的来信'}
function clear(){known=null;unread(null);face.hidden=true;face.textContent='';face.removeAttribute('data-avatar');if(svg)svg.hidden=false;avatar.title='个人空间'}
function render(d){known=d;unread(d.unread);const style=Object.hasOwn(symbols,d.avatar)?d.avatar:'initial';face.dataset.avatar=style;face.textContent=symbols[style]||Array.from(String(d.nickname||'拾').trim())[0]||'拾';face.hidden=false;if(svg)svg.hidden=true;avatar.title='个人空间 · '+String(d.nickname||'')}
async function refresh(){const seq=++epoch;try{const r=await fetch('/api/customer/navigation',{cache:'no-store'});if(seq!==epoch)return;if(!r.ok){clear();return}const d=await r.json();if(seq===epoch)render(d)}catch{if(seq===epoch)clear()}}
document.addEventListener('sf-account-change',e=>{if(e.detail?.registered===false){++epoch;clear()}else if(e.detail?.registered===true)refresh()});
document.addEventListener('sf-profile-change',()=>refresh());
document.addEventListener('sf-inbox-unread',e=>{if(known){++epoch;known={...known,unread:e.detail?.unread};unread(known.unread)}else refresh()});
window.addEventListener('pageshow',e=>{if(e.persisted){clear();refresh()}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh()});
refresh();
})();