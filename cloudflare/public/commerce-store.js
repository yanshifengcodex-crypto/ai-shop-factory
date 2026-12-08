'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('commerceMsg').textContent=s,el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
const cash=n=>'¥'+(n/100).toFixed(2),date=n=>Number.isFinite(n)&&n>0?new Date(n*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—';
const query=new URLSearchParams(location.search),uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
let busy=false,epoch=0,snapshot=null,filter='all',view='orders',focus=uuid.test(query.get('order')||'')?query.get('order'):'',orders=null,orderError=false,requestEpoch=0,nextOrderOffset=null,shopOffers=null,nextOfferOffset=null,offerError=false,offerSeq=0;
if(query.get('view')==='shop'&&!focus)view='shop';
const filters=[...document.querySelectorAll('[data-order-filter]')],tabs=[...document.querySelectorAll('[data-commerce-view]')];
function viewSet(next){view=next;filter='all';focus='';render();if(next==='orders'&&snapshot?.registered)readOrders();else if(next==='shop')readOffers()}
for(const b of tabs)b.onclick=()=>viewSet(b.dataset.commerceView);
for(const b of filters)b.onclick=()=>{const hadFocus=!!focus;filter=b.dataset.orderFilter;focus='';if(hadFocus)readOrders();else render()};
$('orderClearFocus').onclick=()=>{focus='';filter='all';readOrders()};
async function api(path,d){const r=await fetch('/api/customer/'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
function btn(t,fn,cls='secondary'){const b=el('button',t,cls);b.type='button';b.onclick=()=>run(fn);return b}
function download(name,content,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function cell(x){let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
async function deliver(id,format){const n=epoch,{kit:k}=await api('order-download',{id});if(n!==epoch)return;if(format==='read'){if(visible())window.SFKitReader.open(k,'premium-'+id.slice(0,8),'已购资料');return}if(format==='csv')download('premium-'+id.slice(0,8)+'.csv','\ufeff'+[['阶段','行动事项','状态','备注'],...k.rows].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');else download('premium-'+id.slice(0,8)+'.md','# '+k.title+'\n\n'+k.summary+'\n\n'+k.sections.map(s=>'## '+s.heading+'\n\n'+s.body).join('\n\n')+'\n\n## 使用限制\n\n'+k.limitations+'\n','text/plain;charset=utf-8');msg('已请求下载内容，请检查浏览器下载记录。')}
function visible(){return document.body.dataset.storeView==='premium'}
async function readOrders(more=false){
 if(more&&nextOrderOffset===null)return;
 if(!snapshot?.registered){orders=[];orderError=false;render();return}
 const n=epoch,seq=++requestEpoch,offset=more?nextOrderOffset:0;if(!more){orders=null;nextOrderOffset=null}orderError=false;render();$('orderMore').disabled=true;
 try{const r=await fetch('/api/customer/orders?offset='+offset+(focus?'&id='+encodeURIComponent(focus):''),{cache:'no-store'});if(!r.ok)throw Error('订单读取失败');const rows=await r.json();if(n!==epoch||seq!==requestEpoch)return;if(!Array.isArray(rows))throw Error('订单响应异常');orders=more?[...new Map([...(orders||[]),...rows].map(x=>[x.id,x])).values()]:rows;nextOrderOffset=r.headers.has('X-Next-Offset')?Number(r.headers.get('X-Next-Offset')):null}
 catch(e){if(n!==epoch||seq!==requestEpoch)return;orderError=true;if(!more)orders=null;else msg('更多订单暂时无法读取，请重试。')}
 render();$('orderMore').disabled=false;
}
async function readOffers(more=false){if(more&&nextOfferOffset===null)return;const n=epoch,seq=++offerSeq,offset=more?nextOfferOffset:0;if(!more){shopOffers=null;nextOfferOffset=null}offerError=false;render();try{const d=await api('offers?offset='+offset);if(n!==epoch||seq!==offerSeq)return;if(!Array.isArray(d.items))throw Error('商品响应异常');shopOffers=more?[...new Map([...(shopOffers||[]),...d.items].map(x=>[x.id,x])).values()]:d.items;nextOfferOffset=d.next_offset??null}catch{if(n!==epoch||seq!==offerSeq)return;offerError=true;if(!more)shopOffers=null;msg('商品目录读取失败，请刷新后重试。')}render()}
async function load(){const n=epoch,d=await api('catalog');if(n!==epoch)return;snapshot=d;render();document.dispatchEvent(new CustomEvent('sf-catalog-counts',{detail:d}));if(view==='orders')await readOrders();else await readOffers()}
function render(){
 if(!snapshot)return;
 const d=snapshot,list=$('commerceCards'),offers=shopOffers||[],isShop=view==='shop';
 list.replaceChildren();
 for(const b of tabs)b.setAttribute('aria-pressed',String(view===b.dataset.commerceView));
 for(const b of filters)b.setAttribute('aria-pressed',String(filter===b.dataset.orderFilter));
 $('orderMore').hidden=isShop||!d.registered||nextOrderOffset===null||!!focus;$('offerMore').hidden=!isShop||nextOfferOffset===null;$('orderFilters').hidden=isShop;$('orderClearFocus').hidden=!focus||isShop;
 $('commerceEmptyAction').href=isShop?'/resources':d.registered?'/orders?view=shop':'/account';
 $('commerceEmptyAction').textContent=isShop?'探索免费资料':d.registered?'浏览付费资料':'登录个人空间';
 let items=isShop?offers.filter(o=>o.state==='active'&&!o.order_id):(orders||[]);
 const shown=items.filter(o=>isShop||(!focus||o.id===focus)&&(filter==='all'||o.state===filter));
 $('commerceCount').textContent=isShop?(offerError?'商品目录读取失败':shopOffers===null?'正在读取商品目录…':'显示 '+shown.length+' 条已加载付费资料'):!d.registered?'登录后查看个人订单':orderError?'订单读取失败':orders===null?'正在读取个人订单…':'显示 '+shown.length+' / '+items.length+' 条已加载订单';
 $('commerceEmpty').hidden=shown.length>0||(isShop&&shopOffers===null&&!offerError)||(!isShop&&d.registered&&orders===null&&!orderError);
 $('commerceEmptyTitle').textContent=isShop?(offerError?'商品目录暂时不可用':'暂无可购买资料'):!d.registered?'登录后查看订单':orderError?'订单暂时无法读取':focus?'当前订单不可见':items.length?'暂无符合条件的订单':'还没有订单';
 $('commerceEmptyText').textContent=isShop?(offerError?'请刷新后重试。':'暂未开放更多付费商品，仍可体验免费资料。'):!d.registered?'你的购买和交付记录仅本人可见。':orderError?'请点击刷新订单后重试，不代表订单被删除。':focus?'请确认账号及订单编号。':items.length?'切换筛选条件查看其他订单。':'购买完成后可在这里查看订单状态、下载已付款内容。';
 for(const o of shown){
  const box=el('article','','card sf-order-card'),state={pending:'待确认',paid:'已付款',refunded:'已退款'},top=el('div','','sf-order-card-top');
  top.append(el('span',isShop?'原创付费升级':'我的订单','tag'),el('span',isShop?'可选资料':state[o.state]||'状态待核对','sf-order-state '+(isShop?'available':o.state)));
  box.append(top,el('h3',o.title),el('p',o.summary||''),el('h3',cash(o.price),'sf-order-price'));
  if(!isShop){
   const details=el('dl','','v2-order-details');
   for(const [k,v] of [['订单编号',o.id],['创建时间',date(o.created)],['付款时间',date(o.paid)]]){const row=el('div','');row.append(el('dt',k),el('dd',v));details.append(row)}
   box.append(details);
  }
  if(o.terms)box.append(el('p',o.terms,'muted'));
  if(!isShop&&o.state==='paid'){box.append(el('p','付款已确认，可下载已购内容。'),btn('在线阅读已购内容',()=>deliver(o.id,'read'),'primary'),btn('下载完整版指南',()=>deliver(o.id,'md')),btn('下载完整版表格',()=>deliver(o.id,'csv')))}
  else if(!isShop&&o.state==='refunded')box.append(el('p','已全额退款，后续下载关闭。'));
  else if((isShop||o.state==='pending'&&o.offer_state==='active')&&d.checkout_configured!==true){box.append(el('p','当前收款服务尚未开放，暂不能购买或继续付款。已有订单仍可查询。','muted'))}
  else if(isShop||o.state==='pending'&&o.offer_state==='active'){
   if(!isShop)box.append(el('p','已有待确认订单。若已付款，请勿重复支付，等待回调或核对订单状态。','muted'));
   box.append(btn(isShop?'创建购买订单':'查看原待付款订单',async()=>{
    if(!d.registered){document.dispatchEvent(new CustomEvent('sf-login-required',{detail:{view:'premium',message:'请先注册或登录，再查看订单。'}}));return}
    const n=epoch,r=await api('order-create',{id:isShop?o.id:o.offer_id});if(n!==epoch)return;
    const link=el('a','前往 Stripe 官方支付页（'+cash(r.price)+'）','primary');
    link.href=r.checkout;link.target='_blank';link.rel='noopener noreferrer';
    box.append(el('p','订单 '+r.id+'。请确认价格、商家和条款。若已付款，不要重复支付。'),link);
    const latest=await api('catalog');if(n!==epoch)return;document.dispatchEvent(new CustomEvent('sf-catalog-counts',{detail:latest}));msg('请在官方支付页面核对订单；完成后返回刷新。')
   },'primary'));
  }else if(o.state==='pending')box.append(el('p','商品已暂停新销售，当前订单仍可查询。请勿重复付款。'));
  list.append(box);
 }
}
$('commerceRefresh').onclick=()=>run(load);$('orderMore').onclick=()=>run(()=>readOrders(true));$('offerMore').onclick=()=>run(()=>readOffers(true));
document.addEventListener('sf-account-change',e=>{epoch++;requestEpoch++;snapshot=e.detail;orders=null;nextOrderOffset=null;orderError=false;shopOffers=null;nextOfferOffset=null;offerError=false;offerSeq++;render();if(visible()){if(view==='orders')readOrders();else readOffers()}});
document.addEventListener('sf-store-view',()=>{if(visible()&&snapshot){if(view==='orders')readOrders();else readOffers()}});
})();
