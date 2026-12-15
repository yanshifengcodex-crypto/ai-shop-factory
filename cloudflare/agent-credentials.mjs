// Independent agent credentials: fixed ingestion scope, no administrative or review privileges.
import {json,sameOrigin} from './http.mjs';
import {readResearchRaw} from './research-ingest.mjs';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const endpoints=new Set(['/api/research/opportunity-source','/api/research/experience','/api/research/experience/image','/api/research/experience/receipts','/api/research/agent-status','/api/research/knowledge/list','/api/research/knowledge/ingest','/api/research/knowledge/progress','/api/research/opportunity-source/status']);
const pattern=/^wk_agent_v1_[a-f0-9]{64}$/;
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const seconds=()=>Math.floor(Date.now()/1000);
async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_agent_credentials(id TEXT PRIMARY KEY,name TEXT NOT NULL,token_sha TEXT NOT NULL UNIQUE,created INTEGER NOT NULL,expires INTEGER NOT NULL,revoked INTEGER,last_used INTEGER)').run();
}
const visible='id,name,created,expires,revoked,last_used';
export async function agentIngestAuth(req,env,path,now=seconds()){
 if(!env.DB||req.method!=='POST'||!endpoints.has(path))return false;
 const h=req.headers.get('Authorization')||'';
 if(!h.startsWith('Bearer ')||!pattern.test(h.slice(7)))return false;
 try{
  await init(env.DB);
  const digest=await hash(h.slice(7));
  const row=await q(env.DB,'SELECT id FROM sf_agent_credentials WHERE token_sha=? AND revoked IS NULL AND expires>?',digest,now).first();
  if(!row)return false;
  const changed=await q(env.DB,'UPDATE sf_agent_credentials SET last_used=? WHERE id=? AND revoked IS NULL AND expires>?',now,row.id,now).run();
  return changed.meta.changes===1;
 }catch{return false}
}
// Call only after the existing operator gate accepts identity and same-origin mutation.
export async function agentAdmin(req,env,path,now=seconds()){
 if(!env.DB)return json({error:'数据库不可用'},503);
 const base='/api/admin/agent-credentials';
 try{
  if(req.method==='GET'&&path===base){
   await init(env.DB);
   const rows=(await q(env.DB,'SELECT '+visible+' FROM sf_agent_credentials ORDER BY created DESC,id LIMIT 1000').all()).results;
   return json({items:rows.map(r=>({...r,state:r.revoked!==null?'revoked':r.expires<=now?'expired':'active'})),scope:'content-ingest-only'});
  }
  if(req.method!=='POST'||![base,base+'/revoke',base+'/pair'].includes(path))return json({error:'不支持此操作'},405);
  if(!sameOrigin(req))return json({error:'请求来源无效'},403);
  let d;try{d=JSON.parse(await readResearchRaw(req,2048))}catch{return json({error:'请求无效'},400)}
  if(!d||typeof d!=='object'||Array.isArray(d))return json({error:'请求无效'},400);
  await init(env.DB);
  if(path===base+'/revoke'){
   if(Object.keys(d).length!==1||typeof d.id!=='string'||!idPattern.test(d.id))return json({error:'授权编号无效'},400);
   await q(env.DB,'UPDATE sf_agent_credentials SET revoked=? WHERE id=? AND revoked IS NULL',now,d.id).run();
   const row=await q(env.DB,'SELECT '+visible+' FROM sf_agent_credentials WHERE id=?',d.id).first();
   return row&&row.revoked!==null?json({id:row.id,state:'revoked',revoked:row.revoked}):json({error:'授权不存在'},404);
  }
  const pairing=path===base+'/pair';
  if(pairing&&(d.confirm!==true||typeof d.challenge!=='string'||!/^[a-f0-9]{64}$/.test(d.challenge)||Object.keys(d).length!==4))return json({error:'配对信息无效或未确认'},400);
  const name=typeof d.name==='string'?d.name.trim():'';
  if((!pairing&&Object.keys(d).length!==2)||!name||name.length>60||/[\u0000-\u001f\u007f]/.test(name)||![30,90,180,365].includes(d.days))return json({error:'请输入名称并选择有效期'},400);
  const id=crypto.randomUUID(),token=pairing?null:'wk_agent_v1_'+hex(crypto.getRandomValues(new Uint8Array(32))),digest=pairing?d.challenge:await hash(token),expires=now+d.days*86400;
  const r=await q(env.DB,'INSERT INTO sf_agent_credentials(id,name,token_sha,created,expires,revoked,last_used) SELECT ?,?,?,?,?,NULL,NULL WHERE (SELECT COUNT(*) FROM sf_agent_credentials WHERE revoked IS NULL AND expires>?)<30 AND (SELECT COUNT(*) FROM sf_agent_credentials)<1000 ON CONFLICT(token_sha) DO NOTHING',id,name,digest,now,expires,now).run();
  if(r.meta.changes!==1)return json({error:'授权已存在或数量已达上限；已撤销或过期的配对不可重用'},409);
  return json({id,name,...(pairing?{state:'paired'}:{token}),created:now,expires,scope:'content-ingest-only'},201);
 }catch{return json({error:'授权操作失败'},503)}
}
