'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('goodsMsg').textContent=s;
const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
let busy=false,epoch=0,snapshot=null,filter='all';
const query=new URLSearchParams(location.search);if(query.get('view')==='claimed')filter='claimed';let focus=query.get('kit')||'';if(!/^[a-f0-9-]{36}$/.test(focus))focus='';
const search=$('goodsSearch'),filters=[...document.querySelectorAll('[data-goods-filter]')];
function clearFocus(){focus='';$('goodsClearFocus').hidden=true;try{const target=new URL(location.href);if(target.searchParams.has('kit')){target.searchParams.delete('kit');history.replaceState(null,'',target)}}catch{}}
function selectKit(id){focus=id;try{const target=new URL(location.href);target.searchParams.set('kit',id);history.replaceState(null,'',target)}catch{}render(snapshot);const heading=$('goodsCards').querySelector('h3');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}}
function setLibraryFilter(next){filter=next;clearFocus();render(snapshot)}
for(const b of filters)b.onclick=()=>setLibraryFilter(b.dataset.goodsFilter);
search.oninput=()=>{clearFocus();render(snapshot)};$('goodsClearFocus').onclick=()=>{clearFocus();filter='all';search.value='';render(snapshot)};
async function api(path,d){const r=await fetch('/api/customer/'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(r.status===401?'请先注册或登录个人空间':j.error||'操作失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
function btn(t,fn,cls='secondary'){const b=node('button',t,cls);b.type='button';b.onclick=()=>run(fn);return b}
function download(name,blob){
 const a=document.createElement('a'),url=URL.createObjectURL(blob);
 a.href=url;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function file(id,format,version){
 const n=epoch;
 if(format==='read'){
  const d=await api('goods-download',{id,version});
  if(n!==epoch)return;
  await refresh();
  if(n!==epoch||document.body.dataset.storeView!=='goods')return;
  window.SFKitReader.open(d.kit,'toolkit-'+id.slice(0,8)+'-v'+d.version,'原创资料 · 版本 v'+d.version);
  return;
 }
 const response=await fetch('/api/customer/goods-download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,version,format})});
 if(n!==epoch)return;
 if(!response.ok){
  const detail=await response.json();
  throw Error(response.status===401?'请先注册或登录个人空间':detail.error||'下载失败');
 }
 const attachment=await response.blob();
 if(n!==epoch)return;
 download('toolkit-'+id.slice(0,8)+'-v'+version+'.'+format,attachment);
 await refresh();msg('已请求下载 '+(format==='pdf'?'已审 PDF 原件':format==='zip'?'完整资料包':format==='csv'?'行动表格':'使用指南'));
}
async function refresh(){const n=epoch,d=await api('catalog');if(n!==epoch)return;render(d);document.dispatchEvent(new CustomEvent('sf-catalog-counts',{detail:d}))}
function render(d){if(!d)return;snapshot=d;const list=$('goodsCards'),items=d.goods||[],q=search.value.trim().toLowerCase();list.replaceChildren();const candidates=items.filter(g=>(filter==='all'||filter==='claimed'&&g.claimed||filter==='new'&&!g.claimed)&&[g.title,g.summary].join(' ').toLowerCase().includes(q));const shown=candidates.filter(g=>!focus||g.id===focus);let workspace=list.parentElement;if(!workspace.classList.contains('sd-material-workspace')){workspace=node('div','','sd-material-workspace');list.before(workspace);workspace.append(list)}let index=workspace.querySelector('.sd-material-index');if(!index){index=node('aside','','sd-material-index');index.setAttribute('aria-label','资料目录');workspace.prepend(index)}index.hidden=!focus||!shown.length;index.replaceChildren();if(!index.hidden){index.append(node('h3','资料目录'));for(const item of candidates){const a=node('a',item.title);a.href='/resources?kit='+encodeURIComponent(item.id);if(item.id===focus)a.setAttribute('aria-current','page');a.onclick=e=>{if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();selectKit(item.id)};index.append(a)}}$('goodsClearFocus').hidden=!focus;for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.goodsFilter===filter));$('goodsCount').textContent='显示 '+shown.length+' / '+items.length+' 条已上线资料';$('goodsEmpty').hidden=shown.length>0;$('goodsEmpty').textContent=focus?'该资料暂未开放或不在当前目录。可返回全部资料。':!items.length?'原创资料正在生产与审核中，欢迎提交你的工具需求。':filter==='claimed'&&!d.registered?'登录个人空间后可查看已领取资料。':'暂无符合条件的资料。';for(const g of shown){
 const card=node('article','','card sf-kit-card');card.dataset.kit=g.id;
 const copy=node('div','','sf-kit-copy'),controls=node('div','','sf-kit-controls');
 const top=node('div','','sf-kit-top');
 const info=node('div');info.append(node('span',g.drive_providers?.length?'站内指南 · 可选网盘附件':g.pdf?'授权资料 + 原创导读 · 免费':'原创资料 · 免费','tag'),node('h3',g.title),node('p',g.summary));top.append(info);copy.append(top);const formats=node('div','','wk-kit-formats');formats.setAttribute('aria-label','资料包含的文件类型');for(const label of ['Markdown 指南','CSV 行动表','ZIP 资料包',...(g.pdf?['PDF 原件']:[]),...(g.drive_providers?.length?['网盘附件']:[])])formats.append(node('span',label));copy.append(formats);if(g.experience&&window.WaikuaiExperience&&g.state==='published'){if(focus===g.id){const analysis=node('div','');copy.append(analysis);queueMicrotask(()=>{if(analysis.isConnected)void window.WaikuaiExperience.appendAnalysis(analysis,'material-'+g.id,g.experience)})}else copy.append(node('p','外快分析 · '+g.experience.title,'wk-curated-title'),window.WaikuaiExperience.summary(g.experience))}
 if(g.pdf){const detail=node('details','','sf-kit-versions');detail.append(node('summary','原件来源与许可'),node('p',g.pdf.title+' · '+g.pdf.pages+' 页'),node('p',g.pdf.authors+' · '+g.pdf.license),node('p',g.pdf.attribution));for(const [raw,label] of [[g.pdf.source,'原始来源'],[g.pdf.license_url,'许可条款']]){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)continue;const a=node('a',label,'muted');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';detail.append(a)}catch{}}copy.append(detail)}
 const meta=node('div','','sf-kit-meta');meta.append(node('small','版本 v'+g.version),node('span',g.claimed?'已领取':'免费阅读 · 附件可选',g.claimed?'sf-kit-state claimed':'sf-kit-state'));copy.append(meta);if(!focus){const preview=btn('查看资料详情',async()=>selectKit(g.id),'secondary sd-preview-trigger');copy.append(preview)}
 if(g.state==='withdrawn')copy.append(node('small','已停止新领取，可继续使用你已领取的资料','muted'));
 else{const link=node('a','免费阅读完整指南','muted sf-kit-preview');link.href='/p/'+encodeURIComponent(g.id);copy.append(link)}
 if(!g.claimed){controls.append(node('p',g.drive_providers?.length?'站内完整指南可直接阅读。需要保存时，可登录领取已核验网盘附件或站内资料包。':g.pdf?'包含：经审核的 PDF 原件、原创导读、CSV 行动表及原创 ZIP。登录后免费领取。':'完整指南与行动表可直接阅读；需要保存或编辑时，可登录免费领取 Markdown、CSV 或 ZIP。','sf-kit-delivery'),btn('免费领取',async()=>{if(!d.registered){focus=g.id;filter='all';search.value='';try{const target=new URL('/resources',location.origin);target.searchParams.set('kit',g.id);history.replaceState(null,'',target)}catch{}document.dispatchEvent(new CustomEvent('sf-login-required',{detail:{view:'goods',message:'登录后点击继续领取资料，即可回到这份资料。'}}));return}await api('goods-claim',{id:g.id});await refresh();document.dispatchEvent(new CustomEvent('sf-duoyu-success',{detail:{target:document.querySelector('[data-kit="'+g.id+'"]')}}));msg('领取成功')},'primary'))}
 else{
  controls.append(node('p','交付内容：使用指南（Markdown）、行动表格（CSV）与完整资料包（ZIP）','sf-kit-delivery'));if(g.delivered)controls.append(node('small','已获取过当前版本，可再次下载。','muted'));
  if(g.drive_providers?.length){
   const names={quark:'夸克网盘',baidu:'百度网盘',uc:'UC 网盘'},hosts={quark:['pan.quark.cn'],baidu:['pan.baidu.com'],uc:['drive.uc.cn','pan.uc.cn']};
   const panel=node('div','','sf-kit-versions');
   panel.append(btn('获取网盘链接',async()=>{
    const n=epoch,d=await api('goods-drive',{id:g.id,version:g.version});if(n!==epoch||!panel.isConnected)return;
    panel.replaceChildren();
    for(const x of d.items){
     const u=new URL(x.url);if(!hosts[x.provider]?.includes(u.hostname)||u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||! /^\/s\/[A-Za-z0-9_-]{4,128}$/.test(u.pathname))continue;
     const p=node('p',(names[x.provider]||'网盘')+' · 有效至 '+new Date(x.valid_until*1000).toLocaleString('zh-CN'));
     const a=node('a','打开 '+names[x.provider]);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';panel.append(p,a);
     if(x.code)panel.append(node('p','提取码：'+x.code));
    }
    msg('已获取当前有效网盘链接。实际下载请在原网盘完成。');
   },'primary'));controls.append(panel)
  }
  const downloads=node('div','','sf-kit-downloads');downloads.append(btn('在线阅读',()=>file(g.id,'read',g.version),'primary'),btn('下载使用指南 (.md)',()=>file(g.id,'md',g.version)),btn('下载行动表格 (.csv)',()=>file(g.id,'csv',g.version)),btn('下载完整资料包 (.zip)',()=>file(g.id,'zip',g.version)));if(g.pdf)downloads.append(btn('下载已审原件 (.pdf)',()=>file(g.id,'pdf',g.version)));controls.append(downloads);
  const feedback=node('div','','sf-kit-feedback');feedback.append(node('small','使用反馈','muted'));
  const yes=btn(g.helpful===1?'有帮助 ✓':'有帮助',async()=>{await api('goods-feedback',{id:g.id,version:g.version,helpful:true});await refresh()}),no=btn(g.helpful===0?'需要改进 ✓':'需要改进',async()=>{await api('goods-feedback',{id:g.id,version:g.version,helpful:false});await refresh()});
  if(!g.delivered){yes.disabled=true;no.disabled=true;feedback.append(node('small','请先获取当前版本内容，再提交反馈。','muted'))}yes.setAttribute('aria-pressed',String(g.helpful===1));no.setAttribute('aria-pressed',String(g.helpful===0));feedback.append(yes,no);controls.append(feedback);
  const versions=node('div','','sf-kit-versions');versions.id='kit-versions-'+g.id;versions.hidden=true;
  const toggle=btn('查看可下载历史版本',async()=>{if(!versions.hidden){versions.hidden=true;toggle.setAttribute('aria-expanded','false');return}const v=await api('goods-versions',{id:g.id});versions.replaceChildren();for(const item of v.versions){const row=node('div','','sf-kit-version-row');row.append(node('span','版本 '+item.version),btn('阅读 v'+item.version,()=>file(g.id,'read',item.version)),btn('指南 v'+item.version,()=>file(g.id,'md',item.version)),btn('表格 v'+item.version,()=>file(g.id,'csv',item.version)),btn('资料包 v'+item.version,()=>file(g.id,'zip',item.version)));if(item.pdf)row.append(btn('原件 v'+item.version,()=>file(g.id,'pdf',item.version)));versions.append(row)}if(!v.versions.length)versions.append(node('p','暂无可下载的历史版本。','muted'));versions.hidden=false;toggle.setAttribute('aria-expanded','true')});toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',versions.id);controls.append(toggle,versions)
 }
 card.append(copy,controls);list.append(card)
}}

$('goodsRefresh').onclick=()=>run(refresh);
document.addEventListener('sf-account-change',e=>{epoch++;render(e.detail)});
})();
