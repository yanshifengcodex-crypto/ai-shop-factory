'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('factoryMsg').textContent=s;
const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
let busy=false;
async function api(path='',d){const r=await fetch('/api/admin/goods'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'操作失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
async function refresh(){const d=await api();$('factoryRuns').replaceChildren(...d.runs.map(r=>node('p',r.day+' · '+r.status+' · '+r.detail,'muted')));const list=$('factoryGoods');list.replaceChildren();
for(const g of d.goods){const card=node('article','','panel');card.append(node('h3',g.title),node('p',g.basis+' · v'+g.version+' · '+g.state),node('p','领取 '+g.claims+' · 有帮助 '+g.helpful_yes+' · 需改进 '+g.helpful_no,'muted'));
const details=node('details','');details.append(node('summary','查看完整商品内容'),node('p',g.kit.summary));for(const s of g.kit.sections)details.append(node('h4',s.heading),node('p',s.body));details.append(node('p',g.kit.limitations));const pre=node('pre',JSON.stringify(g.kit.rows,null,2));pre.style.whiteSpace='pre-wrap';details.append(pre);card.append(details);
if(g.state==='draft'){const edit=node('details','');edit.append(node('summary','修改交付物结构'));const t=node('textarea','');t.value=JSON.stringify(g.kit,null,2);t.rows=12;const save=node('button','保存草稿修订','secondary');save.type='button';save.onclick=()=>run(async()=>{await api('/revise',{id:g.id,kit:JSON.parse(t.value)});await refresh();msg('已保存新草稿版本')});edit.append(t,save);card.append(edit);
const form=node('form','');for(const [k,label] of [['original','原创与授权'],['quality','实际指南与表格质量'],['claims','事实说明及限制'],['platform','发布合规']]){const l=node('label','','check'),c=document.createElement('input');c.type='checkbox';c.name=k;c.required=true;l.append(c,document.createTextNode(label));form.append(l)}form.append(node('button','审核并发布','primary'));form.onsubmit=e=>{e.preventDefault();run(async()=>{const data={id:g.id};for(const k of ['original','quality','claims','platform'])data[k]=form.elements[k].checked;const r=await api('/publish',data);if(!r.ok)throw Error('状态已变化');await refresh();msg('已发布，用户可领取')})};card.append(form)}list.append(card)}
if(!list.childElementCount)list.append(node('p','暂无待审商品。需先有重复需求，运行每日经营循环。','muted'))}
$('factoryRefresh').onclick=()=>run(refresh);document.addEventListener('sf-cycle-done',()=>run(refresh));run(refresh);
})();
