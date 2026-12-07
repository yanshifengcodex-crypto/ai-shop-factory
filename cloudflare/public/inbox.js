(()=>{'use strict';
 const $=id=>document.getElementById(id),node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
 let snapshot=null,busy=false,unreadOnly=false;
 const status=$('inboxStatus'),form=$('inboxPreferences'),workspace=$('inboxWorkspace');
 const kinds={benefit:'宝藏更新',expiry:'到期提醒',insight:'小拾早报',report:'服务消息'};
 async function api(path,data){const r=await fetch('/api/customer/'+path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const d=await r.json();if(!r.ok){const e=Error(d.error||'消息服务暂不可用');e.status=r.status;throw e}if(!Array.isArray(d.messages)||!Array.isArray(d.preferences?.topics))throw Error('消息数据异常');return d}
 function safeLink(raw){try{const u=new URL(raw,location.origin);if(u.origin===location.origin&&['/benefits','/insights'].includes(u.pathname))return u.pathname+u.search+u.hash}catch{}return null}
 function render(sync=false){if(!snapshot)return;
  $('inboxUnread').textContent=String(snapshot.unread);document.dispatchEvent(new CustomEvent('sf-inbox-unread',{detail:{unread:snapshot.unread}}));$('inboxAll').setAttribute('aria-pressed',String(!unreadOnly));$('inboxOnlyUnread').setAttribute('aria-pressed',String(unreadOnly));$('inboxReadAll').disabled=busy||!snapshot.unread;
  if(sync){for(const input of form.querySelectorAll('[name=topic]'))input.checked=snapshot.preferences.topics.includes(input.value);form.elements.expiry.checked=snapshot.preferences.expiry===true}
  const rows=$('inboxRows');rows.replaceChildren();const list=snapshot.messages.filter(x=>!unreadOnly||!x.read);$('inboxEmpty').hidden=list.length>0;$('inboxEmpty').textContent=unreadOnly?'没有未读消息。':'还没有新消息，去看看宝藏或订阅感兴趣的内容吧。';
  for(const x of list){const a=node('article',null,'inbox-message');a.dataset.eventKind=x.kind;a.dataset.read=String(x.read);a.append(node('small',(kinds[x.kind]||'消息')+' · '+(x.read?'已读':'未读')),node('h3',x.title),node('p',x.summary));const actions=node('div',null,'inbox-controls'),href=safeLink(x.href);if(href){const l=node('a','查看详情 →');l.href=href;actions.append(l)}if(!x.read){const b=node('button','标为已读','secondary');b.type='button';b.disabled=busy;b.onclick=()=>task(async()=>{snapshot=await api('inbox-read',{ids:[x.id]});render();status.textContent='已更新阅读状态。'});actions.append(b)}a.append(actions);rows.append(a)}
 }
 function clear(){snapshot=null;workspace.hidden=true;$('inboxRows').replaceChildren();form.reset();$('inboxUnread').textContent='0'}
 async function task(fn){if(busy)return;busy=true;$('inboxRefresh').disabled=true;$('inboxReadAll').disabled=true;try{await fn()}catch(e){if(e.status===401){clear();$('inboxGuest').hidden=false;status.textContent='登录后查看你的消息。'}else{status.textContent=e.message;$('inboxRetry').hidden=false}}finally{busy=false;$('inboxRefresh').disabled=false;render()}}
 async function load(){clear();$('inboxGuest').hidden=true;$('inboxRetry').hidden=true;status.textContent='正在连接消息服务…';snapshot=await api('inbox');workspace.hidden=false;render(true);status.textContent='消息已更新。'}
 $('inboxRefresh').onclick=()=>task(load);$('inboxRetry').onclick=()=>task(load);$('inboxAll').onclick=()=>{unreadOnly=false;render()};$('inboxOnlyUnread').onclick=()=>{unreadOnly=true;render()};
 $('inboxReadAll').onclick=()=>task(async()=>{const ids=snapshot.messages.filter(x=>!x.read).map(x=>x.id);for(let i=0;i<ids.length;i+=40)snapshot=await api('inbox-read',{ids:ids.slice(i,i+40)});status.textContent='已将当前消息标为已读。'});
 form.onsubmit=e=>{e.preventDefault();task(async()=>{const topics=[...form.querySelectorAll('[name=topic]:checked')].map(x=>x.value);snapshot=await api('inbox-preferences',{topics,expiry:form.elements.expiry.checked});render(true);status.textContent='你的订阅设置已保存。'})};
 window.addEventListener('pageshow',e=>{if(e.persisted)task(load)});task(load);
})();