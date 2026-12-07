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
 let catalog=[];
 const draftForm=$('benefitDraft'),catalogStatus=$('catalogStatus');
 function editDraft(row=null){delete draftForm.dataset.leadId;delete draftForm.dataset.leadVersion;
  draftForm.reset();draftForm.elements.version.value=String(row?.version||0);const item=row?.draft||row?.published;
  draftForm.elements.namedItem('id').readOnly=!!row;
  for(const name of ['id','provider','title','category','type','expires','url','quota','use','steps','eligibility','requirements','guide','risk'])if(item)draftForm.elements.namedItem(name).value=item[name]||'';
  draftForm.hidden=false;draftForm.elements.namedItem(row?'title':'id').focus();
 }
 function renderCatalog(d){
  catalog=d.items||[];const rows=$('catalogRows');rows.replaceChildren();
  catalogStatus.textContent='共 '+catalog.length+' 项资源，'+catalog.filter(x=>x.draft).length+' 项草稿。';
  for(const row of catalog){
   const item=row.draft||row.published;if(!item)continue;
   const article=node('article',null,'benefit-card');article.dataset.catalogId=row.id;
   const expired=row.published?.expires&&row.published.expires<new Date().toISOString().slice(0,10);
   article.append(node('p',item.provider),node('h3',item.title),node('p',(row.withdrawn?'已撤回':expired?'已过期':row.published?'已发布':'未发布')+(row.draft?' · 有待审核草稿':'')),node('p',item.quota));
   const a=node('a','核对官方来源 →');a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';article.append(a);
   const edit=node('button','编辑草稿','secondary');edit.type='button';edit.onclick=()=>editDraft(row);article.append(edit);
   if(row.draft){
    const review=node('form');for(const [key,label] of [['source_checked','官方来源真实'],['quota_checked','资格、额度、期限已核对'],['cost_checked','费用和超额风险已核对']]){
     const l=node('label',null,'check'),i=node('input');i.type='checkbox';i.name=key;i.required=true;l.append(i,document.createTextNode(' '+label));review.append(l);
    }
    const b=node('button','审核并发布','primary');b.type='submit';review.append(b);review.onsubmit=e=>{e.preventDefault();task(async()=>{await api('/catalog/publish',{id:row.id,version:row.version,source_checked:review.elements.source_checked.checked,quota_checked:review.elements.quota_checked.checked,cost_checked:review.elements.cost_checked.checked});await refresh()})};article.append(review)
   }
   if(row.published&&!row.withdrawn){const b=node('button','撤回福利','secondary');b.type='button';b.onclick=()=>{if(!confirm('确认撤回该福利？用户侧将不再展示。'))return;task(async()=>{await api('/catalog/withdraw',{id:row.id,version:row.version,confirm:true});await refresh()})};article.append(b)}
   rows.append(article)
  }
 }
 $('catalogNew').onclick=()=>editDraft();$('catalogCancel').onclick=()=>{draftForm.reset();draftForm.hidden=true};
 draftForm.onsubmit=e=>{e.preventDefault();task(async()=>{const d=Object.fromEntries(new FormData(draftForm));d.version=Number(d.version);if(draftForm.dataset.leadId){if(!confirm('已独立核对官方来源？此操作仅保存草稿，不发布。'))return;await api('/leads/draft',{id:draftForm.dataset.leadId,version:Number(draftForm.dataset.leadVersion),confirm:true,source_checked:true,draft:d});delete draftForm.dataset.leadId;delete draftForm.dataset.leadVersion}else await api('/catalog/draft',d);draftForm.hidden=true;await refresh()})};
 const issueLabels={expired:'活动已结束',broken_link:'官方链接失效',unexpected_cost:'出现意外费用',eligibility_changed:'领取资格变化',guide_outdated:'教程过时',other:'其他问题'},progressLabels={applying:'领取中',claimed:'自报已领取',blocked:'遇到困难'};
 function renderReports(d){
  const root=$('reportRows');root.replaceChildren();$('reportStatus').textContent=(d.items?.length||0)+' 组待核对反馈 · 用户自报数据';
  const groups=new Map();for(const x of d.items||[]){if(!groups.has(x.id))groups.set(x.id,{issues:[],progress:[]});groups.get(x.id).issues.push(x)}for(const x of d.progress||[]){if(!groups.has(x.id))groups.set(x.id,{issues:[],progress:[]});groups.get(x.id).progress.push(x)}
  for(const [id,data] of groups){const row=catalog.find(x=>x.id===id),item=row?.published||row?.draft,a=node('article',null,'benefit-card');a.dataset.reportId=id;a.append(node('h3',item?.title||id));if(data.progress.length)a.append(node('p',data.progress.map(p=>(progressLabels[p.state]||p.state)+' '+p.n).join(' · ')));if(item?.url){const link=node('a','核对官方来源 →');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';a.append(link)}for(const issue of data.issues){a.append(node('strong',(issueLabels[issue.reason]||issue.reason)+' · '+issue.n+' 条'));const b=node('button','已核对此类反馈','secondary');b.type='button';b.onclick=()=>{if(!confirm('确认已经核对相关反馈？此操作不会自动修改或重新发布福利。'))return;task(async()=>{await api('/reports/review',{id,reason:issue.reason,latest:issue.latest,confirm:true});await refresh()})};a.append(b)}root.append(a)}
  if(!groups.size)root.append(node('p','暂无领取记录或待核对反馈。'));
 }
 function renderLeads(d){
 const root=$('adminLeadRows');root.replaceChildren();const items=d.items||[];$('adminLeadStatus').textContent=items.filter(x=>x.state==='pending').length+' 条待核对线索';
 for(const x of items){const a=node('article',null,'benefit-card');a.dataset.adminLead=x.id;a.append(node('h3',x.title),node('p',x.provider+' · '+x.state),node('p',x.url),node('p',x.note));if(x.decision)a.append(node('p',x.decision));if(x.state==='pending'){
 const reject=node('button','不采纳','secondary');reject.type='button';reject.onclick=()=>{const reason=prompt('请填写核对结果（最多200字）');if(!reason)return;task(async()=>{await api('/leads/reject',{id:x.id,version:x.version,confirm:true,reason});await refresh()})};a.append(reject);
 const b=node('button','核对并生成目录草稿','secondary');b.type='button';b.onclick=()=>{editDraft();const f=draftForm.elements;f.namedItem('id').value='lead-'+x.id.slice(0,8);f.namedItem('provider').value=x.provider;f.namedItem('title').value=x.title;f.namedItem('category').value=x.category;f.namedItem('url').value='';draftForm.dataset.leadId=x.id;draftForm.dataset.leadVersion=String(x.version);$('catalogStatus').textContent='正在从投稿建立草稿：请独立填写已核对的官方地址和领取条件。';draftForm.scrollIntoView({block:'start'});};a.append(b)
 }root.append(a)}
 }
 async function refresh(){const [d,c,r,l]=await Promise.all([api(),api('/catalog'),api('/reports'),api('/leads')]);render(d);renderCatalog(c);renderReports(r);renderLeads(l);status.textContent='经营数据已连接。'}

 async function task(fn){if(busy)return;busy=true;status.textContent='正在处理…';for(const id of ['agentRefresh','agentRun'])$(id).disabled=true;try{await fn()}catch(e){status.textContent=e.message}finally{busy=false;for(const id of ['agentRefresh','agentRun'])$(id).disabled=false}}
 $('agentRefresh').onclick=()=>task(refresh);$('agentRun').onclick=()=>task(async()=>{await api('/run',{});await refresh()});
 $('agentSettings').onsubmit=e=>{e.preventDefault();task(async()=>{const f=e.target.elements;await api('/settings',{enabled:f.enabled.checked,confirm:f.confirm.checked});f.confirm.checked=false;await refresh()})};
 $('referralId').onchange=rules;
 $('referralForm').onsubmit=e=>{e.preventDefault();task(async()=>{const f=e.target.elements,id=$('referralId').value;await api('/referral',{id,enabled:true,url:f.url.value,rules:programs[id]?.rules,confirm:f.confirm.checked});f.url.value='';f.confirm.checked=false;await refresh()})};
 task(refresh);
})();