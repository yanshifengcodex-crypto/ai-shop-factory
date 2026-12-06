'use strict';
const $=id=>document.getElementById(id);
let user=null,products=[],topics=[],votes=[],active=null,entries=[],busy=false,key='';
async function api(path,data){const r=await fetch('/api/customer/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||'操作失败');return j}
function el(tag,s,cls){const e=document.createElement(tag);e.textContent=s;if(cls)e.className=cls;return e}
function button(s,fn,cls='secondary'){const b=el('button',s,cls);b.type='button';b.onclick=fn;return b}
function say(s){$('notice').textContent=s}
async function run(fn){if(busy)return;busy=true;try{say('');await fn()}catch(e){say(e.message)}finally{busy=false}}
const data=id=>Object.fromEntries(new FormData($(id)));
function account(){const on=!!user;$('guest').hidden=on;$('member').hidden=!on;$('accountBadge').textContent=on?'已登录':'游客';$('welcome').textContent=on?'你好，'+user.nickname+'。这里的记录仅属于你的账号。':'';if(!on){active=null;entries=[];$('tool').hidden=true;$('entries').replaceChildren();$('keyBox').hidden=true}}
function cards(){
 $('cards').replaceChildren();$('catalogEmpty').hidden=products.length>0;
 for(const p of products){const d=el('article','','card');d.append(el('span',p.tag,'tag'),el('div',p.id==='home'?'⌂':p.id==='renovation'?'¥':'✓','picon'),el('h3',p.name),el('p',p.description));
 d.append(button(p.claimed?'打开我的工具':p.cta,()=>run(async()=>{if(!user){say('请先注册或登录，再免费领取。');location.hash='my';return}if(!p.claimed){await api('claim',{product:p.id});await refresh()}await openTool(p.id);location.hash='my'}),'primary'));$('cards').append(d)}
 $('claimed').replaceChildren();for(const p of products.filter(x=>x.claimed))$('claimed').append(button(p.name,()=>run(()=>openTool(p.id)),p.id===active?'active':'secondary'));
 if(!products.some(p=>p.claimed))$('claimed').append(el('p','还没有领取工具，去工具集选一个开始使用吧。','muted'));
 $('votes').replaceChildren();for(const t of topics)$('votes').append(button(t.name+(votes.includes(t.id)?' · 已投票':''),()=>run(async()=>{if(!user){location.hash='my';say('登录后可以投票。');return}await api('vote',{topic:t.id});await refresh();say('需求已记录')}),votes.includes(t.id)?'active':'secondary'))
}
async function refresh(){const d=await api('catalog');products=d.products;topics=d.topics;let u=null,v=[];if(d.registered){const m=await api('me');u=m.user;v=m.votes}user=u;votes=v;$('register').hidden=!d.registration_open;account();cards();document.dispatchEvent(new Event('sf-account-change'))}
function editClear(){const f=$('entry');f.reset();f.elements.id.value=''}
const cash=n=>'¥'+(n/100).toFixed(2);
async function openTool(id){const p=products.find(x=>x.id===id&&x.claimed);if(!p)return;active=id;editClear();$('tool').hidden=false;$('toolName').textContent=p.name;$('toolDesc').textContent=p.description;$('labelText').firstChild.textContent=p.fields[0];$('noteText').firstChild.textContent=p.fields[1];$('statusWrap').hidden=p.kind==='money';$('moneyWrap').hidden=p.kind!=='money';const s=$('entry').elements.status;s.replaceChildren(...(p.statuses||[]).map(x=>el('option',x)));s.required=p.kind!=='money';$('yes').textContent=p.helpful===1?'有帮助 ✓':'有帮助';$('no').textContent=p.helpful===0?'需要改进 ✓':'需要改进';cards();await loadEntries()}
async function loadEntries(){if(!active)return;const p=products.find(x=>x.id===active);entries=await api('entries?product='+encodeURIComponent(active));$('entries').replaceChildren();if(p.kind==='money'){const a=entries.reduce((s,x)=>s+x.planned,0),b=entries.reduce((s,x)=>s+x.actual,0);$('toolStats').textContent='约定 '+cash(a)+' · 实际 '+cash(b)+' · 差额 '+cash(b-a)}else $('toolStats').textContent='共 '+entries.length+' 条记录 · '+(p.statuses||[]).map(s=>s+' '+entries.filter(e=>e.status===s).length).join(' · ');
 for(const e of entries){const row=el('div','','entry-row'),detail=el('div'),actions=el('div','','buttons');detail.append(el('strong',e.label),el('p',p.kind==='money'?'约定 '+cash(e.planned)+' · 实际 '+cash(e.actual):e.status),el('p',e.note,'muted'));actions.append(button('编辑',()=>{const f=$('entry');for(const k of ['id','label','note','status'])f.elements[k].value=e[k];for(const k of ['planned','actual'])f.elements[k].value=(e[k]/100).toFixed(2);f.scrollIntoView({block:'center'})}),button('删除',()=>run(async()=>{if(!confirm('删除此条记录？'))return;await api('remove-entry',{product:active,id:e.id});await loadEntries()})));row.append(detail,actions);$('entries').append(row)}if(!entries.length)$('entries').append(el('p','暂无记录，添加第一条吧。','muted'))}
$('register').onsubmit=e=>{e.preventDefault();run(async()=>{const d=data('register'),r=await api('register',{nickname:d.nickname,agree:$('register').elements.agree.checked,ref:new URL(location.href).searchParams.get('ref')||''});key=r.access_key;$('newKey').textContent=key;$('keyBox').hidden=false;await refresh();$('keyBox').hidden=false;$('register').reset();say('注册成功，请保存密钥')})};
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{await api('login',data('login'));$('login').reset();await refresh();say('登录成功')})};
$('copyKey').onclick=()=>run(async()=>{await navigator.clipboard.writeText(key);say('已复制，请保存在安全位置')});
$('hideKey').onclick=()=>{key='';$('newKey').textContent='';$('keyBox').hidden=true};
$('logout').onclick=()=>run(async()=>{await api('logout',{});key='';$('newKey').textContent='';await refresh();say('已退出')});
$('deleteAccount').onsubmit=e=>{e.preventDefault();run(async()=>{if(!confirm('永久删除账号和个人记录，无法撤销。继续吗？'))return;await api('delete-account',{...data('deleteAccount'),confirm:'DELETE'});$('deleteAccount').reset();key='';$('newKey').textContent='';await refresh();say('账号已删除')})};
$('entry').onsubmit=e=>{e.preventDefault();run(async()=>{const d=data('entry'),p=products.find(x=>x.id===active),payload={product:active,label:d.label,note:d.note,id:d.id};if(p.kind==='money'){payload.planned=Math.round(Number(d.planned)*100);payload.actual=Math.round(Number(d.actual)*100)}else payload.status=d.status;await api('entry',payload);editClear();await loadEntries();say('已保存到个人空间')})};
$('cancelEdit').onclick=editClear;
for(const [id,helpful] of [['yes',true],['no',false]])$(id).onclick=()=>run(async()=>{await api('feedback',{product:active,helpful});await refresh();const p=products.find(x=>x.id===active);$('yes').textContent=p.helpful===1?'有帮助 ✓':'有帮助';$('no').textContent=p.helpful===0?'需要改进 ✓':'需要改进';say('感谢反馈')});
$('request').onsubmit=e=>{e.preventDefault();run(async()=>{if(!user){location.hash='my';say('登录后可以提交需求');return}await api('request',{topic:data('request').topic,consent:$('request').elements.consent.checked,ai_consent:$('request').elements.ai_consent.checked});$('request').reset();say('需求已提交')})};
function csvCell(x){let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
$('export').onclick=()=>{if(!active)return;const p=products.find(x=>x.id===active),money=p.kind==='money',rows=[money?['项目','备注','约定金额','实际金额']:['事项','备注','状态'],...entries.map(e=>money?[e.label,e.note,(e.planned/100).toFixed(2),(e.actual/100).toFixed(2)]:[e.label,e.note,e.status])];const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=p.id+'-records.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
run(refresh);
