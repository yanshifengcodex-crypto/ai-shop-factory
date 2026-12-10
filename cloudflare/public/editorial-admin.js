'use strict';
(()=>{
 const $=id=>document.getElementById(id),msg=$('editorialMsg');
 let editing=null;
 const draft=$('editorialDraft'),draftButton=draft.querySelector('button');
 const resetEdit=()=>{editing=null;draft.reset();draftButton.textContent='保存待审草稿';cancel.hidden=true};
 const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='取消编辑';cancel.hidden=true;cancel.onclick=resetEdit;draft.append(cancel);
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 async function api(path='',data){
  const r=await fetch('/api/admin/editorial'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const j=await r.json();if(!r.ok)throw Error(j.error||'资讯操作失败');return j;
 }
 async function load(){
  try{
   const {items}=await api();const states={draft:'待审核',published:'已发布',withdrawn:'已撤回'};
   const feedback=await api('/feedback').catch(()=>null);
   const summary=feedback?feedback.categories.map(x=>x.category+': '+x.interested+' 位感兴趣 / '+x.voters+' 位反馈').join('；'):'反馈读取失败';
   $('editorialFeedbackStatus').textContent=summary||'暂无注册用户主动反馈；不等于没有需求。';
   $('opsPublishedIntel').textContent=items.filter(x=>x.state==='published').length;$('opsDraftIntel').textContent=items.filter(x=>x.state==='draft').length;
   $('editorialStatus').textContent='待审核 '+items.filter(x=>x.state==='draft').length+' · 已发布 '+items.filter(x=>x.state==='published').length+' · 已撤回 '+items.filter(x=>x.state==='withdrawn').length;
   $('editorialRows').replaceChildren(...(items.length?items.map(row=>{
    const card=node('div');card.className='entry-row editorial-row';
    card.append(node('h3',row.title),node('p',states[row.state]+' · '+row.day+' · '+row.source_label),node('p',row.summary),node('p','验证方法：'+row.action),node('p','风险：'+row.risk));
    try{const u=new URL(row.source);if(u.protocol==='https:'&&!u.username&&!u.password){const a=node('a','阅读原始来源 ↗');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';card.append(a)}}catch{}
    if(row.state==='draft'){
     const edit=node('button','编辑草稿');edit.type='button';edit.className='secondary';edit.onclick=()=>{editing=row.id;for(const key of ['category','day','title','summary','action','risk','source','source_label'])draft.elements[key].value=row[key];draftButton.textContent='保存修改';cancel.hidden=false;draft.closest('details').open=true;draft.scrollIntoView({block:'start'})};card.append(edit);
     const form=node('form');const checks=[['source_checked','已核对原始来源与日期'],['claims_checked','已核对事实、推断和收益证据'],['rights_checked','已核对内容及来源的使用权限'],['quality_checked','已核对摘要、验证方法与风险']];
     for(const [name,label] of checks){const l=node('label');l.className='check';const c=node('input');c.type='checkbox';c.name=name;c.required=true;l.append(c,document.createTextNode(' '+label));form.append(l)}
     const b=node('button','核验并发布');b.className='primary';form.append(b);form.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await api('/publish',{id:row.id,...Object.fromEntries(checks.map(([k])=>[k,form.elements[k].checked]))});await load();msg.textContent='已发布到用户端。'}catch(err){msg.textContent=err.message;b.disabled=false}};card.append(form);
    }else if(row.state==='published'){
     const b=node('button','撤回发布');b.className='secondary';b.onclick=async()=>{if(!confirm('确认撤回这条资讯？'))return;b.disabled=true;try{await api('/withdraw',{id:row.id,confirm:true});await load();msg.textContent='已撤回。'}catch(err){msg.textContent=err.message;b.disabled=false}};card.append(b)
    }
    return card;
   }):[node('p','暂无动态资讯；用户端仍保留首期精选。')]));
  }catch(e){$('opsPublishedIntel').textContent='—';$('opsDraftIntel').textContent='—';$('editorialStatus').textContent='资讯队列读取失败';msg.textContent=e.message}
 }
 $('editorialRefresh').onclick=load;
 $('editorialDraft').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;try{const data=Object.fromEntries(new FormData(f));if(editing)await api('/edit',{...data,id:editing});else await api('/draft',data);resetEdit();await load();msg.textContent='草稿已保存，尚未发布。'}catch(err){msg.textContent=err.message}finally{b.disabled=false}};
 $('editorialImport').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button');b.disabled=true;try{const file=f.elements.file.files[0];if(!file||file.size>30000)throw Error('请选择30KB以内的研究 JSON 文件');await api('/import',JSON.parse(await file.text()));f.reset();await load();msg.textContent='研究候选已导入待审。'}catch(err){msg.textContent=err.message}finally{b.disabled=false}};
 load();
})();

