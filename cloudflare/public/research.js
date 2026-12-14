'use strict';
(()=>{
 const el=(t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;return n},$=id=>document.getElementById(id),status=$('researchStatus'),list=$('researchList'),reader=$('researchReader'),more=$('researchMore');
 const id=new URLSearchParams(location.search).get('id');let next=0;
 async function get(path){const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('读取失败');return r.json()}
 function cover(p){const u=p?.cover?.url;if(typeof u!=='string'||!/^\/api\/experience\/image\/opp-[a-z0-9][a-z0-9-]{2,79}\/[1-9][0-9]{0,3}\/[a-f0-9]{64}$/.test(u))return null;const img=el('img');img.src=u;img.alt=p.cover.alt||'';img.loading='lazy';return img}
 async function load(){more.disabled=true;try{const r=await get('/api/opportunities?offset='+next);for(const p of r.items){const a=el('a');a.href='/research?id='+encodeURIComponent(p.id);a.className='wk-research-card';const img=cover(p);if(img)a.append(img);a.append(el('small','外快原创研究'),el('h2',p.title),el('p',p.summary||''));list.append(a)}next=r.next_offset;more.hidden=next===null;status.textContent=list.children.length?'已公开的研究文章':'暂无已审核发布的原创研究。'}catch{status.textContent='研究目录暂不可用，请稍后刷新。'}finally{more.disabled=false}}
 more.addEventListener('click',load);
 if(id){$('researchIntro').hidden=true;$('researchBack').hidden=false;reader.hidden=false;
 if(!/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(id)){status.textContent='文章不存在。';return}
 get('/api/experience/public?id='+encodeURIComponent(id)).then(r=>{const p=r.experience;if(!p){status.textContent='文章尚未公开或已撤回。';return}document.title=p.title+' · 外快';status.textContent='';reader.append(el('small','外快原创研究'),el('h1',p.title),el('p',p.summary||''));const img=cover(p);if(img&&!p.markdown.includes('asset:'+p.cover.asset_sha))reader.append(img);reader.append(window.WaikuaiExperience.markdown(p.markdown,{images:p.images||[]}))}).catch(()=>status.textContent='文章暂不可用，请稍后刷新。');
 }else load();
})();
