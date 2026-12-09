'use strict';
(()=>{
// Task-oriented search: conservative, curated aliases; never synthesizes catalog entries.
const searchAliases=[["免费服务器","免费部署","免费云服务","免费主机","free hosting","free tier"],["部署","上线","托管","hosting","deploy"],["网盘","云存储","文件整理","文件交付"],["复盘","经营记录","实践总结","试错记录"],["副业成本预算表","成本预算","预算表","成本测算","收支表"],["报价","定价","服务费","报价单"],["域名","domain","自定义域名"],["零基础副业","无代码","零代码","新手入门"],["自托管","self-hosted","self hosting","自建服务"]];
const normalizeSearch=value=>String(value??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
function searchScore(item,query){
 const q=normalizeSearch(query);if(!q)return 0;
 const title=normalizeSearch(item.title),summary=normalizeSearch(item.summary),extra=normalizeSearch(item.extra);
 const terms=q.split(' ').filter(Boolean);let total=title===q?120:title.includes(q)?80:summary.includes(q)?20:0;
 for(const term of terms){
  const variants=new Set([term]);for(const group of searchAliases)if(group.includes(term))for(const alias of group)variants.add(alias);
  let best=0;for(const v of variants){const weight=v===term?1:0.55;best=Math.max(best,(title.includes(v)?40:summary.includes(v)?16:extra.includes(v)?6:0)*weight)}
  if(!best)return -1;total+=best;
 }
 return total;
}
// End task-oriented search.
const $=id=>document.getElementById(id),savedOnly=location.pathname==='/favorites';
const labels={benefit:'免费福利',editorial:'副业情报',goods:'资料',tool:'工具'};
const keyByType={benefit:'sf-benefits-saved',editorial:'sf-intel-saved-v1'};
const state={rows:[],errors:[],ready:false,identity:'loading',available:[],saved:{benefit:new Set(),editorial:new Set()},busy:false,loadId:0};
function node(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n}
function local(type){try{const a=JSON.parse(localStorage.getItem(keyByType[type])||'[]');return new Set(Array.isArray(a)?a.filter(x=>typeof x==='string').slice(0,300):[])}catch{return new Set()}}
async function api(path,data){const r=await fetch(path,{cache:'no-store',credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});if(!r.ok){const e=Error('请求失败');e.status=r.status;throw e}return r.json()}
const row=(type,id,title,summary,href,extra='')=>({type,id,title,summary,href,extra});
async function benefitPages(query=''){let all=[],offset=0;for(let page=0;page<10;page++){const d=await api('/api/benefits?offset='+offset+(query?'&q='+encodeURIComponent(query):''));all.push(...d.items);if(d.next_offset==null)return {items:all,partial:false};offset=d.next_offset}return {items:all,partial:true}}
const benefitRow=x=>row('benefit',x.id,x.title,x.summary,'/benefits?item='+encodeURIComponent(x.id),[x.provider,x.conditions].join(' '));
const detail=id=>'/insights?article='+encodeURIComponent(id)+'#'+encodeURIComponent(id);
async function staticEditorial(){const r=await fetch('/insights',{cache:'no-store'});if(!r.ok)throw Error('情报页面不可用');const doc=new DOMParser().parseFromString(await r.text(),'text/html');return [...doc.querySelectorAll('.intel-card[id]')].filter(c=>/^intel-[1-6]$/.test(c.id)).map(c=>row('editorial',c.id,c.querySelector('h2')?.textContent||'',c.querySelector('.intel-fact')?.textContent||'',detail(c.id),c.textContent||''))}
async function readIdentity(){const both=await Promise.allSettled([api('/api/customer/editorial-bookmarks'),api('/api/customer/benefit-personal?include=1')]);const [ed,be]=both;if(both.every(x=>x.status==='rejected'&&x.reason.status===401))return {identity:'guest',available:['editorial','benefit'],saved:{editorial:local('editorial'),benefit:local('benefit')},history:[]};const valid=both.map(x=>x.status==='fulfilled');if(valid.some(Boolean)&&!both.some(x=>x.status==='rejected'&&x.reason.status===401))return {identity:valid.every(Boolean)?'account':'partial',available:['editorial','benefit'].filter((_,i)=>valid[i]),saved:{editorial:new Set(valid[0]?ed.value.items:[]),benefit:new Set(valid[1]?be.value.saved:[])},history:valid[1]?be.value.unavailable||[]:[],personalActive:valid[1]?be.value.active||[]:[]};return {identity:'error',available:[],saved:{editorial:new Set(),benefit:new Set()},history:[]}}
async function load(){const loadId=++state.loadId;state.ready=false;state.rows=[];state.errors=[];state.identity='loading';state.available=[];state.saved={benefit:new Set(),editorial:new Set()};render();const jobs=[['基础情报',staticEditorial()],['新增情报',api('/api/editorial').then(d=>d.items.map(x=>row('editorial','edition-'+x.id,x.title,x.summary,detail('edition-'+x.id),[x.category,x.action,x.risk,x.source_label].join(' '))))],['福利',benefitPages().then(d=>{if(d.partial&&loadId===state.loadId)state.errors.push('福利搜索仅覆盖前2000条，可前往多鱼寻宝继续浏览');return d.items.map(benefitRow)})],['资料与工具',api('/api/customer/catalog').then(d=>[...d.goods.map(x=>row('goods',x.id,x.title,x.summary,'/resources?kit='+encodeURIComponent(x.id))),...d.products.map(x=>row('tool',x.id,x.name,x.description,'/tools?q='+encodeURIComponent(x.name),x.tag))])]];const [results,id]=await Promise.all([Promise.allSettled(jobs.map(x=>x[1])),readIdentity()]);if(loadId!==state.loadId)return;Object.assign(state,id);for(let i=0;i<results.length;i++){const r=results[i];if(r.status==='fulfilled')state.rows.push(...r.value);else state.errors.push(jobs[i][0])}if(savedOnly&&['account','partial'].includes(id.identity))for(const x of id.personalActive||[]){if(!state.rows.some(y=>y.type==='benefit'&&y.id===x.id))state.rows.push(row('benefit',x.id,x.title,x.summary,'/benefits?item='+encodeURIComponent(x.id),x.provider))}if(savedOnly&&['account','partial'].includes(id.identity))for(const x of id.history)if(!state.rows.some(y=>y.type==='benefit'&&y.id===x.id))state.rows.push({...row('benefit',x.id,x.title,x.active?'福利已过期':'福利已撤回',null,x.provider),unavailable:true});state.ready=true;render();refreshBenefitSearch()}
function render(){const list=$('exploreResults');list.replaceChildren();$('exploreRelated').hidden=true;$('exploreRelatedList').replaceChildren();$('exploreEmpty').hidden=true;$('exploreDemand').hidden=true;$('explorePolicyHelp').hidden=true;$('accountNav').textContent=['account','partial'].includes(state.identity)?'个人空间':'登录 / 注册';$('exploreRetry').hidden=state.ready&&!state.errors.length&&!['error','partial'].includes(state.identity)&&!state.benefitSearchError;$('exploreRetry').disabled=!state.ready||state.busy;$('exploreAccount').textContent=state.identity==='account'?'当前账号收藏已同步':state.identity==='guest'?'游客模式：仅显示当前浏览器收藏，登录后可查看账号记录':state.identity==='partial'?'部分账号收藏暂不可用，已连接的分类仍可使用':state.identity==='error'?'账号收藏连接失败，未使用旧账号记录':'正在检查账号状态……';$('exploreLogin').hidden=state.identity!=='guest';if(!state.ready){$('exploreStatus').textContent='正在连接目录……';return}
const q=$('exploreQuery').value.trim().normalize('NFKC').toLowerCase(),type=$('exploreType').value;
$('explorePolicyHelp').hidden=savedOnly||!!type||!/(隐私|注销|账号安全|个人数据|privacy|delete account)/i.test(q);
const currentRows=(!savedOnly&&q&&state.benefitQuery===q&&state.benefitMatches)?[...new Map([...state.rows,...state.benefitMatches].map(x=>[x.type+':'+x.id,x])).values()]:state.rows;const results=currentRows.filter(x=>(!type||x.type===type)&&(!savedOnly||state.saved[x.type]?.has(x.id))).map(x=>({x,score:searchScore(x,q)})).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score).map(x=>x.x);
const warning=(state.errors.length?' · 目录提示：'+state.errors.join('、'):'')+(!savedOnly&&q&&state.benefitQuery===q?(state.benefitSearching?' · 正在补查全部福利目录…':state.benefitSearchError?' · 福利补查失败，请重试':state.benefitPartial?' · 福利匹配超过2000条，请缩小关键词':''):'');
$('exploreStatus').textContent=(savedOnly&&state.identity==='error'?'暂无法读取收藏':results.length?(savedOnly?'已收藏 ':'找到 ')+results.length+' 项内容':state.benefitSearching?'正在补查福利目录…':state.errors.length||state.benefitSearchError?'已连接的目录暂无匹配；部分目录未完成读取，请重试。':savedOnly?(q||type?'收藏中暂无符合筛选条件的内容。':'还没有收藏。'):'暂无匹配内容，试试更短的关键词或其他内容类型。')+warning;
if(!results.length&&!state.errors.length&&!state.benefitSearching&&!state.benefitSearchError&&!['error','partial'].includes(state.identity)){const empty=$('exploreEmpty');empty.hidden=false;$('exploreEmptyTitle').textContent=savedOnly?(q||type?'未找到符合条件的收藏':'还没有收藏'):'换个方向找找';$('exploreEmptyText').textContent=savedOnly&&!q&&!type?'把感兴趣的手记和福利收藏起来，下次接着看。':(savedOnly?'清除关键词或选择全部类型，查看已经收藏的内容。':'当前公开目录没有符合此筛选条件的内容。试试更短的关键词，或浏览其他栏目。');$('exploreDemand').hidden=savedOnly||!q;}
// Show limited, explicitly labeled related reading only when the current public
// article itself contains the corresponding conditional cost evidence.
// Never use this section to inflate exact catalog matches.
if(!savedOnly&&!results.length&&(!type||type==='editorial')&&!state.errors.length&&!state.benefitSearching&&!state.benefitSearchError&&['零成本','0成本','零预算','0预算'].includes(q)){
 const references=[
  {id:'intel-1',evidence:'使用已有电脑和本地存储时新增费用为 0',note:'先用已有电脑与本地存储制作交付样例；真实网盘、传输及维护可能收费。'},
  {id:'intel-4',evidence:'新增软件成本可为 0（符合免费计划条件时）',note:'已有设备且符合免费计划时，可先试做表单和预约流程；预计45–90分钟，不保证长期免费。'}
 ];
 for(const ref of references){
  const item=state.rows.find(x=>x.type==='editorial'&&x.id===ref.id&&normalizeSearch(x.extra).includes(normalizeSearch(ref.evidence)));
  if(!item)continue;
  const card=node('article',null,'explore-related-item'),a=node('a',item.title+' →');
  a.href=item.href;card.append(a,node('p',ref.note));$('exploreRelatedList').append(card);
 }
 const count=$('exploreRelatedList').children.length;
 if(count){$('exploreRelatedTitle').textContent=count===2?'可以先参考这两个低投入实操':'可以先参考这个低投入实操';$('exploreRelated').hidden=false}
}
for(const x of results){const c=node('article',null,'benefit-card');c.append(node('small',labels[x.type],'explore-result-type'),node('h2',x.title),node('p',x.summary));const actions=node('div',null,'explore-actions');if(x.href){const a=node('a','查看详情 →');a.href=x.href;actions.append(a)}if(state.saved[x.type]){const on=state.saved[x.type].has(x.id),b=node('button',on?'取消收藏':'收藏','secondary');b.type='button';b.disabled=state.busy||!state.available.includes(x.type);b.onclick=()=>toggle(x,on);actions.append(b)}c.append(actions);list.append(c)}}
async function toggle(x,on){if(state.busy||!state.available.includes(x.type))return;state.busy=true;render();try{if(['account','partial'].includes(state.identity)){if(x.type==='editorial')state.saved.editorial=new Set((await api('/api/customer/editorial-bookmarks',{id:x.id,saved:!on})).items);else{await api('/api/customer/benefit-save',{id:x.id,enabled:!on});state.saved.benefit=new Set((await api('/api/customer/benefit-personal')).saved)}}else{const next=new Set(state.saved[x.type]);if(on)next.delete(x.id);else if(next.size<300)next.add(x.id);else throw Error('本机收藏已达上限');localStorage.setItem(keyByType[x.type],JSON.stringify([...next]));state.saved[x.type]=next}$('exploreMessage').textContent=on?'已取消收藏。':'多鱼：好东西先留着，收藏已保存。'}catch(e){$('exploreMessage').textContent='收藏未能确认保存，请重试';if(e.status===401){state.identity='error';state.available=[];state.saved={benefit:new Set(),editorial:new Set()}}}finally{state.busy=false;render()}}
$('exploreTitle').textContent=savedOnly?'我的收藏':'发现好资源';$('exploreIntro').textContent=savedOnly?'收藏的福利与手记，随时回来查看。':'搜索副业、福利、资料和工具。';$(savedOnly?'exploreSavedTab':'exploreSearchTab').setAttribute('aria-current','page');if(savedOnly){$('exploreType').querySelector('[value=goods]').remove();$('exploreType').querySelector('[value=tool]').remove()}const navSearch=document.querySelector('.nav a[href="/search"]');if(navSearch&&!savedOnly)navSearch.setAttribute('aria-current','page');const params=new URLSearchParams(location.search);$('exploreQuery').value=(params.get('q')||'').slice(0,100);if([...$('exploreType').options].some(o=>o.value===params.get('type')))$('exploreType').value=params.get('type');
let benefitTimer,benefitRequest=0;
function refreshBenefitSearch(){clearTimeout(benefitTimer);const seq=++benefitRequest,q=$('exploreQuery').value.trim().normalize('NFKC').toLowerCase().slice(0,100),type=$('exploreType').value;
 state.benefitQuery=q;state.benefitMatches=null;state.benefitSearching=false;state.benefitSearchError=false;state.benefitPartial=false;
 if(savedOnly||!state.ready||!q||(type&&type!=='benefit')){render();return}
 state.benefitSearching=true;render();benefitTimer=setTimeout(async()=>{try{const result=await benefitPages(q);if(seq!==benefitRequest)return;state.benefitMatches=result.items.map(benefitRow);state.benefitPartial=result.partial}catch{if(seq===benefitRequest)state.benefitSearchError=true}finally{if(seq===benefitRequest){state.benefitSearching=false;render()}}},250)}
function updateQuery(){const u=new URL(location.href),q=$('exploreQuery').value.trim(),type=$('exploreType').value;for(const [k,v] of [['q',q],['type',type]]){if(v)u.searchParams.set(k,v);else u.searchParams.delete(k)}try{history.replaceState(null,'',u)}catch{}render();refreshBenefitSearch()}
// Explicit user action only; no search telemetry or automatic demand submission.
$('exploreDemandLink').addEventListener('click',()=>{if(savedOnly||$('exploreDemand').hidden)return;const q=$('exploreQuery').value.trim();try{sessionStorage.setItem('sf-demand-prefill',JSON.stringify({topic:q.slice(0,80),created:Date.now()}))}catch{/* request form remains available */}});
$('exploreForm').onsubmit=e=>{e.preventDefault();updateQuery()};$('exploreQuery').oninput=updateQuery;$('exploreType').onchange=updateQuery;$('exploreRetry').onclick=load;window.addEventListener('pageshow',e=>{if(e.persisted)load()});load();
})();
