(()=>{'use strict';
 const $=id=>document.getElementById(id),cards=$('benefitCards'),status=$('benefitStatus'),empty=$('benefitEmpty');
 const categories={cloud:'云服务器 / 部署',ai:'AI 模型 / 算力',data:'数据库 / 存储',dev:'开发 / 自动化',learn:'学习 / 学生'},types={ongoing:'长期免费',quota:'限量免费',trial:'限时试用',eligible:'资格专享'};
 const states={reachable:'来源可访问',redirect:'来源发生跳转，需复核',review_needed:'来源响应异常，需复核',unreachable:'来源暂不可访问',first_observation:'首次观察',unchanged:'片段未变化',changed:'片段变化，需复核'};
 const allowedHosts=new Set(['developers.cloudflare.com','docs.oracle.com','cloud.tencent.com','help.aliyun.com','ai.google.dev','modelscope.cn','supabase.com','docs.github.com','education.github.com','aws.amazon.com','developers.google.com','huggingface.co']);
 let items=[],loading=false,available=false,referrals={},observations={};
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
   if(x.expires)article.append(make('p','活动截至：'+x.expires));
   const dl=make('dl');for(const [label,value] of [['如何领取',x.steps],['费用与限制',x.risk]])dl.append(make('dt',label),make('dd',value));article.append(dl);
   const proof=make('div',null,'benefit-proof');const observation=observations[x.id]||x.source_check;proof.append(make('p','官方资料核对：'+x.reviewed+(x.review_status==='review_due'?' · 待重新核对':'')),make('p',observation?(states[observation.state]||'需复核')+' · '+observation.checked:'尚无自动来源观察记录'));
   article.append(proof);
   const referral=referrals[x.id];
   if(referral&&referral.path==='/go/benefit/'+x.id){
    article.append(make('p',referral.disclosure,'benefit-disclosure'));
    const a=make('a','通过小拾的推广入口领取 →','primary');a.href=referral.path;a.rel='nofollow sponsored noopener';a.target='_blank';article.append(a);
   }
   const href=official(x.url);if(href){const a=make('a','查看官方条件 →','primary');a.href=href;a.target='_blank';a.rel='noopener noreferrer';article.append(a)}
   cards.append(article);
  }
 }
 function renderDaily(latest){
  const list=$('benefitDailyItems');list.replaceChildren();
  if(!latest){$('benefitDaily').textContent='今天的寻宝记录还没有生成，先逛逛已核对的宝藏吧。';return}
  $('benefitDaily').textContent=latest.day+' · 已观察 '+latest.observed+' 个官方来源，'+latest.changed+' 个来源文本变化（不代表优惠变化）。'+(latest.state==='model-reviewed'?' AI 已完成证据梳理，候选待复核。':' 今日以来源观察为准。');
  const labels={first_observation:'首次观察',unchanged:'片段未变',changed:'片段有变化，待核对',redirect:'跳转，待核对',unreachable:'暂不可访问',review_needed:'待核对'};
  for(const item of latest.items||[])list.append(make('p',item.provider+' · '+(labels[item.state]||'待核对')));
  const leadTypes={review_offer:'福利线索',review_terms:'条款待核对',review_partner:'推广计划待核对'};
  for(const lead of latest.leads||[]){
   const href=official(lead.url);if(!href||!leadTypes[lead.action])continue;
   const article=make('article',null,'benefit-card');article.append(make('strong','小拾发现 · '+lead.provider+' · '+leadTypes[lead.action]),make('p','官方原文节选：'+lead.quote),make('p','这是待核对线索，尚未确认可领取或可获佣金。'));
   const a=make('a','查看官方出处 →');a.href=href;a.target='_blank';a.rel='noopener noreferrer';article.append(a);list.append(article);
  }
 }
 async function load(){
  if(loading)return;loading=true;available=false;cards.replaceChildren();empty.hidden=true;$('benefitRefresh').disabled=true;status.textContent='正在读取福利目录…';
  try{const r=await fetch('/api/benefits',{cache:'no-store'});if(!r.ok)throw Error('unavailable');const d=await r.json();if(!Array.isArray(d.items))throw Error('invalid');items=d.items.filter(x=>x&&categories[x.category]&&types[x.type]&&official(x.url));observations=d.observations&&typeof d.observations==='object'?d.observations:{};referrals=d.referrals&&typeof d.referrals==='object'?d.referrals:{};renderDaily(d.latest);available=true;render()}
  catch{items=[];referrals={};renderDaily(null);status.textContent='暂时无法读取福利目录，请刷新重试。'}
  finally{loading=false;$('benefitRefresh').disabled=false}
 }
 $('benefitSearch').addEventListener('input',render);$('benefitCategory').addEventListener('change',render);$('benefitType').addEventListener('change',render);$('benefitRefresh').addEventListener('click',load);load();
})();
