'use strict';
// Only render actual published research; pointer movement is frame-limited and honors accessibility.
(() => {
 const motion=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(hover: hover) and (pointer: fine)');
 const home=()=>document.body.dataset.storeView==='home',stage=document.querySelector('.sf-cat-stage'),art=stage?.querySelector('picture');
 let frame=0,x=0,y=0,tx=0,ty=0,pointer=null;
 function stop(){cancelAnimationFrame(frame);frame=0;pointer=null;x=y=tx=ty=0;if(art)art.style.transform=''}
 function tick(){frame=0;if(document.hidden||!home()||motion.matches||!fine.matches||!art)return stop();if(pointer){const r=stage.getBoundingClientRect();if(r.width&&r.height){tx=Math.max(-1,Math.min(1,(pointer.x-r.left)/r.width*2-1));ty=Math.max(-1,Math.min(1,(pointer.y-r.top)/r.height*2-1))}pointer=null}x+=(tx-x)*.18;y+=(ty-y)*.18;art.style.transform='perspective(900px) rotateX('+(-y*3)+'deg) rotateY('+(x*3)+'deg) translate3d('+(x*4)+'px,'+(y*4)+'px,0)';if(Math.abs(x-tx)+Math.abs(y-ty)>.003)frame=requestAnimationFrame(tick);else if(tx===0&&ty===0)stop()}
 stage?.addEventListener('pointermove',e=>{if(!home()||motion.matches||!fine.matches||e.pointerType!=='mouse'||!art)return;pointer={x:e.clientX,y:e.clientY};if(!frame)frame=requestAnimationFrame(tick)});
 stage?.addEventListener('pointerleave',()=>{pointer=null;tx=ty=0;if(!frame&&!motion.matches&&fine.matches)frame=requestAnimationFrame(tick)});
 motion.addEventListener?.('change',stop);fine.addEventListener?.('change',stop);
 let filterFrame=0;const animations=new Set();
 function clear(){cancelAnimationFrame(filterFrame);filterFrame=0;for(const a of animations)a.cancel();animations.clear()}
 document.querySelector('.sf-home-filters')?.addEventListener('click',e=>{if(!e.target.closest('[data-home-filter]')||!home()||motion.matches)return;clear();filterFrame=requestAnimationFrame(()=>{filterFrame=0;if(!home()||motion.matches)return;[...document.querySelectorAll('.intel-home-grid .intel-home-item:not([hidden])')].slice(0,8).forEach((c,i)=>{if(!c.animate)return;const a=c.animate([{opacity:.72,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,delay:Math.min(i*22,110),easing:'cubic-bezier(.22,.8,.24,1)'});animations.add(a);a.onfinish=a.oncancel=()=>animations.delete(a)})})});
 motion.addEventListener?.('change',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();clear()}});addEventListener('pagehide',()=>{stop();clear()});
 let loaded=false,loading=false;
 const retry=document.getElementById('homeResearchRetry');
 retry?.addEventListener('click',()=>void research());
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 async function research(){const cards=document.getElementById('homeResearchCards'),status=document.getElementById('homeResearchStatus');if(!home()||loaded||loading||!cards||!status)return;loading=true;if(retry)retry.hidden=true;cards.setAttribute('aria-busy','true');status.textContent='正在读取已公开研究…';try{const r=await fetch('/api/opportunities?offset=0',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('catalog');const j=await r.json();if(!Array.isArray(j.items))throw Error('catalog');const seen=new Set(),items=j.items.filter(p=>{if(typeof p?.id!=='string'||!/^opp-[a-z0-9][a-z0-9-]{2,79}$/.test(p.id)||typeof p.title!=='string'||!p.title.trim()||seen.has(p.id))return false;seen.add(p.id);return true}).slice(0,3),fragment=document.createDocumentFragment();for(const p of items){const a=el('a',null,'wk-home-research-card');a.href='/research?id='+encodeURIComponent(p.id);const tile=window.WaikuaiExperience?.editorialCover?.(p);if(tile)a.append(tile);a.append(el('small','外快原创研究'),el('h3',p.title),el('p',typeof p.summary==='string'?p.summary:''));const read=el('span','阅读完整研究','wk-research-read');const arrow=el('span','↗');arrow.setAttribute('aria-hidden','true');read.append(arrow);a.append(read);fragment.append(a)}cards.replaceChildren(fragment);status.textContent=items.length?'':'暂无已审核发布的原创研究。';loaded=true}catch{status.textContent='研究目录暂时无法连接。可以在这里重新读取。';if(retry)retry.hidden=false}finally{loading=false;cards.setAttribute('aria-busy','false')}}
 document.addEventListener('sf-store-view',()=>{stop();clear();void research()});void research();
})();
