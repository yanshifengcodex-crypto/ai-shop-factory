(()=>{'use strict';
 const $=id=>document.getElementById(id),node=(tag,t,cls)=>{const e=document.createElement(tag);if(t!=null)e.textContent=String(t);if(cls)e.className=cls;return e};
 const kinds={benefit:'免费福利',insight:'副业情报',resource:'原创资料',tool:'实用工具'};
 function internal(raw){try{const u=new URL(raw,location.origin);if(u.origin===location.origin&&(/^\/(benefits|insights|tools)$/.test(u.pathname)||/^\/p\/[a-f0-9-]{36}$/.test(u.pathname)))return u.pathname+u.search+u.hash}catch{}return null}
 const form=$('discoveryForm');
 if(form){
  let seq=0,kind='',params=new URLSearchParams(location.search);kind=Object.hasOwn(kinds,params.get('kind'))?params.get('kind'):'';$('discoveryInput').value=(params.get('q')||'').slice(0,100);
  const storageKey='sf-search-history-v1',prefKey='sf-search-history-enabled-v1',historyRoot=$('discoveryHistory'),historyEnabled=$('discoveryHistoryEnabled'),historyStatus=$('discoveryHistoryStatus');
  let recent=[],enabled=false,storageAvailable=true,historyEpoch=0;
  try{enabled=localStorage.getItem(prefKey)==='1';if(enabled){const parsed=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(parsed))recent=parsed.filter(x=>x&&typeof x.q==='string'&&x.q.length<=100&&Number.isFinite(x.at)&&Date.now()-x.at<=30*86400000).slice(0,12)}}catch{storageAvailable=false;enabled=false}
  function saveHistory(){try{if(enabled){localStorage.setItem(prefKey,'1');localStorage.setItem(storageKey,JSON.stringify(recent))}else{localStorage.removeItem(prefKey);localStorage.removeItem(storageKey)}}catch{storageAvailable=false;enabled=false;recent=[];historyStatus.textContent='浏览器存储不可用，未保存搜索历史。'}}
  function renderHistory(){historyEnabled.checked=enabled;historyEnabled.disabled=!storageAvailable;historyRoot.replaceChildren();$('discoveryHistoryClear').hidden=!enabled||!recent.length;historyStatus.textContent=!storageAvailable?'浏览器存储不可用，未保存搜索历史。':enabled?'仅在此浏览器保留最近30天最多12条搜索；共享设备请关闭。':'默认关闭，不跨设备同步。';if(enabled)for(const x of recent){const b=node('button',x.q);b.type='button';b.onclick=()=>{$('discoveryInput').value=x.q;kind='';load(true)};historyRoot.append(b)}}
  historyEnabled.onchange=()=>{++historyEpoch;enabled=historyEnabled.checked;if(!enabled)recent=[];saveHistory();renderHistory()};
  $('discoveryHistoryClear').onclick=()=>{++historyEpoch;recent=[];saveHistory();renderHistory();historyStatus.textContent='已清空本机搜索历史。'};
  for(const b of $('discoveryQuick').querySelectorAll('[data-query]'))b.onclick=()=>{$('discoveryInput').value=b.dataset.query;kind='';load(true)};
  function remember(q){if(!enabled||!q)return;recent=[{q,at:Date.now()},...recent.filter(x=>x.q!==q&&Date.now()-x.at<=30*86400000)].slice(0,12);saveHistory();renderHistory()}
  renderHistory();
  const buttons=[...document.querySelectorAll('[data-kind]')],rows=$('discoveryRows'),status=$('discoveryStatus');
  async function load(record=false){
   const epoch=++seq,recordEpoch=historyEpoch,q=$('discoveryInput').value.trim(),p=new URLSearchParams();if(q)p.set('q',q);if(kind)p.set('kind',kind);
   history.replaceState(null,'','/search'+(p.size?'?'+p:''));
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
   status.textContent='小拾正在寻找…';rows.replaceChildren();$('discoveryRetry').hidden=true;
   try{const r=await fetch('/api/discovery?'+p,{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('unavailable');const d=await r.json();if(epoch!==seq)return;if(!Array.isArray(d.items))throw Error('invalid');if(record===true&&recordEpoch===historyEpoch)remember(q);
    const missing=Object.keys(kinds).filter(k=>d.sources?.[k]===false);status.textContent=(d.total?'找到 '+d.total+' 条公开内容'+(d.total>d.items.length?'，显示前 '+d.items.length+' 条':''):'暂时没有匹配内容，试试其他关键词。')+(missing.length?'；'+missing.map(k=>kinds[k]).join('、')+'暂未完整连接。':'');
    for(const x of d.items){const href=internal(x.href);if(!href||!Object.hasOwn(kinds,x.kind))continue;const a=node('a',null,'discovery-result');a.href=href;a.dataset.resultKind=x.kind;a.append(node('small',kinds[x.kind]),node('h3',x.title),node('p',x.summary));if(x.date)a.append(node('small','核对日期 '+x.date));rows.append(a)}
   }catch{if(epoch!==seq)return;status.textContent='搜索暂不可用，请重新连接。';$('discoveryRetry').hidden=false}
  }
  form.addEventListener('submit',e=>{e.preventDefault();load(true)});for(const b of buttons)b.onclick=()=>{kind=b.dataset.kind;load()};$('discoveryRetry').onclick=load;load();
 }
 const home=$('homeTreasureRows');
 if(home&&location.pathname==='/'&&!location.hash){
  const status=$('homeTreasureStatus');
  (async()=>{try{const r=await fetch('/api/benefits',{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('unavailable');const d=await r.json();if(!Array.isArray(d.items))throw Error('invalid');
   const chosen=[...d.items].sort((a,b)=>String(b.reviewed).localeCompare(String(a.reviewed))).slice(0,4);
   status.textContent=chosen.length?'已收录 '+d.items.length+' 项资源 · 领取前核对官方条件':'正在整理新的福利，稍后再来看看。';
   const ranks=Array.isArray(d.ranking)?d.ranking:[],rankRoot=$('homeRankingRows'),rankStatus=$('homeRankingStatus');if(rankRoot&&rankStatus){rankStatus.textContent=ranks.length?'近30天真实收藏或领取记录的去重账号数 · 不代表成功领取':'暂无足够真实关注数据，先看看小拾精选。';for(const rank of ranks.slice(0,4)){const x=d.items.find(b=>b.id===rank.id);if(!x)continue;const a=node('a',null,'home-treasure-card');a.href='/benefits?id='+encodeURIComponent(x.id);a.append(node('small',x.provider),node('h3',x.title),node('p',rank.accounts+' 个账号关注'));rankRoot.append(a)}}
   for(const x of chosen){const a=node('a',null,'home-treasure-card');a.href='/benefits?id='+encodeURIComponent(x.id);a.append(node('small',x.provider),node('h3',x.title),node('p',x.quota),node('small','查看条件与领取步骤 →'));home.append(a)}
  }catch{status.textContent='福利目录暂不可用，点击查看全部后重试。';if($('homeRankingStatus'))$('homeRankingStatus').textContent='关注数据暂不可用。'}})();
 }
})();