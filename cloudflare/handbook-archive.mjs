// Fixed upstream archive. No shell, model or user supplied URL in production.
export const ARCHIVE_URL='https://codeload.github.com/XiaomingX/ai-money-maker-handbook/tar.gz/refs/heads/main';
const MAX_COMPRESSED=8*1024*1024, MAX_EXPANDED=32*1024*1024, MAX_FILE=100000;
const decoder=new TextDecoder('utf-8',{fatal:true}), encoder=new TextEncoder();
async function bounded(stream,max){
 if(!stream)throw Error('archive-body-missing');
 const reader=stream.getReader(),chunks=[];let length=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>max)throw Error('archive-size-limit');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const out=new Uint8Array(length);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.byteLength}return out;
}
const field=(bytes,start,end)=>decoder.decode(bytes.subarray(start,end)).split('\0')[0];
const oct=(bytes,start,end)=>{const s=field(bytes,start,end).trim();if(!/^[0-7]+$/.test(s))throw Error('archive-invalid-tar');return parseInt(s,8)};
export async function parseHandbookTar(bytes){
 const files=[],names=new Set();let license='',notice='',root='',p=0,finished=false;
 for(;p+512<=bytes.length;){
  const h=bytes.subarray(p,p+512);if(h.every(x=>x===0)){finished=true;break}
  const checksum=oct(h,148,156);let sum=0;for(let i=0;i<512;i++)sum+=i>=148&&i<156?32:h[i];if(sum!==checksum)throw Error('archive-tar-checksum');
  const name=[field(h,345,500),field(h,0,100)].filter(Boolean).join('/'),size=oct(h,124,136),type=h[156],begin=p+512,end=begin+size;
  if(!Number.isSafeInteger(size)||end>bytes.length)throw Error('archive-truncated');
  p=begin+Math.ceil(size/512)*512;
  const parts=name.split('/');if(parts.some(x=>x==='..'||x==='.')||name.startsWith('/'))throw Error('archive-path');
  if(!parts[0].startsWith('ai-money-maker-handbook-'))continue;
  if(root&&root!==parts[0])throw Error('archive-mixed-root');root=parts[0];
  if(type!==0&&type!==48)continue;
  const rel=parts.slice(1).join('/');
  if(rel==='LICENSE'||rel==='NOTICE'){if(size>50000)throw Error('archive-license-size');const val=decoder.decode(bytes.subarray(begin,end));if(rel==='LICENSE')license=val;else notice=val;continue}
  const m=/^程序员的副业赚钱宝典\/(ch[0-9]{4,6}\.md)$/.exec(rel);
  if(!m)continue;
  if(size>MAX_FILE||names.has(m[1])||files.length>=2000)throw Error('archive-chapter-limit');
  const md=decoder.decode(bytes.subarray(begin,end));const sha='archive:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(md))),x=>x.toString(16).padStart(2,'0')).join('');
  names.add(m[1]);files.push({name:m[1],sha,md});
 }
 if(!finished||!files.length||!root||!license.includes('Apache License')||!license.includes('Version 2.0'))throw Error('archive-incomplete-or-license');
 return {files,license,notice};
}
export async function downloadHandbookArchive(fetcher=fetch){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),25000);
 try{
  const r=await fetcher(ARCHIVE_URL,{headers:{Accept:'application/octet-stream'},redirect:'manual',signal:ctl.signal});
  if(!r.ok)throw Error('archive-http-'+r.status);
  if(Number(r.headers.get('content-length')||0)>MAX_COMPRESSED)throw Error('archive-size-limit');
  const compressed=await bounded(r.body,MAX_COMPRESSED);
  const expanded=await bounded(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')),MAX_EXPANDED);
  return await parseHandbookTar(expanded);
 }catch(e){if(/^archive-[a-z0-9-]+$/.test(e?.message||''))throw e;throw Error(ctl.signal.aborted?'archive-timeout':'archive-transport-or-format')}finally{clearTimeout(timer)}
}
