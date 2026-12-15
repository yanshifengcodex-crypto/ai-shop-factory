'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const text=(id,value)=>{$(id).textContent=String(value)};
 const views=[...document.querySelectorAll('[data-view]')],nav=[...document.querySelectorAll('[data-nav]')];
 function navigate(){
  const hash=location.hash.slice(1)||'overview';
  if(hash==='sf-main')return;
  const target=document.getElementById(hash);
  const view=target?.closest('[data-view]')?.dataset.view||'overview';
  for(const item of views)item.hidden=item.dataset.view!==view;
  for(const a of nav){if(a.dataset.nav===view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  document.body.dataset.opsView=view;const title=views.find(x=>x.dataset.view===view)?.querySelector('h1')?.textContent;if(title)document.title=title+' · 外快 · 经营工作台';
  if(target&&target!==target.closest('[data-view]'))requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));
  else window.scrollTo(0,0);
 }
 window.addEventListener('hashchange',navigate);
 navigate();
 text('opsToday',new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(new Date())+' · 北京时间');
 document.addEventListener('sf-overview-error',()=>{text('opsConnection','经营数据读取失败');$('opsConnection').dataset.state='error'});
 let registeredURLs=new Set();
 let sourceRows=[];

 const kinds={ai:'AI 资料',tutorial:'教程',template:'模板',tool:'工具',business:'副业案例',other:'其他'};
 const node=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n};
 function publicLink(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
 async function request(data){
  const r=await fetch('/api/admin/evolution/materials',data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const j=await r.json();if(!r.ok)throw Error(j.error||'材料接口暂不可用');return j;
 }
 function renderSources(){
   const query=$('materialSearch').value.trim().toLowerCase();
   const rows=sourceRows.filter(x=>[x.title,x.url,kinds[x.kind],x.evidence,x.rights==='permission-recorded'?'已记录许可':'仅链接 待核验'].join(' ').toLowerCase().includes(query)).map(x=>{
    const box=node('div','');box.className='entry-row';
    const href=publicLink(x.url),title=node(href?'a':'span',x.title);
    if(href){title.href=href;title.target='_blank';title.rel='noopener noreferrer'}
    box.append(title,node('p',(kinds[x.kind]||x.kind)+' · '+(x.rights==='permission-recorded'?'经营者已记录许可':'仅链接 / 待核验')));
    if(x.evidence)box.append(node('p',x.evidence));return box;
   });
   $('materialList').replaceChildren(...(rows.length?rows:[node('p',(query?'没有符合筛选条件的来源。':'暂无登记来源。可先添加合法公开材料。'))]));

 }
 $('materialSearch').addEventListener('input',renderSources);
 async function load(){
  try{
   const d=await request(),sources=d.sources;
   registeredURLs=new Set(sources.map(x=>x.url));
   text('opsSourceCount',sources.length);text('opsRightsCount',sources.filter(x=>x.rights==='permission-recorded').length);
   text('opsMaterialState','已登记 '+sources.length+' 条来源；来源不等于已存储文件');
   sourceRows=sources;renderSources();
   for(const b of document.querySelectorAll('#materialLeads button[data-source]'))if(registeredURLs.has(b.dataset.source)){b.textContent='已登记';b.disabled=true}
   text('materialMsg','');
  }catch(e){text('materialMsg',e.message);text('opsSourceCount','—');text('opsRightsCount','—');text('opsMaterialState','材料库读取失败，待核查')}
 }
 const materialStates={'stored-draft':'已入库待独立审核','no-qualified-content':'已确认无合格内容','partial':'部分入库，需核查','source-unavailable':'来源请求异常','source-http-403':'来源拒绝请求','source-http-429':'来源限流','source-http-error':'来源 HTTP 异常','source-read-error':'来源读取异常','db-init-failed':'数据库初始化异常','db-write-failed':'数据库写入异常','db-receipt-failed':'数据库回执异常','invalid-manifest':'清单校验未通过','missing':'尚未取得投递包','changed-after-import':'已入库包发生变更'};
 const materialTime=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 function materialRunLabel(x){return x.day+' · '+(materialStates[x.state]||x.state)+' · 回执 '+(Number.isFinite(x.checked)&&x.checked>0?materialTime.format(new Date(x.checked*1000))+' 北京时间':'未知')+' · 来源 '+(x.sources??'—')+'，草稿 '+(x.materials??'—')+'，文件清单 '+(x.awaiting_files??'—')+'，未匹配 '+(x.skipped??'—')}
 async function materialSkillStatus(){
  const r=await fetch('/api/editorial/material-status',{cache:'no-store'}),d=await r.json();
  if(!r.ok)throw Error(d.error||'回执读取失败');
  const select=$('materialSkillDay'),previous=select.value;
  const days=Array.isArray(d.recovery_days)?d.recovery_days.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)):[];
  select.replaceChildren(new Option('今天及昨天（默认）',''),...days.map(x=>new Option(x,x)));
  if(days.includes(previous))select.value=previous;
  $('materialSkillSync').disabled=!d.enabled;
  text('materialSkillStatus',(d.enabled?'资料同步已启用':'资料同步未启用')+' · 每小时北京时间37/47分计划同步；配置不代表实际执行。'+(d.runs.length?'':' 尚无真实回执'));
  const list=$('materialSkillRuns');list.replaceChildren(...d.runs.map(x=>node('li',materialRunLabel(x))));
  const triggers={'internal':'内部运行','manual':'管理员补偿','cron-independent':'独立定时','cron-shared':'共享定时'},transports={'none':'未取源','github-raw':'GitHub Raw','github-contents':'GitHub Contents','deployment-bundle':'部署内置清单'};
  const attempts=Array.isArray(d.attempts)?d.attempts:[];
  $('materialSkillAttempts').replaceChildren(...(attempts.length?attempts.map(x=>node('li',x.day+' · '+(triggers[x.trigger]||'未知触发')+' · '+(x.started?materialTime.format(new Date(x.started*1000)):'未知')+' 北京时间 · '+(materialStates[x.state]||({started:'已开始，尚无结束回执',duplicate:'已有成功回执，跳过'}[x.state])||x.state)+' · '+(transports[x.transport]||'未知来源')+(x.finished?' · 已结束':' · 未确认结束'))):[node('li','尚无新版执行尝试记录；不能由旧入库回执推断新任务已运行。')]));
 }
 $('materialSkillSync').onclick=async()=>{
  const b=$('materialSkillSync');b.disabled=true;text('materialSkillStatus','正在同步待审资料……');
  try{const day=$('materialSkillDay').value;const r=await fetch('/api/admin/material-inbox/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,...(day?{day}:{})})}),d=await r.json();if(!r.ok)throw Error(d.error||'同步失败');await materialSkillStatus();const results=Array.isArray(d.runs)?d.runs:[];text('materialSkillResult',results.length?results.map(x=>x.day+'：'+(materialStates[x.state]||x.state)+(x.duplicate?'（已有回执，未重复导入）':'')).join('；')+'。入库不是发布。':'未返回实际同步回执。');await load();$('libraryRefresh').click();$('factoryRefresh').click()}
  catch(e){text('materialSkillResult','同步失败：'+e.message)}finally{b.disabled=false}
 };
 materialSkillStatus().catch(e=>text('materialSkillStatus','回执读取失败：'+e.message));
 $('materialRefresh').onclick=load;
 $('materialForm').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,button=f.querySelector('button'),data=Object.fromEntries(new FormData(f));data.confirm=f.elements.confirm.checked;button.disabled=true;
  try{await request(data);f.reset();await load();text('materialMsg','来源已保存；未下载、未上传、未外发。')}catch(err){text('materialMsg',err.message)}finally{button.disabled=false}
 };
 document.addEventListener('sf-overview-data',e=>{
  const d=e.detail,s=d.current,t=s.growth?.totals;
  const preview=$('opsHistoryPreview');
  preview.replaceChildren(...(d.history.length?d.history.slice(0,4).map(row=>{const n=node('div','');n.className='sf-ops-history-row';n.append(node('b',row.day||'日期缺失'),node('span','基础经营循环'),node('span',Array.isArray(row.actions)?row.actions.length+' 项任务':'任务数未知'),node('span','基础支出 '+(Number.isFinite(row.spend)?'¥'+row.spend:'—')),node('span','已有快照 · 非商业验证'));return n}):[node('p','暂无经营循环记录；独立研究任务见研发产出。')]));
  text('opsConnection','经营数据已连接');$('opsConnection').dataset.state='connected';
  const p=d.loopPlan;
  if(p){text('opsFocus','下一轮建议：'+p.reason);text('opsPrevious',p.previous_day?'继承 '+p.previous_day+' 的经营记录 · 当前仅决策建议，执行尚未接入通用调度':'首次规划 · 当前仅决策建议，执行尚未接入通用调度')}
  if(t){text('opsNet','¥'+(t.net/100).toFixed(2));text('opsSettlement','账本净额；'+t.settled_count+' 条结算流水，待结算 ¥'+(t.pending/100).toFixed(2));text('opsCampaignCount',s.growth.campaigns.length)}
  text('opsLast',d.history[0]?.day||'尚无记录');
  const sources=new Set(d.market.flatMap(m=>m.sources.map(x=>x.url)));
  text('opsLeadCount',sources.size);
  const leads=new Map();
  for(const scan of d.market){
   for(const x of scan.sources){if(!leads.has(x.url)&&publicLink(x.url))leads.set(x.url,{...x,topic:scan.topic})}
  }
  const items=[...leads.values()].slice(0,15).map(x=>{
   const box=node('div','');box.className='entry-row';
   const content=node('div',''),a=node('a',x.name);a.href=publicLink(x.url);a.target='_blank';a.rel='noopener noreferrer';
   content.append(a,node('p','公开研究 · '+x.topic+' · 许可标识 '+(x.license||'unknown')+' · 待核验'));
   const save=node('button',registeredURLs.has(x.url)?'已登记':'收录链接');save.type='button';save.dataset.source=x.url;save.disabled=registeredURLs.has(x.url);
   save.onclick=async()=>{save.disabled=true;try{
    if(registeredURLs.has(x.url)){save.textContent='已登记';return}
    await request({title:String(x.name).slice(0,120),url:x.url,kind:x.topic.startsWith('ai-')?'ai':'tool',rights:'link-only',evidence:'公开研究线索；原始许可仍须核实。'});
    await load();save.textContent='已登记';
   }catch(err){text('materialMsg',err.message);save.disabled=false}};
   box.append(content,save);return box;
  });
  $('materialLeads').replaceChildren(...(items.length?items:[node('p','暂无公开研究线索，运行经营循环后查看真实结果。')]));

  text('opsMarketState',d.market.length?'最近 '+d.market[0].day+' · '+d.market[0].state+'；非已验证副业':'尚无研究记录');
 });
 load();
})();
