'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('coldMsg').textContent=s;
const el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
let busy=false;
async function api(path='',d){const r=await fetch('/api/admin/cold'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
async function load(){const d=await api();$('coldStatus').textContent='探索商品 '+d.pilots.length+'/3 · '+(d.auto_publish?'固定模板自动公开已启用':'先审核后发布')+' · 不依赖注册用户';
$('coldSeedList').replaceChildren();for(const s of d.seed_catalog){const box=el('details','');box.append(el('summary',s.topic),el('p',s.kit.summary),...s.kit.sections.flatMap(x=>[el('h4',x.heading),el('p',x.body)]),el('p',s.kit.limitations));$('coldSeedList').append(box)}
$('coldRuns').replaceChildren();for(const r of d.runs){const box=el('details','','panel');box.append(el('summary',r.day+' · '+r.seed+' · '+r.state),el('p',r.detail));for(const item of r.evidence){const a=el('a',item.title+' · '+item.comments+' 条讨论');a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';box.append(a,el('p','公开线索，未人工核验','muted'))}$('coldRuns').append(box)}
$('coldTasks').replaceChildren();for(const p of d.pilots){const box=el('article','','panel');box.append(el('h3',p.title),el('p',p.basis+' · '+p.state));const t=d.tasks.find(x=>x.gid===p.gid);if(t){const a=el('a','打开独立商品页','primary');a.href='/p/'+p.gid;const share=el('p',location.origin+'/?ref='+encodeURIComponent(t.code)+'#goods');const copy=el('textarea','');copy.value=t.copy+'\n'+location.origin+'/?ref='+encodeURIComponent(t.code)+'#goods';copy.readOnly=true;box.append(a,share,copy,el('p','推广文案和链接已准备；尚未确认外部传播或成交。','muted'))}else box.append(el('p','待审核或准备推广','muted'));$('coldTasks').append(box)}}
$('coldSettings').onsubmit=e=>{e.preventDefault();run(async()=>{await api('/settings',{auto_publish:true,confirm:e.target.elements.confirm.checked});await load();msg('已启用限定自动公开')})};$('coldDisable').onclick=()=>run(async()=>{await api('/settings',{auto_publish:false});await load();msg('已暂停后续自动公开')});document.addEventListener('sf-cycle-done',()=>run(load));run(load);
})();
