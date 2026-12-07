(()=>{'use strict';
 const $=id=>document.getElementById(id),status=$('agentStatus');let busy=false,programs={};
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
 const states={reserved:'已预留 / 尚无完整结果','research-only':'来源观察完成','model-reviewed':'AI 候选研判完成','model-rejected':'模型结果未通过校验'};
 const actions={review_offer:'核对新福利',review_terms:'核对条款',review_partner:'核对推广机会',no_change:'暂未发现需处理变化'};
 async function api(path='',data){const r=await fetch('/api/admin/benefits'+path,{cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const d=await r.json();if(!r.ok)throw Error(d.error||'请求失败');return d}
 function rules(){const p=programs[$('referralId').value];const host=$('referralRules');host.replaceChildren();if(!p)return;const a=node('a','阅读官方推广规则 →');a.href=p.rules;a.target='_blank';a.rel='noopener noreferrer';host.append(a)}
 function render(d){
  programs=d.programs||{};const sel=$('referralId'),old=sel.value;sel.replaceChildren();for(const [id,p] of Object.entries(programs)){const o=node('option',p.platform+' · '+id);o.value=id;sel.append(o)}if(programs[old])sel.value=old;rules();
  $('agentSettings').elements.enabled.checked=d.model_enabled===true;
  $('agentSettings').elements.enabled.disabled=!d.free_gate||!d.model_bound;
  $('modelStatus').textContent='模型绑定：'+(d.model_bound?'已连接':'未连接')+'；免费门禁：'+(d.free_gate?'已确认':'未确认')+'；智能研判：'+(d.model_enabled?'已开启':'未开启');
  const runs=$('agentRuns');runs.replaceChildren();if(!d.runs?.length)runs.append(node('p','暂无每日运行记录。'));
  for(const r of d.runs||[]){
   const article=node('article',null,'benefit-card');article.append(node('h3',r.day+' · '+(states[r.state]||r.state)),node('p',r.detail));
   for(const e of r.report?.evidence||[]){const a=node('a',e.provider+' · '+e.state);a.href=e.url;a.target='_blank';a.rel='noopener noreferrer';article.append(a)}
   for(const c of r.report?.reasoning?.items||[]){article.append(node('strong',actions[c.action]||c.action),node('p',c.note),node('p','证据摘录：'+c.quote))}
   if(r.report?.reasoning?.next_priority?.length)article.append(node('p','下一轮优先：'+r.report.reasoning.next_priority.join('、')));
   runs.append(article)
  }
  const rows=$('referralRows');rows.replaceChildren();if(!d.links?.length)rows.append(node('p','还没有专属推广链接。普通官方入口不受影响。'));
  for(const link of d.links||[]){const row=node('article',null,'benefit-card');row.append(node('h3',(programs[link.id]?.platform||link.id)+' · '+(link.enabled?'已启用':'已停用')),node('p','上次核对：'+link.reviewed),node('p','累计跳转请求：'+((d.clicks||[]).find(x=>x.id===link.id)?.redirects||0)));const b=node('button','停用推广入口','secondary');b.type='button';b.disabled=!link.enabled;b.onclick=()=>task(async()=>{await api('/referral',{id:link.id,enabled:false});await refresh()});row.append(b);rows.append(row)}
 }
 async function refresh(){const d=await api();render(d);status.textContent='经营数据已连接。'}
 async function task(fn){if(busy)return;busy=true;status.textContent='正在处理…';for(const id of ['agentRefresh','agentRun'])$(id).disabled=true;try{await fn()}catch(e){status.textContent=e.message}finally{busy=false;for(const id of ['agentRefresh','agentRun'])$(id).disabled=false}}
 $('agentRefresh').onclick=()=>task(refresh);$('agentRun').onclick=()=>task(async()=>{await api('/run',{});await refresh()});
 $('agentSettings').onsubmit=e=>{e.preventDefault();task(async()=>{const f=e.target.elements;await api('/settings',{enabled:f.enabled.checked,confirm:f.confirm.checked});f.confirm.checked=false;await refresh()})};
 $('referralId').onchange=rules;
 $('referralForm').onsubmit=e=>{e.preventDefault();task(async()=>{const f=e.target.elements,id=$('referralId').value;await api('/referral',{id,enabled:true,url:f.url.value,rules:programs[id]?.rules,confirm:f.confirm.checked});f.url.value='';f.confirm.checked=false;await refresh()})};
 task(refresh);
})();