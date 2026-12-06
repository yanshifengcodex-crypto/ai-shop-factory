'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('versionMsg').textContent=s;
const el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
let busy=false;
async function api(path='',d){const r=await fetch('/api/admin/versions'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
async function load(){const d=await api(),names=Object.fromEntries(d.metrics.map(m=>[m.id,m.title]));$('versionMetrics').replaceChildren(...d.metrics.map(m=>el('p',m.title+' · v'+m.version+' · 内容送达 '+m.delivered+' · 正向 '+m.yes+' · 负向 '+m.no+' · '+m.decision,'entry-row')));
const list=$('revisionDrafts');list.replaceChildren();for(const r of d.revisions){const card=el('article','','panel');card.append(el('h3',(names[r.gid]||r.gid)+' · v'+r.base_version+' → v'+(r.base_version+1)),el('p',r.basis+' · '+r.state));const preview=el('details','');preview.append(el('summary','查看完整改进稿'),el('p',r.kit.summary),...r.kit.sections.flatMap(s=>[el('h4',s.heading),el('p',s.body)]),el('p',r.kit.limitations),el('pre',JSON.stringify(r.kit.rows,null,2)));card.append(preview);
if(r.state==='draft'){const f=el('form','');for(const [k,t] of [['original','原创与授权'],['quality','质量及较旧版的实际改进'],['claims','说明真实'],['platform','发布合规']]){const l=el('label','','check'),c=document.createElement('input');c.name=k;c.type='checkbox';c.required=true;l.append(c,document.createTextNode(t));f.append(l)}f.append(el('button','审核并发布新版','primary'));f.onsubmit=e=>{e.preventDefault();run(async()=>{const p={id:r.gid,version:r.base_version};for(const k of ['original','quality','claims','platform'])p[k]=f.elements[k].checked;await api('/publish',p);await load();msg('新版已发布，旧版归档保留')})};const reject=el('button','拒绝本次修订','secondary');reject.type='button';reject.onclick=()=>run(async()=>{await api('/reject',{id:r.gid,version:r.base_version});await load();msg('已记录拒绝，不重复为此版自动生成')});card.append(f,reject)}list.append(card)}
if(!list.childElementCount)list.append(el('p','暂无修订稿；反馈达到阈值且启用 AI 后才自动生产。','muted'));
$('versionMemory').replaceChildren(el('h3','历史版本表现'),...d.history.map(m=>el('p',(names[m.gid]||m.gid)+' v'+m.version+' · 内容送达 '+m.delivered+' · 正向 '+m.yes+' · 负向 '+m.no,'entry-row')),el('h3','每日经营记忆'),...d.memory.map(m=>el('p',m.day+' · '+(names[m.gid]||m.gid)+' v'+m.version+' · '+m.decision+' · '+m.yes+' / '+m.no,'entry-row')))}
$('versionRefresh').onclick=()=>run(load);document.addEventListener('sf-cycle-done',()=>run(load));run(load);
})();
