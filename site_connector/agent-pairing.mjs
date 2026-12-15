// SERVER ONLY: reference adapter for the existing private WAIKUAI Site.
// The host must authenticate the owner before each call; provide private durable
// storage with serialized updates and encryption/access controls. Never expose
// this module or its token accessor as an MCP tool or client-side bundle.
const origin='https://aiwaik.cn';
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async token=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
const tokenOK=t=>typeof t==='string'&&/^wk_agent_v1_[a-f0-9]{64}$/.test(t);
export function createPairing({storage,assertOwner,fetcher=fetch,clock=Date.now}){
 // storage.get()/set() must be owner-isolated, private, durable; call under host-provided lock.
 if(!storage||typeof storage.get!=='function'||typeof storage.set!=='function'||typeof assertOwner!=='function')throw Error('private owner storage required');
 async function status(token){
  if(!tokenOK(token))return false;
  let r;try{r=await fetcher(origin+'/api/research/agent-status',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',redirect:'error'})}catch{throw Error('外快授权状态暂不可用')}
  if(r.status===401)return false;
  if(!r.ok)throw Error('外快授权状态暂不可用');
  const d=await r.json();
  if(d.state!=='active'||d.scope!=='content-ingest-only'||d.pairing_revision!==1)throw Error('外快授权响应无效');
  return true;
 }
 async function link(token){const fingerprint=await digest(token);return {state:'approval-required',fingerprint,authorization_url:origin+'/admin/agent-credentials#pair='+fingerprint}}
 return {
  async begin(){await assertOwner();const old=await storage.get();if(tokenOK(old?.token)){if(await status(old.token)){if(old.pending_until!==0)await storage.set({...old,pending_until:0});return {state:'connected'}};if(old.pending_until>clock())return link(old.token)}
   const token='wk_agent_v1_'+hex(crypto.getRandomValues(new Uint8Array(32)));
   await storage.set({token,pending_until:clock()+10*60*1000});
   return link(token);
  },
  async check(){await assertOwner();const old=await storage.get();const active=await status(old?.token);if(active&&old.pending_until!==0)await storage.set({...old,pending_until:0});return {state:active?'connected':'authorization-required'}},
  async tokenForServer(){await assertOwner();const old=await storage.get();if(!await status(old?.token))throw Error('外快尚未授权，请先完成配对');if(old.pending_until!==0)await storage.set({...old,pending_until:0});return old.token}
 };
}
