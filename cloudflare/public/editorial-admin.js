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
