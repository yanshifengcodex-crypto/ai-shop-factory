'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('aiMsg').textContent=s,el=(tag,t)=>{const n=document.createElement(tag);n.textContent=t;return n};
let busy=false;
async function api(path='',d){const r=await fetch('/api/admin/ai'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
async function load(){const d=await api();$('aiStatus').textContent=(d.bound?'AI 绑定存在':'AI 绑定缺失')+' · '+(d.enabled?'每日生产已启用':'模型调用已暂停')+' · '+d.model+' · 每 UTC 日最多 '+d.limit+' 次';$('aiQueue').replaceChildren(...d.topics.map(t=>el('p',t.topic+' · '+t.state)));$('aiRuns').replaceChildren(...d.runs.map(r=>el('p',r.day+' · '+r.state+' · '+r.detail+' · 输入 '+(r.input_tokens??'未知')+' / 输出 '+(r.output_tokens??'未知')+' tokens')))}
$('aiSettings').onsubmit=e=>{e.preventDefault();run(async()=>{await api('/settings',{enabled:true,confirm:e.target.elements.confirm.checked});await load();msg('已启用每日自动生产')})};
$('aiDisable').onclick=()=>run(async()=>{await api('/settings',{enabled:false});await load();msg('已暂停后续模型调用')});
$('aiTopic').onsubmit=e=>{e.preventDefault();run(async()=>{await api('/topic',{topic:e.target.elements.topic.value,confirm:e.target.elements.confirm.checked});e.target.reset();await load();msg('已加入队列')})};
$('aiRun').onclick=()=>run(async()=>{if(!confirm('运行今日唯一一次模型调用？必须已确认使用免费计划。'))return;const d=await api('/run',{confirm:true});await load();document.dispatchEvent(new Event('sf-cycle-done'));msg(d.detail||d.state)});
document.addEventListener('sf-cycle-done',()=>run(load));run(load);
})();
