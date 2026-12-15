// Session token is memory-only, deliberately distinct from local bookmarks.
const {ORIGIN}=require('./content');let token=null,expiry=0;
const clear=()=>{token=null;expiry=0};
function signed(){if(expiry*1000<=Date.now())clear();return !!token}
function api(op,data=null,auth=false){
 if(!['status','pair','login','me','logout','benefit-personal','benefit-save','web-approve'].includes(op))return Promise.reject(Error('操作无效'));
 if(auth&&!signed())return Promise.reject(Error('请先登录微信账户'));
 return new Promise((resolve,reject)=>wx.request({url:ORIGIN+'/api/wechat/'+op,method:data===null?'GET':'POST',data:data===null?undefined:data,header:{Accept:'application/json',...(data===null?{}:{'Content-Type':'application/json'}),...(auth?{Authorization:'Bearer '+token}:{})},timeout:12000,success:r=>{if(r.statusCode>=200&&r.statusCode<300&&r.data&&typeof r.data==='object')resolve(r.data);else{if(auth&&r.statusCode===401)clear();const e=Error(r.data?.error||'请求未完成');e.state=r.data?.state;e.status=r.statusCode;reject(e)}},fail:()=>reject(Error('网络暂不可用'))}))
}
function code(){return new Promise((resolve,reject)=>wx.login({success:r=>r.code?resolve(r.code):reject(Error('微信未返回登录凭证')),fail:()=>reject(Error('微信登录暂不可用'))}))}
async function authenticate(consent,pair=false){if(consent!==true)throw Error('请先阅读并确认身份处理说明');const status=await api('status');if(status.enabled!==true)throw Error('微信账户服务暂未开放');const r=await api(pair?'pair':'login',{code:await code(),consent:true});if(pair)return r;if(r.state!=='signed-in'||!/^[a-f0-9]{64}$/.test(r.token)||!Number.isSafeInteger(r.expires)||r.expires*1000<=Date.now())throw Error('登录响应异常');token=r.token;expiry=r.expires;return {user:r.user}}
async function logout(){if(!signed())return;try{await api('logout',{},true)}finally{clear()}}
module.exports={api,signed,clear,authenticate,logout};
