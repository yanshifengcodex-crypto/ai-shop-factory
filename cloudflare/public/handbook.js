'use strict';
const $=id=>document.getElementById(id),labels={tech:'技术开发',content:'内容创作',commerce:'电商出海',service:'服务接单',other:'其他'},KEY='sf-handbook-saved-v1';
const valid=id=>/^ch[0-9]{4,6}\.md$/.test(id||'');
let epoch=0,next=null,searchTimer,category='',savedOnly=false,sort='latest',saved=[],memoryScroll=0,feedSnapshot=null;
try{const data=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(data))saved=[...new Set(data.filter(valid))].slice(0,200)}catch{}
function el(tag,text,cls){const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x}
function href(id){return '/source-links?article='+encodeURIComponent(id)}
function announce(msg){$('handbookMatches').textContent=msg}
function setSaved(id){const isSaved=saved.includes(id);if(!isSaved&&saved.length>=200){alert('本机最多收藏200篇，请先取消部分收藏。');return}saved=isSaved?saved.filter(x=>x!==id):[id,...saved];try{localStorage.setItem(KEY,JSON.stringify(saved))}catch{alert('当前浏览器不能持久保存收藏，本次会话内仍可使用。')}updateSaves();if(savedOnly&&!$('handbookFeed').hidden)load();else if(savedOnly)feedSnapshot=null}
function updateSaves(){$('handbookSavedCount').textContent=saved.length;document.querySelectorAll('[data-save-article]').forEach(b=>{const on=saved.includes(b.dataset.saveArticle);b.setAttribute('aria-pressed',String(on));b.textContent=on?'已收藏':'收藏'})}
function saveButton(id){const b=el('button',saved.includes(id)?'已收藏':'收藏','handbook-save');b.type='button';b.dataset.saveArticle=id;b.setAttribute('aria-pressed',String(saved.includes(id)));b.onclick=()=>setSaved(id);return b}
function sourceLink(x){const a=el('a','原始来源 ↗','handbook-link');try{const u=new URL(x.url);if(u.protocol==='https:'&&u.hostname==='github.com'&&u.pathname.startsWith('/XiaomingX/ai-money-maker-handbook/blob/main/')){a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}}catch{}return null}
// Render untrusted Markdown as DOM text. Never use innerHTML or execute raw HTML.
function inline(parent,s){
 const pattern=/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
 let cursor=0;for(const match of s.matchAll(pattern)){parent.append(document.createTextNode(s.slice(cursor,match.index)));const v=match[0];if(v.startsWith('`'))parent.append(el('code',v.slice(1,-1)));else if(v.startsWith('**'))parent.append(el('strong',v.slice(2,-2)));else parent.append(document.createTextNode(v));cursor=match.index+v.length}parent.append(document.createTextNode(s.slice(cursor)));
}
function markdownBody(md){
 const root=el('div','','handbook-markdown');let fence=false,code=[],stack=[],para=null,headingCount=0,first=true;
 const toc=el('nav','','handbook-toc');toc.setAttribute('aria-label','文章目录');const tocList=el('ol');toc.append(el('strong','文章目录'),tocList);
 const lines=md.replace(/\r\n/g,'\n').split('\n');
 function flushCode(){const pre=el('pre');pre.append(el('code',code.join('\n')));root.append(pre);code=[]}
 function clear(){stack=[];para=null}
 function cells(line){return line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(x=>x.trim())}
 function row(table,line,head){const tr=el('tr');for(const s of cells(line)){const cell=el(head?'th':'td');if(head)cell.scope='col';inline(cell,s);tr.append(cell)}table.append(tr)}
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(/^\s*```/.test(line)){if(fence)flushCode();fence=!fence;clear();continue}
  if(fence){code.push(line);continue}
  if(!line.trim()){clear();continue}
  const heading=/^(#{1,6})\s+(.+)$/.exec(line);
  if(heading){if(first&&heading[1]==='#'){first=false;clear();continue}first=false;const h=el('h'+Math.min(6,Math.max(2,heading[1].length)));h.id='handbook-section-'+(++headingCount);inline(h,heading[2]);root.append(h);if(heading[1].length<=3){const li=el('li'),link=el('a',h.textContent);link.href='#'+h.id;link.onclick=e=>{e.preventDefault();h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'start'})};li.append(link);tocList.append(li)}clear();continue}
  first=false;
  if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){root.append(el('hr'));clear();continue}
  if(line.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1])){
   const wrap=el('div','','handbook-table-wrap'),table=el('table'),head=el('thead'),body=el('tbody');row(head,line,true);table.append(head,body);i++;while(i+1<lines.length&&lines[i+1].trim()&&lines[i+1].includes('|'))row(body,lines[++i],false);wrap.append(table);wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','文章表格，可横向滚动');root.append(wrap);clear();continue
  }
  const item=/^(\s*)([-*+]\s+|\d+\.\s+)(.*)$/.exec(line);
  if(item){const indent=item[1].replace(/\t/g,'    ').length,type=/^\d/.test(item[2])?'ol':'ul';while(stack.length&&stack.at(-1).indent>indent)stack.pop();let top=stack.at(-1);if(!top||top.indent<indent||top.type!==type){if(top&&top.indent===indent){stack.pop();top=stack.at(-1)}const list=el(type);(top?.last||root).append(list);top={indent,type,list,last:null};stack.push(top)}const li=el('li');inline(li,item[3]);top.list.append(li);top.last=li;para=null;continue}
  stack=[];const quote=/^>\s?(.*)$/.exec(line);
  if(quote){const q=el('blockquote');inline(q,quote[1]);root.append(q);para=null;continue}
  if(!para){para=el('p');root.append(para)}else para.append(el('br'));inline(para,line);
 }
 if(fence&&code.length)flushCode();if(tocList.children.length>1)root.prepend(toc);return root
}
function listUrl(){const p=new URLSearchParams();if(category)p.set('category',category);if($('handbookSearch').value.trim())p.set('q',$('handbookSearch').value.trim());if(savedOnly)p.set('view','saved');if(sort!=='latest')p.set('sort',sort);return '/source-links'+(p.size?'?'+p:'')}
function setListState(){const p=new URLSearchParams(location.search);category=Object.hasOwn(labels,p.get('category'))?p.get('category'):'';savedOnly=p.get('view')==='saved';sort=p.get('sort')==='chapter'?'chapter':'latest';$('handbookSearch').value=(p.get('q')||'').slice(0,100);$('handbookSort').value=sort;document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===category)));$('handbookSaved').setAttribute('aria-pressed',String(savedOnly))}
function saveState(){history.replaceState(null,'',listUrl())}
function card(x){const a=el('article','','handbook-card');a.dataset.article=x.name;const meta=el('div','','handbook-meta');meta.append(el('span',labels[x.category]||'其他'),el('span','原文 · 收益未验证'));const h=el('h3'),link=el('a',x.title);link.href=href(x.name);link.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();openArticle(x.name)};h.append(link);a.append(meta,h);if(x.summary)a.append(el('p',x.summary,'handbook-summary'));const actions=el('div','','handbook-card-actions'),read=el('a','阅读原文','handbook-detail-button');read.href=link.href;read.onclick=link.onclick;actions.append(read,saveButton(x.name));a.append(actions);return a}
async function getData(params){const r=await fetch('/api/handbook?'+params,{cache:'no-store'});if(!r.ok)throw Error('read');return r.json()}
function showFeed(){const idx=$('sdHandbookIndex');if(idx)idx.hidden=true;clearTimeout(searchTimer);++epoch;document.body.classList.remove('handbook-reading');$('handbookReader').hidden=true;$('handbookFeed').hidden=false;document.querySelectorAll('#project-cases,#project-ideas').forEach(e=>e.hidden=false);document.title='副业库 · SideDo';setListState();if(feedSnapshot&&feedSnapshot.url===listUrl()){feedSnapshot=null;updateSaves();requestAnimationFrame(()=>scrollTo(0,memoryScroll));return}feedSnapshot=null;load()}
async function load(more=false){clearTimeout(searchTimer);const seq=++epoch,results=$('handbookResults'),status=$('handbookStatus');$('handbookMore').disabled=true;$('handbookRetry').hidden=true;if(!more){results.replaceChildren();next=null;$('handbookMore').hidden=true;}status.textContent='正在读取来源目录…';try{const p=new URLSearchParams({q:$('handbookSearch').value.trim(),category,sort,offset:String(more?next:0)});if(savedOnly)p.set('ids',saved.join(','));const d=await getData(p);if(seq!==epoch)return;for(const x of d.items)results.append(card(x));next=d.next_offset;$('handbookMore').hidden=next===null;const s=d.status;status.textContent=(s.full_articles??s.available)+' 篇原文'+(s.synced?' · 更新于 '+new Date(s.synced*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):' · 首次同步待完成')+(s.error?' · 最近同步未完成':'');announce((savedOnly?'本机收藏 · ':'')+'共 '+d.total+' 篇');if(!d.items.length&&!more)results.append(el('p',savedOnly?'没有匹配的已收藏文章。':s.synced?'未找到匹配文章，试试其他关键词。':'首次同步待完成。','handbook-empty'));updateSaves()}catch(e){if(seq!==epoch)return;status.textContent='来源目录暂不可用';$('handbookRetry').hidden=false;announce('读取失败，请重试')}finally{if(seq===epoch)$('handbookMore').disabled=false}}
async function copyArticle(id,button){const url=new URL(href(id),location.origin).href;try{await navigator.clipboard.writeText(url);button.textContent='已复制链接';setTimeout(()=>{button.textContent='分享链接'},1500)}catch{const field=el('input');field.value=url;field.readOnly=true;field.setAttribute('aria-label','文章分享链接');button.after(field);field.select();button.textContent='请复制链接'}}
async function readerIndex(x,seq){
 let box=$('sdHandbookIndex');if(!box){box=el('aside','','sd-reader-index');box.id='sdHandbookIndex';box.setAttribute('aria-label','同类副业原文');$('handbookReader').before(box)}
 box.hidden=false;box.replaceChildren(el('h2','同类副业原文'),el('p','正在读取目录…'));
 try{const d=await getData(new URLSearchParams({category:x.category||'',offset:'0',sort:'latest'}));if(seq!==epoch)return;box.replaceChildren(el('h2','同类副业原文'));for(const row of [x,...(d.items||[]).filter(v=>v.name!==x.name)].slice(0,20)){const a=el('a',row.title);a.href=href(row.name);if(row.name===x.name)a.setAttribute('aria-current','page');box.append(a)}const all=el('a','查看完整目录 →');all.href='/source-links';box.append(all)}catch{if(seq===epoch){box.replaceChildren(el('h2','同类副业原文'),el('p','目录暂不可用。'));const a=el('a','返回完整目录');a.href='/source-links';box.append(a)}}
}
async function openArticle(id,push=true){if(!valid(id))return;clearTimeout(searchTimer);document.body.classList.add('handbook-reading');if(push){memoryScroll=scrollY;feedSnapshot={url:listUrl()};history.pushState({fromFeed:true},'',href(id))}const seq=++epoch;$('handbookFeed').hidden=true;$('handbookReader').hidden=false;const idx=$('sdHandbookIndex');if(idx)idx.hidden=true;document.querySelectorAll('#project-cases,#project-ideas').forEach(e=>e.hidden=true);const panel=$('handbookArticle');panel.replaceChildren(el('p','正在读取原文…'));window.scrollTo(0,0);try{const d=await getData(new URLSearchParams({id}));if(seq!==epoch)return;const x=d.items?.[0];if(!x){panel.replaceChildren(el('p','该文章已下架或不存在。'));return}document.title=x.title+' · SideDo';if(matchMedia('(min-width:1100px)').matches)void readerIndex(x,seq);const meta=el('div','','handbook-meta');meta.append(el('span',labels[x.category]||'其他'),el('span','来源原文'));const h=el('h1',x.title);h.tabIndex=-1;const actions=el('div','','handbook-reader-actions'),share=el('button','分享链接','handbook-save');share.type='button';share.onclick=()=>copyArticle(id,share);actions.append(saveButton(id),share);const src=sourceLink(x);if(src)actions.append(src);panel.replaceChildren(meta,h,actions,el('p','原作者：XiaomingX · AI Money Maker Handbook。预估收入、成本与模拟案例未经多鱼验证。','handbook-disclaimer'));if(typeof x.markdown==='string'&&x.markdown){panel.append(markdownBody(x.markdown));const raw=el('details','','handbook-raw');raw.append(el('summary','查看原始 Markdown'),el('pre',x.markdown));panel.append(raw)}else panel.append(el('p','完整正文暂不可用，请查看原始来源。'));h.focus({preventScroll:true});updateSaves()}catch{if(seq!==epoch)return;const retry=el('button','重新读取','handbook-save');retry.onclick=()=>openArticle(id,false);panel.replaceChildren(el('p','原文读取失败，请重试。'),retry)}}
$('handbookSearch').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{saveState();load()},250)};
$('handbookCategories').onclick=e=>{const b=e.target.closest('[data-category]');if(!b)return;category=b.dataset.category;document.querySelectorAll('[data-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));saveState();load()};
$('handbookSaved').onclick=()=>{savedOnly=!savedOnly;$('handbookSaved').setAttribute('aria-pressed',String(savedOnly));saveState();load()};
$('handbookSort').onchange=()=>{sort=$('handbookSort').value;saveState();load()};
$('handbookMore').onclick=()=>{if(next!==null)load(true)};$('handbookRetry').onclick=()=>load();
$('handbookBack').onclick=e=>{if(history.state?.fromFeed){e.preventDefault();history.back()}};
window.addEventListener('storage',e=>{if(e.key!==KEY)return;try{const d=JSON.parse(e.newValue||'[]');saved=Array.isArray(d)?[...new Set(d.filter(valid))].slice(0,200):[];updateSaves();if(savedOnly&&!$('handbookFeed').hidden)load()}catch{}});
window.addEventListener('popstate',()=>{const id=new URLSearchParams(location.search).get('article');if(valid(id))openArticle(id,false);else{showFeed();requestAnimationFrame(()=>scrollTo(0,memoryScroll))}});
$('handbookLicenseButton').onclick=async()=>{const p=$('handbookLicenseText');if(!p.hidden){p.hidden=true;return}p.hidden=false;p.textContent='读取许可证…';try{const d=await getData(new URLSearchParams({license:'1'}));p.textContent=d.license?(d.license+(d.notice?'\n\n'+d.notice:'')):'暂未同步许可证，请使用上方原始链接。'}catch{p.textContent='请使用上方原始许可证链接。'}};
updateSaves();document.body.dataset.handbookUiRevision='7';const initial=new URLSearchParams(location.search).get('article');if(valid(initial))openArticle(initial,false);else showFeed();
