'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('commerceMsg').textContent=s,el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
const cash=n=>'¥'+(n/100).toFixed(2);
let busy=false;const pages={offers:0,orders:0,alerts:0};let nextPages={};
async function api(path='',d){const r=await fetch('/api/admin/commerce'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
function field(form,name,title,value='',type='text'){const label=el('label',title),input=el(type==='textarea'?'textarea':'input','');input.name=name;if(type!=='textarea')input.type=type;input.value=value;input.required=true;label.append(input);form.append(label);return input}
async function load(){const d=await api('?'+new URLSearchParams(pages)),t=d.totals;nextPages=d.next||{};for(const [key,label,size] of [['offers','Offers',50],['orders','Orders',100],['alerts','Alerts',100]]){const prev=$('commerce'+label+'Prev'),next=$('commerce'+label+'Next');prev.hidden=pages[key]===0;next.hidden=nextPages[key]==null;prev.onclick=()=>run(async()=>{pages[key]=Math.max(0,pages[key]-size);await load()});next.onclick=()=>run(async()=>{if(nextPages[key]!=null){pages[key]=nextPages[key];await load()}})}$('commerceStatus').textContent=(d.configured?'支付回调密钥已配置':'未配置合法收款渠道')+' · 已付款 '+t.paid_orders+' · 待确认 '+t.pending_orders+' · 全额退款 '+t.refunded_orders+' · 当前未全退订单原始金额 '+cash(t.paid_gross)+'（非结算或利润）';
const list=$('commerceOffers');list.replaceChildren();for(const o of d.offers){const card=el('article','','panel');card.append(el('h3',o.title),el('p',o.state+' · '+cash(o.price)+' · 已付款 '+o.paid+' · 待确认 '+o.pending));if(o.state==='draft'){
const f=el('form','');const k=field(f,'kit','完整商品内容（可修订JSON）',JSON.stringify(o.kit,null,2),'textarea');k.rows=12;const price=field(f,'price','售价（人民币元，须与官方支付链接一致）',(o.price/100).toFixed(2),'number');price.min='1';price.max='1000';price.step='.01';field(f,'checkout','Stripe 官方正式支付链接');field(f,'link_id','对应 Payment Link ID (plink_...)');field(f,'terms','公开客服、交付和退款条款','','textarea');
for(const [key,label] of [['original','原创及授权已核验'],['quality','付费内容具有明确的额外价值'],['price_confirmed','已验证链接为固定人民币一次性付款，禁止改数量、折扣、动态税额及重复支付'],['terms_confirmed','退款和客服方式已真实配置'],['merchant_authorized','已获得收款账户授权，符合商户所在地与平台规则']]){const l=el('label','','check'),c=el('input','');c.type='checkbox';c.name=key;c.required=true;l.append(c,document.createTextNode(label));f.append(l)}
const submit=el('button','审核并开放真实购买','primary');submit.disabled=!d.configured;f.append(submit);
f.onsubmit=e=>{e.preventDefault();run(async()=>{if(!confirm('确认链接、价格和商家资格已核实？这会开放用户真实付款入口。'))return;const a=Object.fromEntries(new FormData(f));a.id=o.id;a.price=Math.round(Number(a.price)*100);a.kit=JSON.parse(a.kit);for(const k of ['original','quality','price_confirmed','terms_confirmed','merchant_authorized'])a[k]=f.elements[k].checked;await api('/activate',a);await load();msg('购买入口已开放')})};card.append(f)
}else if(o.state==='active'){const b=el('button','暂停本站新订单','secondary');b.onclick=()=>run(async()=>{await api('/pause',{id:o.id});await load();msg('本站已停止新订单；还需在 Stripe 控制台停用外部链接')});card.append(b)}list.append(card)}
if(!list.childElementCount)list.append(el('p','暂无付费草稿。先发布冷启动免费样品。','muted'));
$('commerceOrders').replaceChildren(...d.orders.map(o=>el('p',o.title+' · '+o.id+' · '+o.state+' · '+cash(o.price)+(o.session_id?' · '+o.session_id:''),'entry-row')));
$('commerceAlerts').replaceChildren(...d.alerts.map(a=>el('p',a.reason+' · '+a.event_id+(a.order_id?' · '+a.order_id:''),'entry-row')))}
$('commercePrepare').onclick=()=>run(async()=>{await api('/prepare',{});pages.offers=0;await load();msg('付费升级草稿已准备')});document.addEventListener('sf-cycle-done',()=>run(load));run(load);
})();
