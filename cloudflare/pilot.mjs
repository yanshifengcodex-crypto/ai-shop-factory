import {body,json,sameOrigin} from './http.mjs';
import {initCustomers,limit,opaqueIP} from './customer.mjs';

const KINDS=new Set(['catalog','finding-work','other']);
const FREQUENCIES=new Set(['weekly','monthly','once','none']);
const STAGES=new Set(['new','interviewed','tested','returned','closed']);
const RETENTION=30*86400;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const EMAIL=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/i;
const PRIVATE_DETAILS=/(?:https?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:^|\D)1[3-9]\d{9}(?!\d))/i;
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));

async function initPilot(db){
 await db.batch([
  db.prepare(`CREATE TABLE IF NOT EXISTS sf_pilot_intake(
   id TEXT PRIMARY KEY, kind TEXT NOT NULL, frequency TEXT NOT NULL, description TEXT NOT NULL,
   email TEXT, withdraw_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL,
   expires INTEGER NOT NULL, stage TEXT NOT NULL DEFAULT 'new'
  )`),
  db.prepare('CREATE INDEX IF NOT EXISTS sf_pilot_intake_expiry ON sf_pilot_intake(expires)')
 ]);
}
export async function prunePilot(db,t){
 await initPilot(db);
 await q(db,'DELETE FROM sf_pilot_intake WHERE expires<=?',t).run();
}
function parseIntake(data){
 const {kind,frequency,consent,allowContact}=data;
 const description=typeof data.description==='string'?data.description.trim():'';
 const email=typeof data.email==='string'?data.email.trim():'';
 if(!KINDS.has(kind)||!FREQUENCIES.has(frequency)||consent!==true||typeof allowContact!=='boolean')
  return {error:'请选择任务和频率，并确认同意提交研究记录。'};
 if(description.length<20||description.length>500||PRIVATE_DETAILS.test(description))
  return {error:'请用 20–500 字描述最近一次任务，请移除链接、邮箱和手机号。'};
 if(allowContact&&(!EMAIL.test(email)||email.length>254))return {error:'请填写可接收回访邀请的邮箱。'};
 if(!allowContact&&email)return {error:'如愿意提供邮箱，请先选择同意回访。'};
 return {kind,frequency,description,email:allowContact?email:null};
}
const unavailable=()=>json({error:'试用登记暂时不可用，请稍后重试。'},503);

export async function pilotPublic(req,env,withdraw,t=Math.floor(Date.now()/1000)){
 if(req.method!=='POST')return json({error:'不支持此操作'},405);
 if(!sameOrigin(req))return json({error:'请求来源无效'},403);
 const db=env.DB;
 if(!db||env.SHOP_PASSWORD?.length<16||!env.SHOP_PASSWORD)return unavailable();
 let data;
 try{data=await body(req)}catch{return json({error:'请检查表单内容后重试。'},400)}
 const row=withdraw?null:parseIntake(data);
 if(row?.error)return json({error:row.error},400);
 if(withdraw&&(typeof data.code!=='string'||!/^[a-f0-9]{32}$/.test(data.code)))
  return json({error:'请输入提交成功时收到的撤回码。'},400);
 try{
  await initCustomers(db);
  await initPilot(db);
  const ip=await opaqueIP(req,env.SHOP_PASSWORD);
  if(!await limit(db,(withdraw?'pilot-withdraw:':'pilot-submit:')+ip,10,3600,t))
   return json({error:'尝试次数过多，请稍后再试。'},429);
  if(withdraw){
   const dropped=await q(db,'DELETE FROM sf_pilot_intake WHERE withdraw_hash=? AND expires>?',await digest(data.code),t).run();
   return dropped.meta.changes?json({ok:true}):json({error:'撤回码无效，或记录已撤回或到期。'},404);
  }
  if(!await limit(db,'pilot-submit:global',200,86400,t))return json({error:'今天的试用登记已满。'},429);
  const id=crypto.randomUUID(),withdrawCode=hex(crypto.getRandomValues(new Uint8Array(16)));
  await db.batch([
   q(db,'DELETE FROM sf_pilot_intake WHERE expires<=?',t),
   q(db,`INSERT INTO sf_pilot_intake(id,kind,frequency,description,email,withdraw_hash,created,expires)
    VALUES(?,?,?,?,?,?,?,?)`,id,row.kind,row.frequency,row.description,row.email,await digest(withdrawCode),t,t+RETENTION)
  ]);
  return json({id,withdrawCode},201);
 }catch{return unavailable()}
}

export async function pilotAdmin(req,env,t=Math.floor(Date.now()/1000)){
 const db=env.DB;
 if(!db)return unavailable();
 if(req.method==='GET'){
  try{
   await prunePilot(db,t);
   const list=await q(db,`SELECT id,kind,frequency,description,email,created,stage FROM sf_pilot_intake
    WHERE expires>? ORDER BY created DESC,id DESC LIMIT 100`,t).all();
   return json({items:list.results||[]});
  }catch{return unavailable()}
 }
 if(req.method!=='POST')return json({error:'不支持此操作'},405);
 let data;
 try{data=await body(req)}catch{return json({error:'请求无效'},400)}
 if(typeof data.id!=='string'||!UUID.test(data.id)||!STAGES.has(data.stage))
  return json({error:'记录或阶段无效'},400);
 try{
  await initPilot(db);
  const updated=await q(db,'UPDATE sf_pilot_intake SET stage=? WHERE id=? AND expires>?',data.stage,data.id,t).run();
  return updated.meta.changes?json({ok:true}):json({error:'记录已撤回或过期'},404);
 }catch{return unavailable()}
}