// Unified batch workspace; selection is never automatic, each approval needs explicit evidence.
(()=>{
 const $=id=>document.getElementById(id),root=$('contentBatchRows');if(!root)return;
 const msg=$('contentBatchStatus'),publish=$('contentBatchPublish'),load=$('contentBatchLoad');
 const n=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
 let current=[];
 const check=(text)=>{const l=n('label'),input=n('input');input.type='checkbox';l.append(input,document.createTextNode(' '+text));return {l,input}};
 async function api(path,data){const r=await fetch('/api/admin/content/'+path,data===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||'审核请求失败');return j}
 function update(){const selected=current.filter(x=>x.selected.checked);publish.disabled=selected.length<1||selected.length>15||selected.some(x=>!x.flags.every(f=>f.input.checked)||x.note.value.trim().length<10||!x.missing.every(f=>f.input.checked));publish.textContent='发布 '+selected.length+' 条已逐项核验内容（最多15）'}
 function show(row){
  const c=n('div');c.className='entry-row';const v=row.data,selected=check('选中此条');c.append(n('h3',({editorial:'文章 / 想法',material:'原创资料',benefit:'福利'})[row.kind]+' · '+v.title),selected.l,n('p',v.summary));
  if(row.kind==='editorial')c.append(n('p',v.action),n('p',v.risk),n('p',v.day+' · '+v.source_label));
  if(row.kind==='material'){c.append(n('p','版本 '+v.version+' · '+v.basis));for(const s of v.kit.sections)c.append(n('h4',s.heading),n('p',s.body));for(const r of v.kit.rows)c.append(n('p',r.join(' / ')));c.append(n('p',v.kit.limitations))}
  if(row.kind==='benefit')c.append(n('p',v.conditions),n('p','领取入口：'+v.claim),n('p','期限：'+(v.expires?new Date(v.expires*1000).toISOString():'未注明，以官方为准')));
  for(const url of [...new Set([v.source,...(v.evidence||[])].filter(Boolean))]){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)continue;const a=n('a','原始来源 ↗ '+u.hostname);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';c.append(a,n('p',''))}catch{}}
  const labels=['核对来源与日期','核对事实、需求假设及权益条件','核对原创性、权利与隐私','核对实用性、风险与交付质量'];
  const flags=labels.map(check);for(const f of flags)c.append(f.l);
  const missing=(v.missing||[]).map(s=>({...check('已解决：'+s),value:s}));for(const f of missing)c.append(f.l);
  const label=n('label','此条审核依据（至少10字，不能虚构测试）'),note=n('textarea');note.maxLength=1000;note.rows=3;label.append(note);c.append(label);
  for(const x of [selected,...flags,...missing])x.input.addEventListener('change',update);note.addEventListener('input',update);
  current.push({row,selected:selected.input,flags,missing,note});return c
 }
 async function refresh(){load.disabled=true;publish.disabled=true;try{const d=await api('queue');current=[];root.replaceChildren(...d.items.map(show));msg.textContent='待审 '+d.items.length+' 条（每类最多50）；最近批量审核回执 '+d.receipts.length+' 条。';update()}catch(e){current=[];root.replaceChildren();msg.textContent=e.message}finally{load.disabled=false}}
 load.onclick=refresh;
 $('contentBatchForm').onsubmit=async e=>{e.preventDefault();update();if(publish.disabled)return;
  const items=current.filter(x=>x.selected.checked).map(x=>({kind:x.row.kind,id:x.row.id,snapshot:x.row.snapshot,note:x.note.value,checks:Object.fromEntries(['source','claims','rights','quality'].map((k,i)=>[k,x.flags[i].input.checked])),resolved:x.missing.filter(f=>f.input.checked).map(f=>f.value)}));
  if(!confirm('确认仅发布这 '+items.length+' 条已经逐项审核的具体版本？'))return;
  publish.disabled=true;load.disabled=true;
  try{const r=await api('review',{confirm:true,items});await refresh();msg.textContent='数据库发布 '+r.published+' / '+r.requested+' 条。'+r.results.filter(x=>x.state!=='published').map(x=>x.kind+' '+x.id+'：'+x.state).join('；')+'；请再核对用户端。'}catch(err){msg.textContent=err.message;update()}finally{load.disabled=false}
 };
})();
