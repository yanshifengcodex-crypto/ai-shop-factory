'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('bindingStatus');let busy=false;
async function api(op,data){const r=await fetch('/api/wechat/'+op,{method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});const d=await r.json();if(!r.ok)throw Error(d.error||'请求失败');return d}
async function refresh(){ $('bindingForm').hidden=$('unlinkForm').hidden=true;try{const s=await api('status');if(!s.enabled){status.textContent='微信绑定功能暂未开放，网站账号仍可正常使用。';return}$('wechatWebLogin').hidden=s.web_login!==true;const d=await api('binding');$('wechatWebLogin').hidden=true;status.textContent=d.linked?'当前邮箱账户已绑定微信。':'当前邮箱账户尚未绑定微信。';$('bindingForm').hidden=d.linked;$('unlinkForm').hidden=!d.linked}catch(e){status.textContent=e.message}}
async function submit(e,op,d){e.preventDefault();if(busy)return;busy=true;const button=e.currentTarget.querySelector('button');button.disabled=true;try{await api(op,d);$('pairCode').value='';$('bindingConsent').checked=$('unlinkConsent').checked=false;await refresh()}catch(e){status.textContent=e.message}finally{button.disabled=false;busy=false}}
$('bindingForm').addEventListener('submit',e=>submit(e,'approve',{code:$('pairCode').value.trim(),confirm:$('bindingConsent').checked}));$('unlinkForm').addEventListener('submit',e=>submit(e,'unlink',{confirm:$('unlinkConsent').checked}));async function webAction(start){
 if(busy)return;
 busy=true;
 const button=$(start?'webStart':'webComplete');
 const notice=$('webLoginStatus');
 button.disabled=true;
 try{
  const result=await api(start?'web-start':'web-complete',{});
  if(!start){location.assign('/account');return}
  $('webLoginCode').textContent='登录码 '+result.code.toUpperCase()+'（5 分钟有效）';
  $('webLoginCode').hidden=$('webComplete').hidden=false;
  notice.textContent='请在小程序「我的」确认，再回到此页继续。';
 }catch(error){notice.textContent=error.message}
 finally{button.disabled=false;busy=false}
}
$('webStart').addEventListener('click',()=>webAction(true));
$('webComplete').addEventListener('click',()=>webAction(false));
refresh()})();
