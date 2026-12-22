// Only the short-lived external application session is stored in WeChat's app-local storage.
const {ORIGIN}=require('./content');
const operations=['login','me','logout','delete','update-profile','verify-phone','benefit-personal','benefit-save'];
const timeout=12000;
const storageKey='waikuai:account-session';
const tokenShape=/^[a-f0-9]{64}$/;
let token=null,expiry=0,restored=false;
function clear(){
 token=null;
 expiry=0;
 restored=true;
 try{wx.removeStorageSync(storageKey)}catch{/* The in-memory session is already cleared. */}
}
function signed(){
 if(!restored){
  restored=true;
  try{
   const value=wx.getStorageSync(storageKey);
   if(tokenShape.test(value?.token||'')&&Number.isSafeInteger(value.expires)){
    token=value.token;
    expiry=value.expires;
   }
  }catch{/* A restricted storage API still permits in-memory sign-in. */}
 }
 if(token&&expiry*1000<=Date.now())clear();
 return !!token;
}

// Some WeChat runtimes do not invoke success or fail even with the SDK timeout.
function withTimeout(start,message){
 return new Promise((resolve,reject)=>{
  let task,settled=false;
  function complete(callback,value){
   if(settled)return false;
   settled=true;
   clearTimeout(timer);
   callback(value);
   return true;
  }
  const timer=setTimeout(()=>{
   if(complete(reject,Error(message)))task?.abort?.();
  },timeout);
  try{
   task=start(value=>complete(resolve,value),error=>complete(reject,error));
  }catch(error){
   complete(reject,error);
  }
 });
}
function api(op,data=null,auth=false){
 if(!operations.includes(op))return Promise.reject(Error('操作无效'));
 if(auth&&!signed())return Promise.reject(Error('请先登录微信账户'));
 const requestToken=token;
 return withTimeout((resolve,reject)=>wx.request({
  url:ORIGIN+'/api/wechat/'+op,
  method:data===null?'GET':'POST',
  data:data===null?undefined:data,
  header:{Accept:'application/json',...(data===null?{}:{'Content-Type':'application/json'}),...(auth?{Authorization:'Bearer '+requestToken}:{})},
  timeout,
  success:r=>{
   if(r.statusCode>=200&&r.statusCode<300&&r.data&&typeof r.data==='object'){
    resolve(r.data);
    return;
   }
   const error=Error(r.data?.error||'请求未完成');
   error.state=r.data?.state;
   error.status=r.statusCode;
   if(reject(error)&&auth&&!(op==='delete'&&error.state==='credential-rejected')&&r.statusCode===401&&token===requestToken)clear();
  },
  fail:e=>{
   const message=/url not in domain list|合法域名/i.test(String(e?.errMsg||''))
    ?'微信请求域名未配置，暂时无法连接外快。'
    :'暂时无法连接外快，请重试。';
   reject(Error(message));
  }
 }), '连接外快超时，请重试。');
}
function code(){
 return withTimeout((resolve,reject)=>wx.login({
  timeout,
  success:r=>r.code?resolve(r.code):reject(Error('微信未返回登录凭证')),
  fail:()=>reject(Error('微信登录暂不可用'))
 }), '获取微信凭证超时，请重试。');
}
async function exchange(){
 return api('login',{code:await code(),consent:true});
}
async function authenticate(consent){
 if(consent!==true)throw Error('请先阅读并确认身份处理说明');
 let result;
 try{
  result=await exchange();
 }catch(error){
  // Retry only a definitive rejection. A timeout may have consumed the code.
  if(error.state!=='credential-rejected')throw error;
  result=await exchange();
 }
 if(result.state!=='signed-in'||typeof result.user?.id!=='string'||!result.user.id||!tokenShape.test(result.token||'')||!Number.isSafeInteger(result.expires)||result.expires*1000<=Date.now())throw Error('登录响应异常');
 token=result.token;
 expiry=result.expires;
 restored=true;
 try{wx.setStorageSync(storageKey,{token,expires:expiry})}catch{/* Keep the current in-memory session. */}
 return {user:result.user};
}
async function logout(){
 if(!signed())return;
 try{await api('logout',{},true)}finally{clear()}
}
async function deleteAccount(confirm){
 if(confirm!==true)throw Error('请先确认注销账号');
 if(!signed())throw Error('请先登录微信账户');
 const response=await api('delete',{code:await code(),confirm:true},true);
 if(response.ok!==true)throw Error('未能确认账号已注销');
 clear();
}
module.exports={api,signed,clear,authenticate,logout,deleteAccount};
