'use strict';
(()=>{
 const labels={opportunity:'机会分析',case:'案例参考',guide:'实操指南',resource:'优质资料'};
 const make=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n};
 const home=document.querySelector('.intel-home-grid'),grid=document.querySelector('.intel-grid');
 const status=document.getElementById('editorialFeedStatus');
 const templates={};let started=false;
 const retry=make('button','重新读取最新资讯','secondary');retry.type='button';retry.hidden=true;retry.onclick=()=>load();
 function prepareTemplates(){for(const c of document.querySelectorAll('.intel-card[data-category],.intel-home-item[data-category]'))if(!templates[c.dataset.category])templates[c.dataset.category]=c.querySelector('.sf-illustration')?.cloneNode(true)}
 if(!status||(!home&&!grid))return;
 status.after(retry);
 function sourceLink(row){
  let u;try{u=new URL(row.source);if(u.protocol!=='https:'||u.username||u.password)return null}catch{return null}
  const a=make('a','查看原始来源 ↗');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;
 }
 function thumb(row){
  const original=templates[row.category];if(original){const n=original.cloneNode(true),suffix='-'+row.id;for(const x of n.querySelectorAll('[id]')){const old=x.id;x.id=old+suffix;for(const y of n.querySelectorAll('[fill],[filter],[stroke]'))for(const key of ['fill','filter','stroke'])if(y.getAttribute(key)==='url(#'+old+')')y.setAttribute(key,'url(#'+x.id+')')}return n}
  const n=make('span',({opportunity:'研',case:'例',guide:'行',resource:'阅'})[row.category],'sf-thumb');
  n.setAttribute('aria-hidden','true');return n;
 }
 async function readDetail(row,host){
  host.replaceChildren(make('p','正在读取完整文章…','sf-status'));
  try{const r=await fetch('/api/editorial/detail/'+encodeURIComponent(row.id));if(!r.ok)throw Error('detail');const d=await r.json();
   if(d.article?.id!==row.id)throw Error('detail mismatch');
   host.replaceChildren();
   if(d.content_maturity==='short-note')host.append(make('p','历史短手记 · 正文尚未补齐，不视为完整实操教程。','sf-status'));
   if(d.revision_version>0)host.append(make('small','正文已审核更新 · 修订 '+d.revision_version,'sf-status'));
   if(d.detail?.sections?.length){
    const count=d.detail.sections.reduce((n,x)=>n+x.body.length,0),nav=make('nav',undefined,'sf-reading-toc');nav.setAttribute('aria-label','文章目录');
    nav.append(make('strong','本文目录'),make('small','预计阅读 '+Math.max(1,Math.ceil(count/450))+' 分钟 · '+d.detail.sections.length+' 节','sf-status'));
    const ol=make('ol');
    for(const [i,section] of d.detail.sections.entries()){
     const anchor='reading-'+row.id+'-'+i,li=make('li'),button=make('button',section.heading,'sf-toc-link');button.type='button';button.onclick=()=>document.getElementById(anchor)?.scrollIntoView({block:'start'});li.append(button);ol.append(li)
    }
    nav.append(ol);host.append(nav);
    for(const [i,section] of d.detail.sections.entries()){const part=make('section',undefined,'sf-reading-section');part.id='reading-'+row.id+'-'+i;part.append(make('h3',section.heading));for(const paragraph of section.body.split(/\n{2,}/).filter(x=>x.trim()))part.append(make('p',paragraph));host.append(part)}
   }
   else{const part=make('section',undefined,'sf-reading-section');part.append(make('h3','实操与下一步'),make('p',row.action),make('small','本文为短手记，尚未扩充为长篇教程。','sf-status'));host.append(part)}
   const risk=make('section',undefined,'sf-reading-section sf-reading-risk');risk.append(make('h3','适用条件与风险'),make('p',row.risk));host.append(risk);
   const files=make('section',undefined,'sf-reading-section sf-reading-attachments');files.append(make('h3','配套资料与附件'));
   if(d.attachments?.length){for(const item of d.attachments){if(!/^[a-f0-9-]{36}$/.test(item.id))continue;const link=make('a','查看资料与领取附件 →');link.href='/p/'+encodeURIComponent(item.id);const entry=make('div',undefined,'sf-reading-file');entry.append(make('strong',item.title),make('p',item.summary));if(item.purpose)entry.append(make('p','配套用途：'+item.purpose));entry.append(link);files.append(entry)}}
   else files.append(make('p',d.detail?'本文暂无已审核的配套附件；正文可以直接阅读。':'暂无已审核附件或完整正文。','sf-status'));
   host.append(files);
  }catch{host.replaceChildren(make('p','完整文章暂时无法读取，以下为已发布的摘要和实操说明。','sf-status'),make('p',row.action),make('p',row.risk));const b=make('button','重新读取','secondary');b.type='button';b.onclick=()=>readDetail(row,host);host.append(b)}
 }
 function article(row,compact){
  const a=make('article',undefined,compact?'intel-home-item':'intel-card');
  a.id='edition-'+row.id;a.dataset.category=row.category;a.dataset.evidence='reference';a.dataset.published=String(row.published||0);
  const info=make('div'),meta=make('div',undefined,'intel-card-meta');
  const idea=row.title.startsWith('【副业想法】'),lead=idea||row.title.startsWith('【待核实】');
  if(idea)a.dataset.idea='true';
  if(lead)a.dataset.evidence='explore';
  meta.append(make('span',idea?'副业想法':labels[row.category],'intel-type'),make('span',idea?'需求待验证 · 原创假设':lead?'待核实线索 · 非确认权益':'已编辑审核 · 非收益验证','sf-status'));
  meta.append(make('span',row.content_maturity==='short-note'?'历史短手记 · 正文待补':row.content_maturity==='body-present'?'有正文记录 · 实用价值待独立验证':'正文状态待核验','sf-status'));
  const heading=make(compact?'h3':'h2');const titleLink=make('a',row.title,'sf-editorial-title');titleLink.href='/insights?article='+encodeURIComponent(a.id)+'#'+encodeURIComponent(a.id);heading.append(titleLink);
  info.append(meta,heading,make('p',row.summary,'intel-fact'),make('small',row.day+(lead?' · 线索记录':' · 内容核对'),'sf-status'));
  if(lead)info.append(make('p',row.risk,'v4-evidence-note'));
  if(compact){const link=make('a','详情 →');link.href='/insights?article=edition-'+row.id+'#edition-'+row.id;const footer=make('div',undefined,'sf-card-footer');footer.append(make('small',row.source_label),link);info.append(footer);a.append(thumb(row),info);return a}
  const head=make('div',undefined,'sf-card-head');head.append(thumb(row),info);a.append(head);
  const focused=new URLSearchParams(location.search).get('article')===a.id;
  if(focused){a.classList.add('sf-reading-card');const content=make('div',undefined,'sf-reading-body');a.append(content);readDetail(row,content)}
  else{const more=make('a',row.content_maturity==='short-note'?'阅读短手记 →':'查看正文 →','sf-read-more');more.href='/insights?article='+encodeURIComponent(a.id)+'#'+encodeURIComponent(a.id);a.append(more);
  const action=make('details',undefined,'intel-action');action.append(make('summary','验证方法与风险边界'),make('p','可以怎么验证：'+row.action),make('p','风险与证据边界：'+row.risk));a.append(action)}
  const source=make('div',undefined,'intel-source'),link=sourceLink(row);source.append(make('span',row.source_label));if(link)source.append(link);a.append(source);
  const save=make('button','收藏','intel-save secondary');save.type='button';save.dataset.save='edition-'+row.id;save.setAttribute('aria-pressed','false');a.append(save);
  const feedback=make('div',undefined,'feedback');feedback.append(make('small','主动反馈（登录后保存，供选题分析）'));
  for(const [interest,label] of [[true,'想了解更多'],[false,'暂不感兴趣']]){const b=make('button',label,'secondary');b.type='button';b.onclick=async()=>{b.disabled=true;try{const r=await fetch('/api/customer/editorial-feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,interest,consent:true})});notice.textContent=r.status===401?'请先登录个人空间再提交反馈。':r.ok?'已保存反馈；可随时修改。':'反馈暂未保存。'}catch{notice.textContent='反馈暂未保存。'}finally{b.disabled=false}};feedback.append(b)}const notice=make('p','');notice.setAttribute('role','status');feedback.append(notice);a.append(feedback);
  return a;
 }
 async function load(){
  if(started)return;started=true;retry.hidden=true;status.textContent='正在读取最新审核资讯。';prepareTemplates();
  try{
   const r=await fetch('/api/editorial');if(!r.ok)throw Error('feed');
   const data=await r.json();if(!Array.isArray(data.items))throw Error('schema');
   const rows=[...new Map(data.items.filter(x=>x&&labels[x.category]&&typeof x.id==='string'&&/^[a-f0-9-]{36}$/.test(x.id)&&sourceLink(x)).map(x=>[x.id,x])).values()].sort((a,b)=>(Number(b.published)||0)-(Number(a.published)||0));
   if(home){home.prepend(...rows.filter(x=>x.content_maturity==='body-present').slice(0,6).map(x=>article(x,true)));for(const n of [...home.children].slice(6))n.remove();document.dispatchEvent(new Event('sf-editorial-loaded'))}
   if(grid){grid.prepend(...rows.map(x=>article(x,false)));document.dispatchEvent(new Event('sf-editorial-loaded'))}
   const valid=rows.map(x=>Number(x.published)).filter(x=>Number.isFinite(x)&&x>0&&x*1000<=Date.now()+300000);
   const formatter=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
   const today=formatter.format(new Date()),newToday=valid.filter(x=>formatter.format(new Date(x*1000))===today).length;
   status.textContent=rows.length?'今日已审核上新 '+newToday+' 条 · '+(valid.length?'最近发布 '+formatter.format(new Date(Math.max(...valid)*1000))+'（北京时间）':'发布时间暂不可核验')+' · 共 '+rows.length+' 条历史审核资讯（含待补正文短手记）；原创研究另见研究库。':'暂无新增已审核资讯，当前展示首期精选。';
   if(location.hash.startsWith('#edition-'))document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});
  }catch{started=false;retry.hidden=false;status.textContent='实时资讯读取失败，仍可阅读首期精选。'}
 }
 if(grid||document.body.dataset.storeView==='home')load();
 else document.addEventListener('sf-store-view',e=>{if(e.detail?.view==='home')load()});
})();
