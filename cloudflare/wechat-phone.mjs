// Phone verification uses a separate one-time code from wx.login. Only the
// verification time and last four digits are retained for this profile feature.
const ACCESS_TOKEN='https://api.weixin.qq.com/cgi-bin/stable_token';
const USER_PHONE='https://api.weixin.qq.com/wxa/business/getuserphonenumber';
const cache=new WeakMap();
export const validPhoneCode=code=>typeof code==='string'&&/^[A-Za-z0-9_-]{8,256}$/.test(code);

async function post(fetcher,url,data){
 try{
  const response=await fetcher(url,{
   method:'POST',body:JSON.stringify(data),redirect:'manual',
   signal:AbortSignal.timeout(9000),headers:{Accept:'application/json','Content-Type':'application/json'}
  });
  if(response.status===429)return {errcode:45011};
  if(!response.ok)return null;
  const body=await response.text();
  return body.length<=8192?JSON.parse(body):null;
 }catch{
  // Never report transport exceptions that could contain a provider URL or token.
  return null;
 }
}
async function accessToken(fetcher,appid,secret){
 const t=Date.now();
 const saved=cache.get(fetcher);
 if(saved?.appid===appid&&saved.secret===secret&&saved.expires>t)return saved.token;
 const result=await post(fetcher,ACCESS_TOKEN,{appid,secret,grant_type:'client_credential',force_refresh:false});
 if(typeof result?.access_token!=='string'||!/^[A-Za-z0-9_-]{16,2048}$/.test(result.access_token)||
    !Number.isSafeInteger(result.expires_in)||result.expires_in<1||result.expires_in>7200)return null;
 cache.set(fetcher,{appid,secret,token:result.access_token,expires:t+Math.max(0,result.expires_in-60)*1000});
 return result.access_token;
}

export async function verifyWechatPhone(fetcher,{appid,secret},code){
 const token=await accessToken(fetcher,appid,secret);
 if(!token)return {failure:'unavailable'};
 const url=new URL(USER_PHONE);
 url.searchParams.set('access_token',token);
 const reply=await post(fetcher,url.href,{code});
 const err=reply?.errcode;
 if([40029,40163,41008,40226].includes(err))return {failure:'credential'};
 if([40001,40014,42001].includes(err)){
  if(cache.get(fetcher)?.token===token)cache.delete(fetcher);
  // The user can request a fresh code. Do not silently resubmit a counted call.
  return {failure:'unavailable'};
 }
 if([45009,45011].includes(err))return {failure:'rate'};
 const phone=reply?.phone_info;
 if(err!==0||phone?.watermark?.appid!==appid||typeof phone.purePhoneNumber!=='string'||
    !/^[0-9]{4,15}$/.test(phone.purePhoneNumber))return {failure:'unavailable'};
 return {last4:phone.purePhoneNumber.slice(-4)};
}
