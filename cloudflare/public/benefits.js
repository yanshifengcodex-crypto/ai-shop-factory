(()=>{'use strict';
 const $=id=>document.getElementById(id),cards=$('benefitCards'),status=$('benefitStatus'),empty=$('benefitEmpty');
 const categories={cloud:'云服务器 / 部署',ai:'AI 模型 / 算力',data:'数据库 / 存储',dev:'开发 / 自动化',learn:'学习 / 学生'},types={ongoing:'长期免费',quota:'限量免费',trial:'限时试用',eligible:'资格专享'};
 const states={reachable:'来源可访问',redirect:'来源发生跳转，需复核',review_needed:'来源响应异常，需复核',unreachable:'来源暂不可访问'};
 const allowedHosts=new Set(['developers.cloudflare.com','docs.oracle.com','cloud.tencent.com','help.aliyun.com','ai.google.dev','modelscope.cn','supabase.com','docs.github.com','education.github.com']);
 let items=[],loading=false,available=false;
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n};
 function official(raw){try{const u=new URL(raw);if(u.protocol==='https:'&&!u.username&&!u.password&&allowedHosts.has(u.hostname)&&!u.port)return u.href}catch{}return null}
 function render(){
  cards.replaceChildren();empty.hidden=true;if(!available)return;
  const q=$('benefitSearch').value.trim().toLowerCase(),category=$('benefitCategory').value,type=$('benefitType').value;
  const filtered=items.filter(x=>(!category||x.category===category)&&(!type||x.type===type)&&(!q||[x.provider,x.title,x.quota,x.use,categories[x.category],types[x.type]].some(v=>String(v).toLowerCase().includes(q))));
  status.textContent='显示 '+filtered.length+' / '+items.length+' 项官方资源；领取资格以官方为准。';empty.hidden=filtered.length!==0;
  for(const x of filtered){
   const article=make('article',null,'benefit-card');article.dataset.benefit=x.id;
   const tag=make('div',null,'benefit-card-tags');tag.append(make('span',categories[x.category]),make('span',types[x.type],'benefit-type'));
   article.append(tag,make('p',x.provider,'benefit-provider'),make('h3',x.title),make('p',x.quota,'benefit-quota'),make('p',x.use));
   const dl=make('dl');for(const [label,value] of [['如何领取',x.steps],['费用与限制',x.risk]])dl.append(make('dt',label),make('dd',value));article.append(dl);
   const proof=make('div',null,'benefit-proof');proof.append(make('p','官方资料核对：'+x.reviewed+(x.review_status==='review_due'?' · 待重新核对':'')),make('p',x.source_check?(states[x.source_check.state]||'需复核')+' · '+x.source_check.checked:'尚无自动链接检测记录'));
   article.append(proof);
   const href=official(x.url);if(href){const a=make('a','查看官方条件 →','primary');a.href=href;a.target='_blank';a.rel='noopener noreferrer';article.append(a)}
   cards.append(article);
  }
 }
 async function load(){
  if(loading)return;loading=true;available=false;cards.replaceChildren();empty.hidden=true;$('benefitRefresh').disabled=true;status.textContent='正在读取福利目录…';
  try{const r=await fetch('/api/benefits',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const d=await r.json();if(!Array.isArray(d.items))throw Error('invalid');items=d.items.filter(x=>x&&categories[x.category]&&types[x.type]&&official(x.url));available=true;render()}
  catch{items=[];status.textContent='暂时无法读取福利目录，请刷新重试。'}
  finally{loading=false;$('benefitRefresh').disabled=false}
 }
 $('benefitSearch').addEventListener('input',render);$('benefitCategory').addEventListener('change',render);$('benefitType').addEventListener('change',render);$('benefitRefresh').addEventListener('click',load);load();
})();
