'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('commerceMsg').textContent=s,el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
const cash=n=>'¥'+(n/100).toFixed(2);
let busy=false,epoch=0;
async function api(path,d){const r=await fetch('/api/customer/'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
function btn(t,fn,cls='secondary'){const b=el('button',t,cls);b.type='button';b.onclick=()=>run(fn);return b}
function download(name,content,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function cell(x){let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
async function deliver(id,format){const {kit:k}=await api('order-download',{id});if(format==='csv')download('premium-'+id.slice(0,8)+'.csv','\ufeff'+[['阶段','行动事项','状态','备注'],...k.rows].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');else download('premium-'+id.slice(0,8)+'.md','# '+k.title+'\n\n'+k.summary+'\n\n'+k.sections.map(s=>'## '+s.heading+'\n\n'+s.body).join('\n\n')+'\n\n## 使用限制\n\n'+k.limitations+'\n','text/plain;charset=utf-8')}
async function load(){const n=epoch,d=await api('catalog');if(n!==epoch)return;render(d);document.dispatchEvent(new CustomEvent('sf-catalog-counts',{detail:d}))}
function render(d){const list=$('commerceCards');list.replaceChildren();for(const o of d.offers||[]){const box=el('article','','card');box.append(el('span','原创付费升级','tag'),el('h3',o.title),el('p',o.summary),el('h3',cash(o.price)),el('p',o.terms||'','muted'));
 if(o.order_state==='paid'){box.append(el('p','付款已确认'),btn('下载完整版指南',()=>deliver(o.order_id,'md'),'primary'),btn('下载完整版表格',()=>deliver(o.order_id,'csv')))}
 else if(o.order_state==='refunded'){box.append(el('p','已全额退款，后续下载关闭'))}
 else if(o.state==='active'){
 if(o.order_state==='pending')box.append(el('p','已有待确认订单。若已付款，请勿再次支付，等待回调或联系商家。','muted'));
 box.append(btn(o.order_state==='pending'?'查看原待付款订单':'创建购买订单',async()=>{if(!d.registered){document.dispatchEvent(new CustomEvent('sf-login-required',{detail:{view:'premium',message:'请先注册或登录，再查看订单。'}}));return}const r=await api('order-create',{id:o.id});const link=el('a','前往 Stripe 官方支付页（'+cash(r.price)+'）','primary');link.href=r.checkout;link.target='_blank';link.rel='noopener noreferrer';box.append(el('p','订单 '+r.id+'。请确认价格、商家和条款。若已付款，不要重复支付。'),link);const latest=await api('catalog');document.dispatchEvent(new CustomEvent('sf-catalog-counts',{detail:latest}));msg('请在新页面完成支付，返回后刷新订单；不需要向本站提供银行卡信息')},'primary'))}
 else box.append(el('p','已停止新销售，请根据原购买条款联系商家'));
 list.append(box)}if(!list.childElementCount)list.append(el('p','暂未开放付费商品，仍可体验免费工具。','muted'))}
$('commerceRefresh').onclick=()=>run(load);document.addEventListener('sf-account-change',e=>{epoch++;render(e.detail)});
})();
