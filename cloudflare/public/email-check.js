'use strict';
const f=document.getElementById('emailCheck'),status=document.getElementById('emailCheckStatus'),buttons=[...f.querySelectorAll('[data-op]')];
f.addEventListener('submit',e=>e.preventDefault());
for(const b of buttons)b.addEventListener('click',async()=>{
 if(!f.elements.email.reportValidity()||!f.elements.agree.reportValidity())return;
 const op=b.dataset.op,email=f.elements.email.value.trim(),password=f.elements.password.value,code=f.elements.code.value.trim(),nickname=f.elements.nickname.value.trim();
 const data={email};
 if(op==='email-register'){if(password.length<12||!nickname){status.textContent='请输入昵称及至少12位的测试密码。';return}Object.assign(data,{password,nickname,agree:true})}
 if(op==='email-login'||op==='email-reset'){if(password.length<12){status.textContent='请输入至少12位密码。';return}data.password=password}
 if(op==='email-verify'||op==='email-reset'){if(!/^\d{6}$/.test(code)){status.textContent='请输入邮件内的六位验证码。';return}data.code=code}
 buttons.forEach(x=>x.disabled=true);status.textContent='正在执行真实请求…';
 try{const r=await fetch('/api/admin/email-check/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});const result=await r.json();if(!r.ok){status.textContent='HTTP '+r.status+' · '+(result.error||'请求失败');return}
 status.textContent='HTTP '+r.status+' · '+(result.accepted?'服务已接受请求，请实际检查收件箱和垃圾邮件。':op==='email-verify'?'邮箱验证码已验证，平台邮箱会话已创建。':op==='email-login'?'密码登录成功，平台邮箱会话已创建。':op==='email-reset'?'密码已更新，请用新密码重新登录。':'操作成功');if(data.code)f.elements.code.value='';
 }catch{status.textContent='请求超时或网络异常，请先核对服务日志，不要连续重复发送。'}finally{buttons.forEach(x=>x.disabled=false);f.elements.password.value=''}
});
