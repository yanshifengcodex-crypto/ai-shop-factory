// Separate, exact GitHub-hosted main workflow identities for draft ingestion and low-risk AI publication.
// No token is interchangeable across the two audiences or accepted by admin/general review endpoints.
const ISSUER='https://token.actions.githubusercontent.com';
export const AUDIENCE='https://ai-shop-factory.yanshifengcodex.workers.dev/api/research/content-sync';
const REPO='yanshifengcodex-crypto/ai-shop-factory';
const WORKFLOW=REPO+'/.github/workflows/sidedo-content-sync.yml@refs/heads/main';
export const PUBLICATION_AUDIENCE='https://ai-shop-factory.yanshifengcodex.workers.dev/api/review/experience/auto';
const PUBLICATION_WORKFLOW=REPO+'/.github/workflows/sidedo-reviewed-release.yml@refs/heads/main';
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const decode=s=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(s)));
const integer=v=>Number.isSafeInteger(v);
let cached=null;
async function keys(fetcher,now,refresh=false){
 if(!refresh&&cached&&cached.fetcher===fetcher&&cached.until>now)return cached.keys;
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 let r;try{
  // Only follow one canonical trailing-slash redirect on the fixed HTTPS issuer.
  // Never trust a token-supplied URL, a different path, host, query, or scheme.
  const endpoint=ISSUER+'/.well-known/jwks';
  const options={redirect:'manual',signal:controller.signal,headers:{Accept:'application/json'}};
  r=await fetcher(endpoint,options);
  if([301,302,307,308].includes(r.status)){
   const location=r.headers.get('Location');
   let target;try{target=location?new URL(location,endpoint).href:''}catch{target=''}
   if(target!==endpoint+'/')throw Error('jwks-redirect-target-disallowed');
   r=await fetcher(target,options);
   if(r.status>=300&&r.status<400)throw Error('jwks-redirect-loop');
  }
 }catch(e){const msg=String(e?.message||'');if(['jwks-redirect-target-disallowed','jwks-redirect-loop'].includes(msg))throw e;const kind=/dns|resolve/i.test(msg)?'dns':/tls|ssl|certificate/i.test(msg)?'tls':/subrequest|limit/i.test(msg)?'limit':/redirect/i.test(msg)?'redirect':/network connection lost|connection reset/i.test(msg)?'connection':/fetch|network/i.test(msg)?'fetch':'other';throw Error(e?.name==='AbortError'?'jwks-timeout':'jwks-transport-'+kind)}finally{clearTimeout(timer)}
 if(!r.ok)throw Error('jwks-http-'+r.status);
 if(Number(r.headers.get('Content-Length')||0)>65536)throw Error('jwks-size');
 const body=await r.text();if(body.length>65536)throw Error('issuer response too large');
 const j=JSON.parse(body);if(!Array.isArray(j.keys)||j.keys.length>40)throw Error('issuer keys invalid');
 cached={fetcher,until:now+300,keys:j.keys};return j.keys;
}
async function scopedOIDC(req,fetcher,now,diagnose,audience,workflow){
 let stage='parse';
 const fail=code=>{diagnose(code);return false};
 try{
  const auth=req.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer ')||auth.length>8192)return fail('missing-or-size');
  const parts=auth.slice(7).split('.');
  if(parts.length!==3||parts.some(x=>!x||!/^[A-Za-z0-9_-]+$/.test(x)))return fail('format');
  const [h,p,s]=parts,header=decode(h),claims=decode(p);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid||header.kid.length>200||header.crit||header.jku||header.jwk||header.x5u)return fail('header');
  if(claims.iss!==ISSUER||claims.aud!==audience||claims.repository!==REPO||claims.repository_id!=='1485292968'||claims.repository_owner_id!=='362168734'||claims.ref!=='refs/heads/main'||claims.workflow_ref!==workflow||claims.runner_environment!=='github-hosted'||!['push','schedule','workflow_dispatch'].includes(claims.event_name))return fail('claims');
  if(!integer(claims.iat)||!integer(claims.nbf)||!integer(claims.exp)||claims.iat>now+30||claims.nbf>now+30||claims.exp<=now||claims.exp<=claims.iat||claims.exp-claims.iat>600||claims.iat<now-600)return fail('lifetime');
  if(typeof claims.jti!=='string'||!claims.jti||typeof claims.sub!=='string'||!claims.sub)return fail('subject');
  stage='jwks';
  const matching=rows=>rows.filter(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
  let matches=matching(await keys(fetcher,now));
  if(!matches.length)matches=matching(await keys(fetcher,now,true));
  if(matches.length!==1)return fail('key-not-found');
  stage='key-import';
  // Import only the RSA public parameters; issuer certificate metadata is not needed by WebCrypto.
  const {n,e}=matches[0];
  const key=await crypto.subtle.importKey('jwk',{kty:'RSA',n,e,alg:'RS256',ext:true,key_ops:['verify']},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  stage='signature';
  const ok=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),new TextEncoder().encode(h+'.'+p));
  return ok||fail('signature-invalid');
 }catch(e){if(stage==='jwks'&&/^jwks-(?:timeout|transport(?:-(?:dns|tls|limit|redirect|connection|fetch|other))?|redirect-target-disallowed|redirect-loop|size|http-[1-5][0-9]{2})$/.test(e?.message||''))return fail(e.message);return fail(stage+'-error')}
}

export async function contentOIDC(req,fetcher=fetch,now=Math.floor(Date.now()/1000),diagnose=()=>{}){return scopedOIDC(req,fetcher,now,diagnose,AUDIENCE,WORKFLOW)}
export async function autonomousPublicationOIDC(req,fetcher=fetch,now=Math.floor(Date.now()/1000),diagnose=()=>{}){if(req.method!=='POST'||new URL(req.url).pathname!=='/api/review/experience/auto')return false;return scopedOIDC(req,fetcher,now,diagnose,PUBLICATION_AUDIENCE,PUBLICATION_WORKFLOW)}
