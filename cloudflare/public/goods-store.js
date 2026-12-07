'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('goodsMsg').textContent=s;
const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
let busy=false,epoch=0;
async function api(path,d){const r=await fetch('/api/customer/'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(r.status===401?'请先注册或登录个人空间':j.error||'操作失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
function btn(t,fn,cls='secondary'){const b=node('button',t,cls);b.type='button';b.onclick=()=>run(fn);return b}
function download(name,content,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function cell(x){let s=String(x??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
async function file(id,format,version){const d=await api('goods-download',{id,version}),k=d.kit,base='toolkit-'+id.slice(0,8)+'-v'+d.version;
 if(format==='csv')download(base+'.csv','\ufeff'+[['阶段','行动事项','状态','备注'],...k.rows].map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
 else download(base+'.md','# '+k.title+'\n\n'+k.summary+'\n\n'+k.sections.map(s=>'## '+s.heading+'\n\n'+s.body).join('\n\n')+'\n\n## 使用限制\n\n'+k.limitations+'\n','text/plain;charset=utf-8');
 await refresh();msg('已请求下载 '+(format==='csv'?'行动表格':'使用指南'));
}
async function refresh(){const n=epoch,d=await api('catalog');if(n!==epoch)return;render(d);document.dispatchEvent(new CustomEvent('sf-catalog-counts',{detail:d}))}
function render(d){const list=$('goodsCards');list.replaceChildren();for(const g of d.goods||[]){const card=node('article','','card');card.append(node('span','原创工具包 · 免费','tag'),node('h3',g.title),node('p',g.summary),node('small','版本 '+g.version,'muted'));const link=node('a','查看商品内容预览','muted');link.href='/p/'+encodeURIComponent(g.id);card.append(link);if(!g.claimed){card.append(btn('免费领取',async()=>{if(!d.registered){document.dispatchEvent(new CustomEvent('sf-login-required',{detail:{view:'goods',message:'注册或登录后即可领取资料。'}}));return}await api('goods-claim',{id:g.id});await refresh();msg('领取成功')},'primary'))}else{card.append(btn('下载使用指南 (.md)',()=>file(g.id,'md',g.version),'primary'),btn('下载行动表格 (.csv)',()=>file(g.id,'csv',g.version)),btn(g.helpful===1?'有帮助 ✓':'有帮助',async()=>{await api('goods-feedback',{id:g.id,version:g.version,helpful:true});await refresh()}),btn(g.helpful===0?'需要改进 ✓':'需要改进',async()=>{await api('goods-feedback',{id:g.id,version:g.version,helpful:false});await refresh()}));card.append(btn('查看可下载历史版本',async()=>{const v=await api('goods-versions',{id:g.id});const versions=node('div','','panel');for(const item of v.versions){versions.append(node('p','版本 '+item.version),btn('指南 v'+item.version,()=>file(g.id,'md',item.version)),btn('表格 v'+item.version,()=>file(g.id,'csv',item.version)))}card.append(versions)}))}list.append(card)}
 if(!list.childElementCount)list.append(node('p','原创资料正在生产与审核中，欢迎提交你的工具需求。','muted'))}
$('goodsRefresh').onclick=()=>run(refresh);
document.addEventListener('sf-account-change',e=>{epoch++;render(e.detail)});
})();
