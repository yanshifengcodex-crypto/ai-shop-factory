'use strict';
(()=>{
 const $=id=>document.getElementById(id),node=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e};
 const endpoint='/api/admin/agent-credentials',stamp=v=>v?new Date(v*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—';
 let busy=false,epoch=0;
 const status=t=>{$('agentStatus').textContent=t};
 async function request(path,data){const r=await fetch(path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const d=await r.json();if(!r.ok)throw Error(d.error||'请求失败');return d}
 function hide(){$('agentToken').value='';$('agentSecret').hidden=true}
 async function list(){const n=++epoch;try{const d=await request(endpoint);if(n!==epoch)return;const target=$('agentList');target.replaceChildren();for(const row of d.items){const section=node('section'),b=node('button','撤销授权');b.type='button';b.disabled=row.state!=='active';const states={active:'有效',expired:'已过期',revoked:'已撤销'};section.append(node('h3',row.name),node('p',states[row.state]+' · 到期 '+stamp(row.expires)),node('p','最近使用 '+stamp(row.last_used)+' · 编号 '+row.id));if(row.state==='active'){b.onclick=async()=>{if(busy||!confirm('撤销「'+row.name+'」的授权？'))return;busy=true;b.disabled=true;try{await request(endpoint+'/revoke',{id:row.id});status('已撤销该授权。');await list()}catch(e){status(e.message);b.disabled=false}finally{busy=false}};section.append(b)}target.append(section,node('hr'))}if(!d.items.length)target.append(node('p','尚无授权。'))}catch(e){status('读取失败：'+e.message)}}
 $('agentCreate').onsubmit=async e=>{e.preventDefault();if(busy)return;if(!$('agentSecret').hidden&&!confirm('创建新授权将清除当前仅显示一次的凭据，继续？'))return;hide();busy=true;const b=e.currentTarget.querySelector('button');b.disabled=true;try{const d=await request(endpoint,{name:$('agentName').value,days:Number($('agentDays').value)});$('agentToken').value=d.token;$('agentSecret').hidden=false;status('创建成功。请将凭据安全配置到私有插件。');await list()}catch(e){status(e.message)}finally{busy=false;b.disabled=false}};
 $('agentCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('agentToken').value);status('已复制。请仅粘贴到私有 Secret。')}catch{ $('agentToken').select();status('自动复制不可用，请手动复制。')}};
 const match=location.hash.match(/^#pair=([a-f0-9]{64})$/);
 if(match){
  const challenge=match[1];$('agentPair').hidden=false;$('pairFingerprint').textContent=challenge;
  $('pairForm').onsubmit=async e=>{e.preventDefault();if(busy||!$('pairConfirm').checked)return;busy=true;const b=e.currentTarget.querySelector('button');b.disabled=true;try{await request(endpoint+'/pair',{name:$('pairName').value,days:Number($('pairDays').value),challenge,confirm:true});$('pairStatus').textContent='配对已批准。返回发起连接的插件，检查连接状态。';$('pairForm').hidden=true;history.replaceState(null,'',location.pathname);await list()}catch(e){$('pairStatus').textContent=e.message;b.disabled=false}finally{busy=false}};
 }
 $('agentHide').onclick=hide;$('agentRefresh').onclick=list;window.addEventListener('pagehide',hide);void list();
})();
