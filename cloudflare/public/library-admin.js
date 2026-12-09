'use strict';
(()=>{
 const $=id=>document.getElementById(id),msg=$('libraryMsg');let rows=[],attachments=[];
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 async function api(path='',data){const r=await fetch('/api/admin/library'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||'资料操作失败');return j}
 const states={'awaiting-file':'仅登记清单 · 等待文件','stored-review':'实际入库 · 待审核','delivery-review-passed':'文件级核验通过','delivery-revoked':'授权已撤回 · 禁止用户下载'};
 function render(){const query=$('librarySearch').value.trim().toLowerCase();const shown=rows.filter(x=>[x.title,x.authors,x.category,x.license].join(' ').toLowerCase().includes(query));$('libraryRows').replaceChildren(...(shown.length?shown.map(row=>{
  const card=node('div');card.className='editorial-row';card.append(node('h3',row.title),node('p',states[row.state]+' · '+row.pages+' 页 · '+(row.bytes/1048576).toFixed(2)+' MiB'),node('p',row.authors+' · '+row.category),node('p','许可线索：'+row.license),node('p','SHA-256：'+row.sha256));
  for(const [url,label] of [[row.source,'出版社原始入口'],[row.license_url,'许可条款']]){try{const u=new URL(url);if(u.protocol==='https:'){const a=node('a',label+' ↗');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';card.append(a)}}catch{}}
  if(row.stored){const a=node('a','下载私有原件');a.href='/api/admin/library/file/'+row.sha256;a.className='secondary';card.append(a)}
  if(row.state==='stored-review'){
   const f=node('form');for(const [name,label] of [['rights_checked','已核对文件级商业再分发权与全部例外'],['quality_checked','已核对实际内容和质量'],['attribution_checked','已核对署名与许可通知']]){const l=node('label');l.className='check';const c=node('input');c.type='checkbox';c.required=true;c.name=name;l.append(c,document.createTextNode(label));f.append(l)}
   const l=node('label','具体核验依据');const t=node('textarea');t.name='note';t.required=true;t.minLength=20;t.maxLength=1000;l.append(t);f.append(l);const b=node('button','完成交付前审核');b.className='primary';f.append(b);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await api('/review',{sha256:row.sha256,note:t.value,...Object.fromEntries(['rights_checked','quality_checked','attribution_checked'].map(k=>[k,f.elements[k].checked]))});await load();msg.textContent='已记录人工审核，未对外发布。'}catch(err){msg.textContent=err.message;b.disabled=false}};card.append(f);
  }
  for(const a of attachments.filter(x=>x.sha256===row.sha256))card.append(node('p','绑定商品 '+a.gid+' · 版本 v'+a.version+' · '+(row.state==='delivery-revoked'?'交付已撤回':'商品审核后可交付')));
  if(row.state==='delivery-review-passed'){
   const f=node('form'),select=node('select'),l=node('label','选择待审商品（必须有对应原创导读）');select.required=true;select.append(new Option('先加载待审商品',''));l.append(select);f.append(l);
   const loadGoods=node('button','加载待审商品');loadGoods.type='button';loadGoods.className='secondary';loadGoods.onclick=async()=>{loadGoods.disabled=true;try{const r=await fetch('/api/admin/goods'),d=await r.json();if(!r.ok)throw Error(d.error||'商品读取失败');select.replaceChildren(new Option('选择待审版本',''));for(const g of d.goods.filter(g=>g.state==='draft'&&!g.pdf_attachment))select.append(new Option(g.title+' · v'+g.version,g.id+':'+g.version));if(select.options.length===1)msg.textContent='请先在生产流水线创建与此文件相关的原创导读草稿。'}catch(e){msg.textContent=e.message}finally{loadGoods.disabled=false}};
   f.append(loadGoods);
   const attribution=node('textarea');attribution.required=true;attribution.minLength=12;attribution.maxLength=1000;const al=node('label','公开署名与许可说明');al.append(attribution);f.append(al);
   const note=node('textarea');note.required=true;note.minLength=20;note.maxLength=1000;const nl=node('label','核对商品用途与文件级再分发权的依据');nl.append(note);f.append(nl);
   const confirm=node('input');confirm.type='checkbox';confirm.required=true;const cl=node('label');cl.className='check';cl.append(confirm,document.createTextNode('已核对文件可在该商品中向用户交付；不包括未获许可的内容'));f.append(cl);
   const attach=node('button','绑定 PDF 至待审商品');attach.className='primary';f.append(attach);
   f.onsubmit=async e=>{e.preventDefault();attach.disabled=true;try{const [gid,version]=select.value.split(':');await api('/attach',{sha256:row.sha256,gid,version:Number(version),attribution:attribution.value,note:note.value,confirm:confirm.checked});await load();$('factoryRefresh').click();msg.textContent='PDF 已绑定待审版本，尚未对外发布。'}catch(err){msg.textContent=err.message}finally{attach.disabled=false}};card.append(f);
   const stop=node('form'),reason=node('textarea');reason.required=true;reason.minLength=20;reason.maxLength=1000;const rl=node('label','授权撤回依据');rl.append(reason);const yes=node('input');yes.type='checkbox';yes.required=true;const yl=node('label');yl.className='check';yl.append(yes,document.createTextNode('确认禁止所有已绑定版本的新 PDF 下载，包括历史领取用户'));const revoke=node('button','撤回 PDF 交付');revoke.className='secondary';stop.append(rl,yl,revoke);stop.onsubmit=async e=>{e.preventDefault();revoke.disabled=true;try{await api('/revoke',{sha256:row.sha256,note:reason.value,confirm:yes.checked});await load();$('factoryRefresh').click();msg.textContent='已撤回所有绑定版本的 PDF 下载权限；已经下载到本地的文件无法收回。'}catch(err){msg.textContent=err.message}finally{revoke.disabled=false}};card.append(stop);
  }
  if(row.rights_note)card.append(node('p','审核依据：'+row.rights_note));return card;
 }):[node('p',query?'没有匹配文件':'暂无文件；可导入真实收集清单。')]))}
 async function load(){try{const d=await api();rows=d.items;attachments=d.attachments||[];$('opsPendingFiles').textContent=rows.filter(x=>x.state==='stored-review').length;$('libraryStatus').textContent='清单 '+rows.length+' · 已入库 '+rows.filter(x=>x.stored).length+' · 已人工核验 '+rows.filter(x=>x.state==='delivery-review-passed').length+' · 存储 '+(d.storage==='configured'?'已配置':'未配置');render()}catch(e){$('opsPendingFiles').textContent='—';$('libraryStatus').textContent='文件库读取失败';msg.textContent=e.message}}
 async function pullStatus(){const r=await fetch('/api/editorial/pdf-status',{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'状态读取失败');$('libraryPullStatus').textContent=(d.enabled?'收集试点已启用':'收集试点未启用')+' · '+d.title+' · '+d.pages+' 页 · '+(states[d.file_state]||d.file_state)+' · '+(d.runs[0]?.state||'暂无实际执行回执')}
 $('libraryPullApproved').onclick=async()=>{const b=$('libraryPullApproved');b.disabled=true;$('libraryPullStatus').textContent='正在收集固定原件，未完成前不计入实际库存……';try{const d=await api('/pull-approved',{confirm:true});await load();await pullStatus();msg.textContent='收集回执：'+d.state}catch(e){$('libraryPullStatus').textContent='收集失败：'+e.message}finally{b.disabled=false}};
 pullStatus().catch(e=>$('libraryPullStatus').textContent=e.message);
 $('libraryRefresh').onclick=load;$('librarySearch').oninput=render;
 function bindFileForm(id,pending,submitFile){
  const form=$(id),button=form.querySelector('button');
  const status=node('p');
  status.setAttribute('role','status');
  form.append(status);
  form.noValidate=true;
  form.onsubmit=async e=>{
   e.preventDefault();
   button.disabled=true;
   status.textContent=pending;
   try{
    const result=await submitFile(form.elements.file.files[0]);
    form.reset();
    status.textContent=result;
    await load();
   }catch(err){
    status.textContent=err.message;
   }finally{
    button.disabled=false;
   }
  };
 }
 bindFileForm('libraryImport','正在导入清单…',async file=>{
  if(!file)throw Error('请先选择验收清单 JSON。');
  if(file.size>30000)throw Error('请选择 30 KB 以内的清单。');
  const result=await api('/import',JSON.parse(await file.text()));
  return '新增清单 '+result.imported+' 条。可继续上传清单对应的 PDF。';
 });
 bindFileForm('libraryUpload','正在计算哈希并校验清单…',async file=>{
  if(!file)throw Error('请先选择原始 PDF。');
  if(file.size<1024||file.size>40*1024*1024)throw Error('请选择 1 KiB 至 40 MiB 的 PDF。');
  const bytes=await file.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(!rows.some(x=>x.sha256===hash&&x.bytes===file.size))throw Error('找不到匹配的清单。请先导入此 PDF 对应的 JSON，或刷新文件库后重试。');
  const r=await fetch('/api/admin/library/file/'+hash,{method:'PUT',headers:{'Content-Type':'application/pdf'},body:bytes});
  const j=await r.json();
  if(!r.ok)throw Error(j.error||'上传失败');
  return '原始文件已校验并存入私有库，仍需审核。';
 });
 load();
})();
