'use strict';
(()=>{
 const form=document.getElementById('emailCheck'),message=document.getElementById('emailCheckStatus');
 if(!form||!message)return;
 const buttons=[...form.querySelectorAll('[data-op]')],field=name=>form.elements.namedItem(name);
 let busy=false;
 const show=text=>{message.textContent=text};
 function problem(text,input){show(text);input?.focus()}
 form.addEventListener('submit',e=>e.preventDefault());
 async function execute(op){
  if(busy)return;
  const email=field('email'),consent=field('agree'),pw=field('password'),otp=field('code'),nick=field('nickname');
  if(!email.value.trim()||!email.validity.valid)return problem('请先填写有效的测试邮箱地址。',email);
  if(!consent.checked)return problem('请先勾选「我控制此测试邮箱」。',consent);
  const data={email:email.value.trim()};
  if(op==='email-register'){
   if(!nick.value.trim())return problem('请填写测试昵称。',nick);
   Object.assign(data,{nickname:nick.value.trim(),agree:true});
  }
  if(['email-register','email-login','email-reset','delete-account'].includes(op)){
   if(pw.value.length<12||pw.value.length>128)return problem('请输入12至128位测试密码。不是邮箱授权码。',pw);
   data.password=pw.value;
  }
  if(['email-verify','email-reset'].includes(op)){
   if(!/^[0-9]{6,10}$/.test(otp.value.trim()))return problem('请输入邮件中的6 至 10 位数字验证码。',otp);
   data.code=otp.value.trim();
  }
  if(op==='delete-account'){
   const confirmation=field('deleteConfirmation');
   if(confirmation.value!=='DELETE')return problem('请输入 DELETE 确认永久注销当前邮箱测试账号。',confirmation);
   data.confirm='DELETE';
  }
  busy=true;buttons.forEach(x=>x.disabled=true);form.setAttribute('aria-busy','true');
  show('正在向认证服务提交请求，请勿重复点击…');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const r=await fetch('/api/admin/email-check/'+op,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(data),signal:controller.signal});
   let result;try{result=await r.json()}catch{show('HTTP '+r.status+' · 服务响应不是预期的 JSON，请刷新后重新登录运营后台。');return}
   if(!r.ok){show('HTTP '+r.status+' · '+(result.error||'请求失败')+(result.provider_code?'（认证服务代码：'+result.provider_code+'）':''));return}
   const success=op==='email-verify'?'邮箱验证码已验证。':op==='email-login'?'密码登录成功。':op==='email-reset'?'密码已更新，请使用新密码登录。':op==='delete-account'?(result.completed?'测试账号已注销。':'测试账号已停用，清理仍在处理。'):'操作成功';
   show('HTTP '+r.status+' · '+(result.accepted?'发送请求已被服务接受，请检查收件箱和垃圾邮件；尚未确认投递。':success));
   if(op==='delete-account'){field('deleteConfirmation').value='';pw.value=''}
   if(data.code)otp.value='';
   if(op==='email-login'||op==='email-reset')pw.value='';
  }catch(e){show(e.name==='AbortError'?'30秒未收到响应，请先检查邮箱和日志，不要连续重复发送。':'网络请求失败，请检查网络或重新登录后台。')}
  finally{clearTimeout(timer);busy=false;buttons.forEach(x=>x.disabled=false);form.removeAttribute('aria-busy')}
 }
 for(const button of buttons)button.addEventListener('click',()=>execute(button.dataset.op).catch(()=>show('页面操作异常，请重新加载后重试。')));
 buttons.forEach(x=>x.disabled=false);show('准备就绪。填写测试邮箱、至少12位密码并勾选同意，然后点击注册并发验证码。');
})();
