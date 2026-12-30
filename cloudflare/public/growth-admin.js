'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('growthMsg').textContent=s;
const el=(tag,t,cls)=>{const e=document.createElement(tag);e.textContent=t;if(cls)e.className=cls;return e},cash=n=>'¥'+(n/100).toFixed(2);
let busy=false;
async function api(path='',d){const r=await fetch('/api/admin/growth'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
function button(t,fn){const b=el('button',t,'secondary');b.type='button';b.onclick=()=>run(fn);return b}
async function refresh(){const d=await api(),t=d.totals;$('moneyTotals').textContent='已结算流入 '+cash(t.inflow)+' · 流出 '+cash(t.outflow)+' · 账本净额 '+cash(t.net)+' · 待结算 '+cash(t.pending);
 const p=d.practice,counts=$('practiceCounts'),note=$('practiceNote');if(counts&&note){const row=(label,x)=>label+'：开始 '+x.started+' · 完成 '+x.completed+' · 自报首单 '+x.first_order;counts.replaceChildren(...(p?.state==='voluntary-submissions'?[el('p',row('今日',p.today)),el('p',row('近7日',p.last7)),el('p',row('近30日',p.last30))]:[el('p',p?.state==='no-submissions'?'暂无自愿反馈，实际使用量未知':'实践统计暂不可用')]));note.textContent=p?.note||'不将注册、领取或匿名反馈作为使用人数。';}
 const c=$('campaigns');c.replaceChildren();for(const x of d.campaigns){const a=el('article','','panel'),url=new URL('/',location.origin);url.searchParams.set('ref',x.code);a.append(el('h3',x.name),el('p',x.channel+' · '+x.product+' · '+(x.enabled?'开放':'暂停')),el('p','注册 '+x.registrations+' · 已领取 '+x.activated+' · 账本净额 '+cash(x.net)),el('p',url.href,'muted'),button('复制分享链接',async()=>{await navigator.clipboard.writeText(url.href);msg('链接已复制')}),button(x.enabled?'暂停新归因':'恢复新归因',async()=>{await api('/toggle',{code:x.code,enabled:!x.enabled});await refresh()}));c.append(a)}if(!c.childElementCount)c.append(el('p','暂无真实渠道实验','muted'));
 const rows=$('moneyRows');rows.replaceChildren(...d.money.map(x=>el('p',x.day+' · '+x.platform+' · '+x.kind+' · '+x.status+' · '+cash(x.amount)+' · '+(x.code||'未归因')+' · '+x.ref,'entry-row')));if(!rows.childElementCount)rows.append(el('p','暂无账单，不能认定已获得收益','muted'))}
$('campaignForm').onsubmit=e=>{e.preventDefault();run(async()=>{await api('/campaign',Object.fromEntries(new FormData(e.target)));e.target.reset();await refresh();msg('推广链接已生成')})};
$('moneyForm').elements.day.value=new Date().toISOString().slice(0,10);
$('moneyForm').onsubmit=e=>{e.preventDefault();run(async()=>{const d=Object.fromEntries(new FormData(e.target));d.amount=Math.round(Number(d.amount)*100);d.confirm=e.target.elements.confirm.checked;const r=await api('/money',d);await refresh();msg(r.duplicate?'重复账单未重复入账':'账单已保存')})};
document.addEventListener('sf-cycle-done',()=>run(refresh));run(refresh);
})();
