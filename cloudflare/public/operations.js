'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const text=(id,value)=>{$(id).textContent=String(value)};
 let registeredURLs=new Set();
 const kinds={ai:'AI 资料',tutorial:'教程',template:'模板',tool:'工具',business:'副业案例',other:'其他'};
 const node=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n};
 function publicLink(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
 async function request(data){
  const r=await fetch('/api/admin/evolution/materials',data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const j=await r.json();if(!r.ok)throw Error(j.error||'材料接口暂不可用');return j;
 }
 async function load(){
  try{
   const d=await request(),sources=d.sources;
   registeredURLs=new Set(sources.map(x=>x.url));
   text('opsSourceCount',sources.length);text('opsRightsCount',sources.filter(x=>x.rights==='permission-recorded').length);
   text('opsMaterialState','已登记 '+sources.length+' 条来源；自动采集待开发');
   const rows=sources.map(x=>{
    const box=node('div','');box.className='entry-row';
    const href=publicLink(x.url),title=node(href?'a':'span',x.title);
    if(href){title.href=href;title.target='_blank';title.rel='noopener noreferrer'}
    box.append(title,node('p',(kinds[x.kind]||x.kind)+' · '+(x.rights==='permission-recorded'?'经营者已记录许可':'仅链接 / 待核验')));
    if(x.evidence)box.append(node('p',x.evidence));return box;
   });
   $('materialList').replaceChildren(...(rows.length?rows:[node('p','暂无登记来源。可先添加合法公开材料。')]));
   text('materialMsg','');
  }catch(e){text('materialMsg',e.message);text('opsSourceCount','—');text('opsRightsCount','—');text('opsMaterialState','材料库读取失败，待核查')}
 }
 $('materialRefresh').onclick=load;
 $('materialForm').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,button=f.querySelector('button'),data=Object.fromEntries(new FormData(f));data.confirm=f.elements.confirm.checked;button.disabled=true;
  try{await request(data);f.reset();await load();text('materialMsg','来源已保存；未下载、未上传、未外发。')}catch(err){text('materialMsg',err.message)}finally{button.disabled=false}
 };
 document.addEventListener('sf-overview-data',e=>{
  const d=e.detail,s=d.current,t=s.growth?.totals;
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
   const save=node('button',registeredURLs.has(x.url)?'已登记':'收录链接');save.type='button';save.disabled=registeredURLs.has(x.url);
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
