'use strict';
(()=>{
 const el=(t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;return n},$=id=>document.getElementById(id),status=$('researchStatus'),list=$('researchList'),reader=$('researchReader'),more=$('researchMore');
 const id=new URLSearchParams(location.search).get('id');let next=0;
 async function get(path){const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('读取失败');return r.json()}
 function cover(p){
  const u=p?.cover?.url,version=p?.editorial_version;
  if(!Number.isSafeInteger(version)||version<1||typeof u!=='string')return null;
  const prefix='/api/experience/image/'+id+'/'+version+'/';
  if(!u.startsWith(prefix)||!/^[a-f0-9]{64}$/.test(u.slice(prefix.length)))return null;
  const img=el('img');img.alt=typeof p.cover.alt==='string'?p.cover.alt:'';img.loading='lazy';img.decoding='async';img.src=u;return img
 }
 function readingProgress(body,toc){
  const progress=$('researchProgress');if(!progress)return;progress.hidden=false;let frame=0;
  const sections=[...(toc?.querySelectorAll('a[href^="#"]')||[])].map(link=>({link,heading:document.getElementById(link.hash.slice(1))})).filter(x=>x.heading);let current=null;
  function update(){frame=0;const rect=body.getBoundingClientRect(),top=document.querySelector('.wk-research-nav')?.getBoundingClientRect().bottom||0;const length=Math.max(1,rect.height-(innerHeight-top));progress.value=Math.max(0,Math.min(100,(top-rect.top)/length*100));
   let active=sections[0];for(const s of sections){if(s.heading.getBoundingClientRect().top<=top+36)active=s;else break}
   if(active!==current){current?.link.removeAttribute('aria-current');active?.link.setAttribute('aria-current','location');current=active}
  }
  function queue(){if(!frame)frame=requestAnimationFrame(update)}
  addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue,{passive:true});
  if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(body);queue()
 }
 function feedback(p){
  const section=el('section');section.className='wk-research-feedback';section.setAttribute('aria-label','文章反馈');
  section.append(el('h2','这篇研究对你有帮助吗？'),el('p','自愿选择一项，帮助外快调整下一轮选题。不需要登录，不收集姓名、联系方式或阅读轨迹。'));
  const choices=[['useful','有用，值得参考'],['too-general','太空泛，缺少实操'],['not-for-me','不适合我的情况']];
  const result=el('p');result.setAttribute('role','status');const buttons=el('div');buttons.className='wk-feedback-options';
  const key='waikuai-feedback:'+id+':'+p.editorial_version;
  let local={};try{local=JSON.parse(sessionStorage.getItem(key)||'{}')||{}}catch{}
  let session=local.session;
  if(typeof session!=='string'||!/^[a-f0-9]{32}$/.test(session)){
   if(!globalThis.crypto?.getRandomValues)return;
   session=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  }
  function store(vote){try{sessionStorage.setItem(key,JSON.stringify({session,vote}))}catch{}}
  const done=(vote,animate=false)=>{for(const b of buttons.children){b.disabled=true;b.setAttribute('aria-pressed',String(b.dataset.vote===vote))}if(animate){const chosen=[...buttons.children].find(b=>b.dataset.vote===vote);if(chosen){chosen.classList.remove('wk-confirmed');requestAnimationFrame(()=>chosen.classList.add('wk-confirmed'))}}result.textContent='已记录本次反馈，谢谢。'};
  for(const [vote,label] of choices){
   const b=el('button',label);b.type='button';b.dataset.vote=vote;b.setAttribute('aria-pressed','false');
   b.addEventListener('click',async()=>{
    for(const btn of buttons.children)btn.disabled=true;result.textContent='正在提交…';store(null);
    try{
     const r=await fetch('/api/opportunities/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,version:p.editorial_version,session,vote}),credentials:'omit',cache:'no-store'});
     if(!r.ok)throw Error('feedback');
     const j=await r.json();if(!['recorded','already-recorded'].includes(j.state)||!choices.some(([v])=>v===j.vote))throw Error('receipt');
     store(j.vote);done(j.vote,true);
    }catch{for(const btn of buttons.children)btn.disabled=false;result.textContent='暂未提交成功，可以重试。'}
   });buttons.append(b);
  }
  section.append(buttons,result);reader.append(section);if(choices.some(([v])=>v===local.vote))done(local.vote);
 }
 const search=$('researchSearch'),clear=$('researchClear'),controls=$('researchControls'),seen=new Set();
 let loading=false,loadFailed=false,query='',request=0,timer;
 const validID=v=>typeof v==='string'&&/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(v);
 function filter(){
  clear.hidden=!search.value;
  if(loading){status.textContent='正在读取研究…';return}
  if(loadFailed){status.textContent='研究目录读取失败，已加载内容仍可阅读。请重试。';return}
  status.textContent=seen.size?(query?'找到 '+seen.size+' 篇匹配研究':'已加载 '+seen.size+' 篇公开研究')+(next===null?'':' · 可继续加载'):(query?'暂无匹配文章':'暂无已审核发布的原创研究。');
 }
 function reset(){
  clearTimeout(timer);request++;query=search.value.trim().slice(0,100);next=0;loading=false;loadFailed=false;seen.clear();list.replaceChildren();more.hidden=true;status.textContent='正在搜索全部公开研究…';
  const u=new URL(location.href);if(query)u.searchParams.set('q',query);else u.searchParams.delete('q');try{history.replaceState(null,'',u)}catch{}
  timer=setTimeout(load,250);
 }
 search.addEventListener('input',reset);
 clear.addEventListener('click',()=>{search.value='';reset();search.focus()});
 async function load(){
  if(loading||next===null)return;
  const seq=++request;loading=true;loadFailed=false;more.disabled=true;more.hidden=false;more.textContent='加载中…';list.setAttribute('aria-busy','true');filter();
  try{
   const r=await get('/api/opportunities?'+new URLSearchParams({offset:String(next),q:query}));
   if(seq!==request)return;
   if(!Array.isArray(r.items)||!(r.next_offset===null||(Number.isSafeInteger(r.next_offset)&&r.next_offset>next)))throw Error('目录响应异常');
   const fragment=document.createDocumentFragment();
   for(const p of r.items){
    if(!validID(p?.id)||seen.has(p.id)||typeof p.title!=='string'||!p.title.trim())continue;
    const a=el('a');a.href='/research?id='+encodeURIComponent(p.id);a.className='wk-research-card';

    const tile=window.WaikuaiExperience?.editorialCover?.(p);if(tile)a.append(tile);
    a.append(el('small','外快原创研究'),el('h2',p.title),el('p',typeof p.summary==='string'?p.summary:''));
    const tags=Array.isArray(p.tags)?p.tags.filter(t=>typeof t==='string'&&t.trim()).slice(0,3):[];if(tags.length){const group=el('div');group.className='wk-research-tags';for(const t of tags)group.append(el('span',t));a.append(group)}
    const read=el('span','阅读研究');read.className='wk-research-read';const arrow=el('span','↗');arrow.setAttribute('aria-hidden','true');read.append(arrow);a.append(read);fragment.append(a);seen.add(p.id);
   }
   list.append(fragment);next=r.next_offset;
  }catch{if(seq===request)loadFailed=true}
  finally{if(seq!==request)return;loading=false;more.disabled=false;more.hidden=next===null;more.textContent=loadFailed?'重试加载':'加载更多';list.removeAttribute('aria-busy');filter()}
 }
 more.addEventListener('click',load);
 if(id){$('researchIntro').hidden=true;$('researchBack').hidden=false;reader.hidden=false;
 if(!/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(id)){status.textContent='文章不存在。';return}
 const retry=$('researchRetry');
 async function read(){
  retry.hidden=true;retry.disabled=true;reader.hidden=true;status.textContent='正在读取文章…';
  try{
   const r=await get('/api/experience/public?id='+encodeURIComponent(id)),p=r.experience;
   if(!p){status.textContent='文章尚未公开或已撤回。';return}
   if(typeof p.title!=='string'||!p.title.trim()||typeof p.markdown!=='string'||(p.id!=null&&p.id!==id))throw Error('正文格式异常');
   const body=window.WaikuaiExperience.markdown(p.markdown,{images:p.images||[]});
   const meta=el('div');meta.className='wk-reading-meta';meta.append(el('span','外快原创研究'));
   if(Number.isSafeInteger(p.editorial_version)&&p.editorial_version>0)meta.append(el('span','内容版本 v'+p.editorial_version));
   const toc=body.querySelector('.handbook-toc'),layout=el('div');layout.className='wk-reader-layout';
   // Avoid a duplicated article title only when the first Markdown heading exactly matches the published title.
   const first=[...body.children].find(n=>n!==toc);
   if(first?.matches('h2')&&first.textContent.trim()===p.title.trim()){
    const link=[...(toc?.querySelectorAll('a')||[])].find(a=>a.hash==='#'+first.id);link?.closest('li')?.remove();first.remove()
   }
   if(toc?.querySelector('a')){
    const details=el('details');details.className='wk-reader-toc';const desktop=matchMedia('(min-width:980px)');details.open=desktop.matches;
    desktop.addEventListener?.('change',e=>{details.open=e.matches});details.append(el('summary','文章目录'),toc);layout.append(details)
   }else toc?.remove();
   const header=el('header');header.className='wk-article-header';const heading=el('h1',p.title);heading.tabIndex=-1;header.append(meta,heading);
   if(typeof p.summary==='string'&&p.summary.trim())header.append(el('p',p.summary));
   const img=cover(p);if(img&&!p.markdown.includes('asset:'+p.cover.asset_sha)){img.addEventListener('error',()=>img.remove(),{once:true});header.append(img)}
   const practice=el('section');practice.className='wk-practice-cta';practice.append(el('h2','把方法变成自己的第一份样品'),el('p','不需要注册，先选择一个基础练习。练习内容为独立合成示例，并非本篇文章的附件。'));const practiceLink=el('a','开始免费首单练习 →');practiceLink.href='/practice';practice.append(practiceLink);layout.append(body);reader.replaceChildren(header,layout,practice);feedback(p);reader.hidden=false;document.title=p.title+' · 外快';status.textContent='';readingProgress(body,toc);
  }catch{reader.replaceChildren();reader.hidden=true;status.textContent='文章暂不可用，可以重新读取。';retry.hidden=false}
  finally{retry.disabled=false}
 }
 retry.addEventListener('click',read);void read();
 }else{controls.hidden=false;search.value=(new URLSearchParams(location.search).get('q')||'').slice(0,100);query=search.value.trim();load()}
})();
