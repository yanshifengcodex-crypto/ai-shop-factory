/* Shared, CSP-safe typed content renderer. No innerHTML or arbitrary remote image requests. */
'use strict';
window.WaikuaiExperience=(()=>{
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const roles={official:'官方入口',tool:'工具',reference:'参考资料',evidence:'事实依据'};
 function link(v){const a=el('a',v.label);try{const u=new URL(v.url);if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error();a.href=u.href;a.target='_blank';a.rel='noopener noreferrer nofollow'}catch{return el('span',v.label+'（链接不可用）')}const d=el('div',null,'wk-rich-link');d.append(el('small',roles[v.role]||'参考'),a,el('p',v.description));return d}
 function image(v,cover=false){if(!v||!/^\/api\/experience\/image\/(?:ch[0-9]{4,6}\.md|(?:material-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|learn-[a-z0-9][a-z0-9-]{1,79}|opp-[a-z0-9][a-z0-9-]{2,79})\/[1-9][0-9]{0,3}\/[a-f0-9]{64}$/.test(v.url))return null;const f=el('figure',null,cover?'wk-rich-cover':'wk-rich-image'),img=el('img');img.alt=v.alt;img.loading='lazy';img.decoding='async';img.src=v.url;img.addEventListener('error',()=>{img.remove();f.classList.add('wk-image-unavailable');f.prepend(el('p','图片暂不可用：'+v.alt))},{once:true});f.append(img);if(!cover)f.append(el('figcaption',v.caption+' · '+v.credit));return f}
 function summary(p){const root=el('div',null,'wk-rich-summary');const c=image(p.cover,true);if(c)root.append(c);root.append(el('p',p.summary));const tags=el('div',null,'wk-rich-tags');for(const t of p.tags||[])tags.append(el('span',t));root.append(tags);return root}
 function render(p){const root=el('section',null,'wk-rich-document');root.append(summary(p));for(const b of p.blocks||[]){let n=null;if(b.type==='heading')n=el('h3',b.text);else if(b.type==='paragraph')n=el('p',b.text);else if(b.type==='list'||b.type==='steps'){n=el(b.type==='steps'?'ol':'ul');for(const item of b.items)n.append(el('li',item))}else if(b.type==='table'){n=el('div',null,'wk-rich-table');n.tabIndex=0;n.setAttribute('role','region');n.setAttribute('aria-label','分析表格，可横向滚动');const table=el('table'),head=el('thead'),tr=el('tr');for(const h of b.headers){const th=el('th',h);th.scope='col';tr.append(th)}head.append(tr);const body=el('tbody');for(const row of b.rows){const tr=el('tr');for(const cell of row)tr.append(el('td',cell));body.append(tr)}table.append(head,body);n.append(table)}else if(b.type==='code'){n=el('div',null,'wk-rich-code');n.append(el('small',b.language),el('pre',b.text))}else if(b.type==='callout')n=el('aside',b.text,'wk-rich-callout wk-tone-'+b.tone);else if(b.type==='image')n=image(b.image);else if(b.type==='link')n=link(b.link);if(n)root.append(n)}if(p.links?.length){root.append(el('h3','工具与参考链接'));for(const l of p.links)root.append(link(l))}return root}
function inline(parent,s,rich=null){
 const pattern=rich?/(!\[[^\]\n]*\]\(asset:[a-f0-9]{64}\)|\[[^\]\n]+\]\(https:\/\/[^\s)]+\)|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g:/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
 let cursor=0;for(const match of s.matchAll(pattern)){parent.append(document.createTextNode(s.slice(cursor,match.index)));const v=match[0];
 if(v.startsWith('`'))parent.append(el('code',v.slice(1,-1)));else if(v.startsWith('**'))parent.append(el('strong',v.slice(2,-2)));else if(rich&&v.startsWith('*'))parent.append(el('em',v.slice(1,-1)));else if(rich&&v.startsWith('![')){const m=/^!\[([^\]]*)\]\(asset:([a-f0-9]{64})\)$/.exec(v),asset=rich.images.find(i=>i.asset_sha===m?.[2]);if(asset&&(rich.privatePreview===true&&/^\/api\/admin\/experience\/image\/[a-f0-9]{64}$/.test(asset.url)||/^\/api\/experience\/image\/(?:ch[0-9]{4,6}\.md|(?:material-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|learn-[a-z0-9][a-z0-9-]{1,79}|opp-[a-z0-9][a-z0-9-]{2,79})\/[1-9][0-9]{0,3}\/[a-f0-9]{64}$/.test(asset.url))){const wrap=el('span','','wk-md-image'),img=el('img');img.alt=m[1]||asset.alt;img.loading='lazy';img.decoding='async';img.src=asset.url;img.addEventListener('error',()=>{img.remove();wrap.prepend(el('span','图片暂不可用：'+img.alt))},{once:true});wrap.append(img,el('small',asset.caption+' · '+asset.credit));parent.append(wrap)}else parent.append(document.createTextNode(v))}
 else if(rich&&v.startsWith('[')){const m=/^\[([^\]]+)\]\(([^)]+)\)$/.exec(v);try{const u=new URL(m[2]);if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error();const a=el('a',m[1]);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer nofollow';parent.append(a)}catch{parent.append(document.createTextNode(v))}}
 else parent.append(document.createTextNode(v));cursor=match.index+v.length}parent.append(document.createTextNode(s.slice(cursor)));
}
function markdownBody(md,rich=null){
 const root=el('div','','handbook-markdown');let fence=false,code=[],stack=[],para=null,headingCount=0,first=true;
 const toc=el('nav','','handbook-toc');toc.setAttribute('aria-label','文章目录');const tocList=el('ol');toc.append(el('strong','文章目录'),tocList);
 const lines=md.replace(/\r\n/g,'\n').split('\n');
 function flushCode(){const pre=el('pre');pre.append(el('code',code.join('\n')));root.append(pre);code=[]}
 function clear(){stack=[];para=null}
 function cells(line){return line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(x=>x.trim())}
 function row(table,line,head){const tr=el('tr');for(const s of cells(line)){const cell=el(head?'th':'td');if(head)cell.scope='col';inline(cell,s,rich);tr.append(cell)}table.append(tr)}
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(/^\s*```/.test(line)){if(fence)flushCode();fence=!fence;clear();continue}
  if(fence){code.push(line);continue}
  if(!line.trim()){clear();continue}
  const heading=/^(#{1,6})\s+(.+)$/.exec(line);
  if(heading){if(!rich&&first&&heading[1]==='#'){first=false;clear();continue}first=false;const h=el('h'+Math.min(6,Math.max(2,heading[1].length)));h.id=(rich?'wk-analysis-section-':'handbook-section-')+(++headingCount);inline(h,heading[2],rich);root.append(h);if(heading[1].length<=3){const li=el('li'),link=el('a',h.textContent);link.href='#'+h.id;link.onclick=e=>{e.preventDefault();h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'start'})};li.append(link);tocList.append(li)}clear();continue}
  first=false;
  if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){root.append(el('hr'));clear();continue}
  if(line.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1])){
   const wrap=el('div','','handbook-table-wrap'),table=el('table'),head=el('thead'),body=el('tbody');row(head,line,true);table.append(head,body);i++;while(i+1<lines.length&&lines[i+1].trim()&&lines[i+1].includes('|'))row(body,lines[++i],false);wrap.append(table);wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','文章表格，可横向滚动');root.append(wrap);clear();continue
  }
  const item=/^(\s*)([-*+]\s+|\d+\.\s+)(.*)$/.exec(line);
  if(item){const indent=item[1].replace(/\t/g,'    ').length,type=/^\d/.test(item[2])?'ol':'ul';while(stack.length&&stack.at(-1).indent>indent)stack.pop();let top=stack.at(-1);if(!top||top.indent<indent||top.type!==type){if(top&&top.indent===indent){stack.pop();top=stack.at(-1)}const list=el(type);(top?.last||root).append(list);top={indent,type,list,last:null};stack.push(top)}const li=el('li');inline(li,item[3],rich);top.list.append(li);top.last=li;para=null;continue}
  stack=[];const quote=/^>\s?(.*)$/.exec(line);
  if(quote){const q=el('blockquote');inline(q,quote[1],rich);root.append(q);para=null;continue}
  if(!para){para=el('p');root.append(para)}else para.append(el('br'));inline(para,line,rich);
 }
 if(fence&&code.length)flushCode();if(tocList.children.length>1)root.prepend(toc);return root
}

 async function appendAnalysis(target,id,preview){
 if(!preview)return;
 const section=el('section',null,'wk-curated-detail');section.append(el('small','外快原创分析 · 已审核'),el('h2',preview.title));if(preview.cover)section.append(summary(preview));target.append(section);
 try{const r=await fetch('/api/experience/public?id='+encodeURIComponent(id),{cache:'no-store'});if(!r.ok)throw Error('read');const d=(await r.json()).experience;if(!section.isConnected)return;if(!d){section.remove();return}if(d.editorial_version!==preview.editorial_version){section.replaceChildren(el('small','外快原创分析 · 已审核'),el('h2',d.title));if(d.cover)section.append(summary(d))}section.append(markdownBody(d.markdown,{images:d.images||[]}))}catch{if(section.isConnected)section.append(el('p','分析暂未读取，请刷新重试。'))}
 }
 // Editorial cover, not evidence: only load the published image belonging to this item.
 function editorialCover(p){
  const tile=el('div',null,'wk-editorial-cover'),fallback=el('div',null,'wk-editorial-type');
  fallback.setAttribute('aria-hidden','true');
  fallback.append(el('span','WAIKUAI / JOURNAL','wk-cover-brand'),el('span','研究手记','wk-cover-heading'),el('span','独立研究 · 真实证据','wk-cover-note'));
  tile.append(fallback);
  const u=p?.cover?.url,id=p?.id,version=p?.editorial_version;
  if(typeof id!=='string'||!/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(id)||!Number.isSafeInteger(version)||version<1||typeof u!=='string')return tile;
  const prefix='/api/experience/image/'+id+'/'+version+'/';
  if(!u.startsWith(prefix)||!/^[a-f0-9]{64}$/.test(u.slice(prefix.length)))return tile;
  const img=el('img');img.alt=typeof p.cover.alt==='string'?p.cover.alt:'';img.loading='lazy';img.decoding='async';img.width=640;img.height=360;
  img.dataset.pending='true';img.setAttribute('aria-hidden','true');img.addEventListener('load',()=>{fallback.hidden=true;delete img.dataset.pending;img.removeAttribute('aria-hidden')},{once:true});img.addEventListener('error',()=>{img.remove();fallback.hidden=false},{once:true});tile.append(img);img.src=u;return tile
 }
 return {summary,render,markdown:markdownBody,appendAnalysis,editorialCover};
})();
