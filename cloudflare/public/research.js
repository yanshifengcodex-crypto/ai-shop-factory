'use strict';
(()=>{
 const el=(t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;return n},$=id=>document.getElementById(id),status=$('researchStatus'),list=$('researchList'),reader=$('researchReader'),more=$('researchMore');
 const id=new URLSearchParams(location.search).get('id');let next=0;
 async function get(path){const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('读取失败');return r.json()}
 function cover(p){const u=p?.cover?.url;if(typeof u!=='string'||!/^\/api\/experience\/image\/opp-[a-z0-9][a-z0-9-]{2,79}\/[1-9][0-9]{0,3}\/[a-f0-9]{64}$/.test(u))return null;const img=el('img');img.src=u;img.alt=p.cover.alt||'';img.loading='lazy';return img}
 function readingProgress(body){
  const progress=$('researchProgress');if(!progress)return;progress.hidden=false;let frame=0;
  function update(){frame=0;const rect=body.getBoundingClientRect(),top=document.querySelector('.wk-research-nav')?.getBoundingClientRect().bottom||0;const length=Math.max(1,rect.height-(innerHeight-top));progress.value=Math.max(0,Math.min(100,(top-rect.top)/length*100))}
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
 async function load(){more.disabled=true;try{const r=await get('/api/opportunities?offset='+next);for(const p of r.items){const a=el('a');a.href='/research?id='+encodeURIComponent(p.id);a.className='wk-research-card';const tile=window.WaikuaiExperience?.editorialCover?.(p);if(tile)a.append(tile);a.append(el('small','外快原创研究'),el('h2',p.title),el('p',p.summary||''));const read=el('span','阅读研究');read.className='wk-research-read';const arrow=el('span','↗');arrow.setAttribute('aria-hidden','true');read.append(arrow);a.append(read);list.append(a)}next=r.next_offset;more.hidden=next===null;status.textContent=list.children.length?'已公开的研究文章':'暂无已审核发布的原创研究。'}catch{status.textContent='研究目录暂不可用，请稍后刷新。'}finally{more.disabled=false}}
 more.addEventListener('click',load);
 if(id){$('researchIntro').hidden=true;$('researchBack').hidden=false;reader.hidden=false;
 if(!/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(id)){status.textContent='文章不存在。';return}
 get('/api/experience/public?id='+encodeURIComponent(id)).then(r=>{const p=r.experience;if(!p){status.textContent='文章尚未公开或已撤回。';return}document.title=p.title+' · 外快';status.textContent='';const meta=el('div');meta.className='wk-reading-meta';meta.append(el('span','外快原创研究'));if(Number.isSafeInteger(p.editorial_version)&&p.editorial_version>0)meta.append(el('span','内容版本 v'+p.editorial_version));reader.append(meta,el('h1',p.title),el('p',p.summary||''));const img=cover(p);if(img&&!p.markdown.includes('asset:'+p.cover.asset_sha))reader.append(img);const body=window.WaikuaiExperience.markdown(p.markdown,{images:p.images||[]});const toc=body.querySelector('.handbook-toc');if(toc){const details=el('details');details.className='wk-reader-toc';details.open=matchMedia('(min-width:900px)').matches;details.append(el('summary','文章目录'));toc.before(details);details.append(toc)}reader.append(body);feedback(p);readingProgress(body)}).catch(()=>status.textContent='文章暂不可用，请稍后刷新。');
 }else load();
})();
