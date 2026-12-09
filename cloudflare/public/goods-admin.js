'use strict';
(()=>{
const $=id=>document.getElementById(id),msg=s=>$('factoryMsg').textContent=s;
const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
let busy=false,draftId;
async function api(path='',d){const r=await fetch('/api/admin/goods'+path,d===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}),j=await r.json();if(!r.ok)throw Error(j.error||'操作失败');return j}
async function run(fn){if(busy)return;busy=true;try{msg('');await fn()}catch(e){msg(e.message)}finally{busy=false}}
async function refresh(){const d=await api();$('factoryRuns').replaceChildren(...d.runs.map(r=>node('p',r.day+' · '+r.status+' · '+r.detail,'muted')));const list=$('factoryGoods');list.replaceChildren();
for(const g of d.goods){const card=node('article','','panel');card.append(node('h3',g.title),node('p',g.basis+' · v'+g.version+' · '+({draft:'待审核',published:'已发布',withdrawn:'已停止新领取'}[g.state]||g.state)),node('p','领取 '+g.claims+' · 有帮助 '+g.helpful_yes+' · 需改进 '+g.helpful_no,'muted'));
if(g.pdf_attachment){card.append(node('p','PDF 附件：'+g.pdf_attachment.title+' · '+g.pdf_attachment.license+' · '+g.pdf_attachment.state));const a=node('a','查看文件级审核');a.href='#fileLibrary';card.append(a)}
if(g.skill_evidence){const sources=node('details','');sources.append(node('summary','Skill 挖掘证据 · '+g.skill_evidence.day));for(const raw of g.skill_evidence.sources){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)continue;const p=node('p',''),a=node('a',u.href);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';p.append(a);sources.append(p)}catch{}}card.append(sources)}
const drive=node('details','');drive.append(node('summary','网盘交付管理'));
const names={quark:'夸克网盘',baidu:'百度网盘',uc:'UC 网盘'};
for(const x of g.drive_links||[]){const row=node('p',names[x.provider]+' · '+(x.revoked?'停止发放':x.valid_until*1000<=Date.now()?'已过期':'有效至 '+new Date(x.valid_until*1000).toLocaleString('zh-CN')));if(!x.revoked){const stop=node('button','停止发放','secondary');stop.type='button';stop.onclick=()=>run(async()=>{if(!window.confirm('停止本站发放后，还需在原网盘撤销分享。确认？'))return;await api('/drive-revoke',{id:g.id,version:g.version,provider:x.provider,confirm:true});await refresh();msg('已停止本站发放，原网盘需另行撤销。')});row.append(stop)}drive.append(row)}
if(['draft','published'].includes(g.state)){
 const form=node('form',''),provider=document.createElement('select');provider.name='provider';for(const [key,label] of Object.entries(names))provider.append(new Option(label,key));form.append(provider);
 for(const [key,label,type] of [['url','官方网盘分享链接（不含查询参数）','url'],['code','提取码（可空）','text'],['sha256','已实际下载核对的文件或 ZIP SHA-256','text'],['until','链接有效截止（不得超过七日复核周期）','datetime-local'],['note','实际下载读回、文件清单及授权核验依据','text']]){const l=node('label',label),x=document.createElement(key==='note'?'textarea':'input');if(key!=='note')x.type=type;x.name=key;x.required=key!=='code';x.maxLength=key==='note'?1000:500;l.append(x);form.append(l)}
 for(const [key,label] of [['rights_checked','已核实每项文件的再分发权'],['readback_checked','已从网盘实际下载并核对文件哈希'],['share_checked','已独立核实分享范围、提取码及有效期']]){const l=node('label','','check'),x=document.createElement('input');x.name=key;x.type='checkbox';x.required=true;l.append(x,document.createTextNode(label));form.append(l)}
 form.append(node('button','保存已核验网盘链接','primary'));form.onsubmit=e=>{e.preventDefault();run(async()=>{const v=form.elements;await api('/drive-link',{id:g.id,version:g.version,provider:v.provider.value,url:v.url.value.trim(),code:v.code.value.trim(),sha256:v.sha256.value.trim(),valid_until:Math.floor(new Date(v.until.value).getTime()/1000),note:v.note.value,rights_checked:v.rights_checked.checked,readback_checked:v.readback_checked.checked,share_checked:v.share_checked.checked});await refresh();msg('已记录核验链接；待审商品仍需审核发布。')})};drive.append(form)
}
card.append(drive);
const details=node('details','');details.append(node('summary','查看完整商品内容'),node('p',g.kit.summary));for(const s of g.kit.sections)details.append(node('h4',s.heading),node('p',s.body));details.append(node('p',g.kit.limitations));const pre=node('pre',JSON.stringify(g.kit.rows,null,2));pre.style.whiteSpace='pre-wrap';details.append(pre);card.append(details);
if(g.state==='draft'){const edit=node('details','');edit.append(node('summary','修改交付物结构'));const t=node('textarea','');t.value=JSON.stringify(g.kit,null,2);t.rows=12;const save=node('button','保存草稿修订','secondary');save.type='button';save.onclick=()=>run(async()=>{await api('/revise',{id:g.id,version:g.version,kit:JSON.parse(t.value)});await refresh();msg('已保存新草稿版本')});edit.append(t,save);card.append(edit)}
if(g.state==='draft'||g.state==='withdrawn'){
const form=node('form','');for(const [k,label] of [['original','原创与授权'],['quality','实际指南与表格质量'],['claims','事实说明及限制'],['platform','发布合规']]){const l=node('label','','check'),c=document.createElement('input');c.type='checkbox';c.name=k;c.required=true;l.append(c,document.createTextNode(label));form.append(l)}form.append(node('button','审核并发布','primary'));form.onsubmit=e=>{e.preventDefault();run(async()=>{const data={id:g.id,version:g.version};for(const k of ['original','quality','claims','platform'])data[k]=form.elements[k].checked;const r=await api('/publish',data);if(!r.ok)throw Error('状态已变化');await refresh();msg('已发布，用户可领取')})};card.append(form)}
if(g.state==='published'){
 const stop=node('form',''),label=node('label','','check'),confirm=document.createElement('input');
 confirm.type='checkbox';confirm.required=true;label.append(confirm,document.createTextNode('停止新领取，已领取用户仍可访问已领取资料'));
 stop.append(label,node('button','停止新领取','secondary'));
 stop.onsubmit=e=>{e.preventDefault();run(async()=>{await api('/withdraw',{id:g.id,version:g.version,confirm:confirm.checked});await refresh();msg('已停止新领取')})};
 card.append(stop);
}
list.append(card)}
if(!list.childElementCount)list.append(node('p','暂无待审商品。需先有重复需求，运行每日经营循环。','muted'))}
$('factoryCreate').onsubmit=e=>{
 e.preventDefault();
 const form=e.currentTarget;
 run(async()=>{
  const fields=new FormData(form),sections=String(fields.get('steps')).split(/\r?\n/).filter(line=>line.trim()).map(line=>{
   const split=line.indexOf('｜');
   if(split<1)throw Error('每行使用「阶段｜行动说明」格式');
   return {heading:line.slice(0,split).trim(),body:line.slice(split+1).trim()};
  });
  const kit={title:String(fields.get('title')).trim(),summary:String(fields.get('summary')).trim(),limitations:String(fields.get('limitations')).trim(),sections,rows:sections.map(({heading,body})=>[heading,body,'待完成',''])};
  draftId??=crypto.randomUUID();
  await api('/draft',{id:draftId,kit});
  draftId=null;
  form.reset();
  await refresh();
  msg('已保存待审草稿，可预览指南和表格后发布');
 });
};
$('factoryRefresh').onclick=()=>run(refresh);document.addEventListener('sf-cycle-done',()=>run(refresh));run(refresh);
})();
