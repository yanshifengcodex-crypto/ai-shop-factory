// Daily execution journal: independent stages, persistent reservations, bounded retries.
// A reserved stage is not retried automatically after interruption. Next UTC day is a new run.
const q=(db,s,...a)=>db.prepare(s).bind(...a);
export const STAGES=['factory','ai','market','cold','offers'];
export async function initOperations(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_operations(day TEXT NOT NULL, stage TEXT NOT NULL, state TEXT NOT NULL, result TEXT NOT NULL, started INTEGER NOT NULL, ended INTEGER, PRIMARY KEY(day,stage))").run();
}
export function operationState(result){
 const state=result?.state||result?.status;
 if(['failed','research-failed','running','reserved','binding-missing','already-reserved'].includes(state))return 'attention';
 if(['disabled','no-eligible-demand','inventory-full','pilot-cap','cooldown','no-supported-new-demand','hypothesis','not-inserted'].includes(state))return 'waiting';
 return 'completed';
}
export function summarize(result){
 if(!result||typeof result!=='object')return {};
 const safe={};
 for(const k of ['state','status','detail','duplicate','created_draft','published','input_tokens','output_tokens']){
  const v=result[k];if(typeof v==='string')safe[k]=v.slice(0,500);else if(typeof v==='boolean'||Number.isSafeInteger(v)||v===null)safe[k]=v;
 }
 return safe;
}
export async function executeStages(db,day,handlers){
 await initOperations(db);
 const output={};
 for(const stage of STAGES){
  const existing=await q(db,'SELECT state,result FROM sf_operations WHERE day=? AND stage=?',day,stage).first();
  if(existing){output[stage]={...JSON.parse(existing.result),journal_state:existing.state,duplicate:true};continue}
  const now=Math.floor(Date.now()/1000);
  const lock=await q(db,"INSERT INTO sf_operations VALUES(?,?,'reserved','{}',?,NULL) ON CONFLICT(day,stage) DO NOTHING",day,stage,now).run();
  if(!lock.meta.changes){output[stage]={journal_state:'reserved',duplicate:true};continue}
  let state='attention',result={state:'failed',detail:'此阶段执行异常；保留其他阶段，下一日再尝试。'};
  try{const raw=await handlers[stage]();result=summarize(raw);state=operationState(raw)}catch{}
  await q(db,'UPDATE sf_operations SET state=?,result=?,ended=? WHERE day=? AND stage=? AND state=?',state,JSON.stringify(result),Math.floor(Date.now()/1000),day,stage,'reserved').run();
  output[stage]={...result,journal_state:state};
 }
 return output;
}
export async function operationHistory(db){
 await initOperations(db);
 const rows=(await db.prepare("SELECT day,stage,state,result,started,ended FROM sf_operations ORDER BY day DESC,started,stage LIMIT 70").all()).results;
 return rows.map(r=>({...r,result:JSON.parse(r.result)}));
}
