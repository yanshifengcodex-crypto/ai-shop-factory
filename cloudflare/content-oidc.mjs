// Only the designated GitHub-hosted main workflow may ingest draft manifests.
// A GitHub OIDC JWT is not accepted by any other research or admin endpoint.
const ISSUER='https://token.actions.githubusercontent.com';
export const AUDIENCE='https://ai-shop-factory.yanshifengcodex.workers.dev/api/research/content-sync';
const REPO='yanshifengcodex-crypto/ai-shop-factory';
const WORKFLOW=REPO+'/.github/workflows/sidedo-content-sync.yml@refs/heads/main';
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const decode=s=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(s)));
const integer=v=>Number.isSafeInteger(v);
let cached=null;
async function keys(fetcher,now){
 if(cached&&cached.fetcher===fetcher&&cached.until>now)return cached.keys;
 const r=await fetcher(ISSUER+'/.well-known/jwks',{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Accept:'application/json'}});
 if(!r.ok||Number(r.headers.get('Content-Length')||0)>65536)throw Error('issuer unavailable');
 const body=await r.text();if(body.length>65536)throw Error('issuer response too large');
 const j=JSON.parse(body);if(!Array.isArray(j.keys)||j.keys.length>40)throw Error('issuer keys invalid');
 cached={fetcher,until:now+300,keys:j.keys};return j.keys;
}
export async function contentOIDC(req,fetcher=fetch,now=Math.floor(Date.now()/1000)){
 try{
  const auth=req.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer ')||auth.length>8192)return false;
  const parts=auth.slice(7).split('.');
  if(parts.length!==3||parts.some(x=>!x||!/^[A-Za-z0-9_-]+$/.test(x)))return false;
  const [h,p,s]=parts,header=decode(h),claims=decode(p);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid||header.kid.length>200||header.crit||header.jku||header.jwk||header.x5u)return false;
  if(claims.iss!==ISSUER||claims.aud!==AUDIENCE||claims.repository!==REPO||claims.repository_id!=='1485292968'||claims.repository_owner_id!=='362168734'||claims.ref!=='refs/heads/main'||claims.workflow_ref!==WORKFLOW||claims.runner_environment!=='github-hosted'||!['push','schedule','workflow_dispatch'].includes(claims.event_name))return false;
  if(!integer(claims.iat)||!integer(claims.nbf)||!integer(claims.exp)||claims.iat>now+30||claims.nbf>now+30||claims.exp<=now||claims.exp<=claims.iat||claims.exp-claims.iat>600||claims.iat<now-600)return false;
  if(typeof claims.jti!=='string'||!claims.jti||typeof claims.sub!=='string'||!claims.sub)return false;
  const matches=(await keys(fetcher,now)).filter(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
  if(matches.length!==1)return false;
  const key=await crypto.subtle.importKey('jwk',matches[0],{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),new TextEncoder().encode(h+'.'+p));
 }catch{return false}
}
