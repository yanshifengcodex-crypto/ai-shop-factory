// Private, receipt-bound incremental research pool. No review or publication capability.
import {json} from './http.mjs';
import {readResearchRaw} from './research-ingest.mjs';
import {experienceReceiptStatus} from './experience-enrichment.mjs';
const repos=new Set([
 'xiaomingx/ai-money-maker-handbook','aipmandy/one-person-ai-income-guide','aipmandy/xiaohongshu-income-handbook',
 'mezod/awesome-indie','shixingya/awesome-oss-monetization-cn','happysnaker/chinese-independent-developer',
 'thinkgin/money-hub','xukeek/hackernews-side-projects','ripienaar/free-for-dev','sindresorhus/awesome',
 'n8n-io/n8n','chenjin-cmd/xhs-virtual-product','easontangyh/short-video-workflow','lukasz-madon/awesome-remote-job'
]);
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const sha40=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const sha64=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,required,optional=[])=>object(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const clean=x=>typeof x==='string'&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(x)&&!/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|wk_agent_v1_[a-f0-9]{64}|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=)/i.test(x);
const txt=(x,a,b)=>clean(x)&&x.trim().length>=a&&x.length<=b;
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
const repoName=x=>typeof x==='string'&&repos.has(x.toLowerCase())?x.toLowerCase():null;
const fileOK=x=>txt(x,1,300)&&!x.startsWith('/')&&!x.includes('\\')&&!x.split('/').some(p=>!p||p==='.'||p==='..')&&!/(?:^|\/)(?:\.env(?:\.|$)|[^/]+\.(?:pem|key|p12|pfx)$)/i.test(x);
const urlOK=x=>{if(!txt(x,12,1200))return false;try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|\[|\d+\.\d+\.\d+\.\d+$)/i.test(u.hostname)}catch{return false}};
const states=['discovered','researching','ready','blocked','discarded','submitted'];
const moves={discovered:['researching','ready','blocked','discarded','submitted'],researching:['researching','ready','blocked','discarded','submitted'],ready:['ready','researching','blocked','discarded','submitted'],blocked:['blocked','researching','ready','discarded','submitted'],discarded:[],submitted:[]};
const bad=(error,status=400)=>json({error},status);
async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_knowledge_cursors(repo TEXT PRIMARY KEY,head TEXT NOT NULL,revision INTEGER NOT NULL,updated INTEGER NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_knowledge_candidates(id TEXT PRIMARY KEY,repo TEXT NOT NULL,commit_sha TEXT NOT NULL,file_path TEXT NOT NULL,topic TEXT NOT NULL,content_sha TEXT NOT NULL,change_kind TEXT NOT NULL,summary TEXT NOT NULL,state TEXT NOT NULL,revision INTEGER NOT NULL,research TEXT NOT NULL,receipt TEXT,created INTEGER NOT NULL,updated INTEGER NOT NULL)').run();
 await db.prepare('CREATE INDEX IF NOT EXISTS sf_knowledge_candidates_queue ON sf_knowledge_candidates(state,id)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_knowledge_scans(digest TEXT PRIMARY KEY,repo TEXT NOT NULL,head TEXT NOT NULL,expected_revision INTEGER NOT NULL,complete INTEGER NOT NULL,commits TEXT NOT NULL,candidate_ids TEXT NOT NULL,filtered INTEGER NOT NULL,created INTEGER NOT NULL)').run();
}
const cursor=async(db,repo)=>await q(db,'SELECT repo,head,revision,updated FROM sf_knowledge_cursors WHERE repo=?',repo).first();
const scanRow=async(db,digest)=>await q(db,'SELECT * FROM sf_knowledge_scans WHERE digest=?',digest).first();
function item(r){return {...r,research:JSON.parse(r.research),receipt:r.receipt?JSON.parse(r.receipt):null,commit_url:'https://github.com/'+r.repo+'/commit/'+r.commit_sha}}
async function scanResult(db,s,duplicate){
 const ids=JSON.parse(s.candidate_ids);
 const rows=ids.length?(await q(db,'SELECT id,revision,state FROM sf_knowledge_candidates WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id',JSON.stringify(ids)).all()).results:[];
 if(rows.length!==ids.length)return bad('scan-readback-mismatch',503);
 return json({state:'stored-scan',database_verified:true,duplicate,digest:s.digest,repo:s.repo,observed_head:s.head,client_reported_complete:!!s.complete,examined_commits:JSON.parse(s.commits).length,filtered:s.filtered,candidates:rows,cursor:await cursor(db,s.repo)});
}
async function ingest(db,d,raw,now){
 if(!keys(d,['repo','head','expected_revision','complete','commits','candidates','filtered'])||!repoName(d.repo)||!sha40(d.head)||!integer(d.expected_revision,0,1000000000)||typeof d.complete!=='boolean'||!integer(d.filtered,0,100000)||!Array.isArray(d.commits)||d.commits.length<1||d.commits.length>100||!d.commits.every(sha40)||new Set(d.commits).size!==d.commits.length||d.complete&&!d.commits.includes(d.head)||!Array.isArray(d.candidates)||d.candidates.length>20)return bad('invalid-scan');
 const repo=repoName(d.repo),digest=await hash(raw),candidates=[];
 for(const c of d.candidates){
  if(!keys(c,['commit_sha','file_path','topic','content_sha','change_kind','summary'])||!d.commits.includes(c.commit_sha)||!fileOK(c.file_path)||!txt(c.topic,4,180)||!sha64(c.content_sha)||!['added','modified','removed'].includes(c.change_kind)||!txt(c.summary,20,1200))return bad('invalid-candidate');
  const id=await hash(JSON.stringify([repo,c.file_path,c.topic.trim().normalize('NFC').toLowerCase(),c.content_sha,c.change_kind]));
  candidates.push({...c,id});
 }
 if(new Set(candidates.map(c=>c.id)).size!==candidates.length)return bad('duplicate-candidate');
 const prior=await scanRow(db,digest);if(prior)return scanResult(db,prior,true);
 const current=await cursor(db,repo);
 if((current?.revision??0)!==d.expected_revision)return json({error:'cursor-conflict',cursor:current},409);
 // The entire scan, candidate insertions and optional cursor advance are one atomic D1 batch.
 // Revision is checked inside the transaction too. Identical raw requests are replay-safe.
 const guard='COALESCE((SELECT revision FROM sf_knowledge_cursors WHERE repo=?),0)=?';
 const marker='EXISTS(SELECT 1 FROM sf_knowledge_scans WHERE digest=?)';
 const writes=[q(db,'INSERT INTO sf_knowledge_scans SELECT ?,?,?,?,?,?,?,?,? WHERE '+guard+' ON CONFLICT DO NOTHING',digest,repo,d.head,d.expected_revision,+d.complete,JSON.stringify(d.commits),JSON.stringify(candidates.map(c=>c.id)),d.filtered,now,repo,d.expected_revision)];
 for(const c of candidates)writes.push(q(db,"INSERT INTO sf_knowledge_candidates SELECT ?,?,?,?,?,?,? ,?,'discovered',1,'{}',NULL,?,? WHERE "+marker+" ON CONFLICT DO NOTHING",c.id,repo,c.commit_sha,c.file_path,c.topic.trim(),c.content_sha,c.change_kind,c.summary,now,now,digest));
 if(d.complete)writes.push(q(db,'INSERT INTO sf_knowledge_cursors SELECT ?,?,?,? WHERE '+marker+' AND '+guard+' ON CONFLICT(repo) DO UPDATE SET head=excluded.head,revision=excluded.revision,updated=excluded.updated WHERE sf_knowledge_cursors.revision=?',repo,d.head,d.expected_revision+1,now,digest,repo,d.expected_revision,d.expected_revision));
 const result=await db.batch(writes);
 const saved=await scanRow(db,digest);if(!saved)return json({error:'cursor-conflict',cursor:await cursor(db,repo)},409);
 if(d.complete&&result[0].meta.changes===1&&result.at(-1).meta.changes!==1)return bad('cursor-readback-mismatch',503);
 return scanResult(db,saved,result[0].meta.changes!==1);
}
async function list(db,d){
 if(!keys(d,[],['repo','state','after','limit','id'])||d.repo!==undefined&&!repoName(d.repo)||d.state!==undefined&&!states.includes(d.state)||d.after!==undefined&&!sha64(d.after)||d.id!==undefined&&!sha64(d.id)||d.limit!==undefined&&!integer(d.limit,1,30))return bad('invalid-query');
 if(d.id!==undefined){const row=await q(db,'SELECT * FROM sf_knowledge_candidates WHERE id=?',d.id).first();return row?json({item:item(row)}):bad('candidate-not-found',404)}
 const limit=d.limit??20,where=[],args=[];
 if(d.repo!==undefined){where.push('repo=?');args.push(repoName(d.repo))}
 if(d.state!==undefined){where.push('state=?');args.push(d.state)}
 if(d.after!==undefined){where.push('id>?');args.push(d.after)}
 const rows=(await q(db,'SELECT * FROM sf_knowledge_candidates'+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY id LIMIT ?',...args,limit+1).all()).results;
 const cursors=(await db.prepare('SELECT repo,head,revision,updated FROM sf_knowledge_cursors ORDER BY repo').all()).results;
 return json({cursors,items:rows.slice(0,limit).map(item),next_after:rows.length>limit?rows[limit-1].id:null,scope:'private-knowledge-pool',publication_verified:false});
}
function researchOK(r){
 return keys(r,['summary','next_action','evidence'])&&txt(r.summary,10,3000)&&txt(r.next_action,1,500)&&Array.isArray(r.evidence)&&r.evidence.length<=12&&r.evidence.every(e=>keys(e,['url','finding'])&&urlOK(e.url)&&txt(e.finding,10,700))&&new Set(r.evidence.map(e=>e.url)).size===r.evidence.length;
}
async function progress(db,d,now){
 if(!keys(d,['id','expected_revision','state','research'],['receipt'])||!sha64(d.id)||!integer(d.expected_revision,1,1000000000)||!states.includes(d.state)||!researchOK(d.research)||(d.state==='submitted')!==Object.hasOwn(d,'receipt'))return bad('invalid-progress');
 const row=await q(db,'SELECT * FROM sf_knowledge_candidates WHERE id=?',d.id).first();
 if(!row)return bad('candidate-not-found',404);
 // Idempotent retry after an ambiguous response: same previous revision and exact new data.
 const research=JSON.stringify(d.research),receipt=d.receipt?JSON.stringify(d.receipt):null;
 if(row.revision===d.expected_revision+1&&row.state===d.state&&row.research===research&&row.receipt===receipt)return json({state:'stored-progress',database_verified:true,duplicate:true,item:item(row)});
 if(row.revision!==d.expected_revision)return json({error:'candidate-conflict',item:item(row)},409);
 if(!moves[row.state]?.includes(d.state))return bad('invalid-state-transition',409);
 if(d.state==='submitted'){
  const r=d.receipt;
  if(!keys(r,['id','version','request_sha256','digest'])||!txt(r.id,3,100)||!integer(r.version,1,1000)||!sha64(r.request_sha256)||!sha64(r.digest))return bad('invalid-receipt');
  const response=await experienceReceiptStatus(db,{items:[{id:r.id,version:r.version,request_sha256:r.request_sha256}]},json);
  if(!response.ok)return bad('receipt-required',409);
  const found=(await response.json()).items?.find(x=>x.id===r.id&&x.version===r.version&&x.request_sha256===r.request_sha256&&x.digest===r.digest&&x.state==='stored-draft');
  if(!found)return bad('receipt-required',409);
 }
 const result=await q(db,'UPDATE sf_knowledge_candidates SET state=?,revision=revision+1,research=?,receipt=?,updated=? WHERE id=? AND revision=?',d.state,research,receipt,now,d.id,d.expected_revision).run();
 const saved=await q(db,'SELECT * FROM sf_knowledge_candidates WHERE id=?',d.id).first();
 if(result.meta.changes!==1||saved.revision!==d.expected_revision+1||saved.state!==d.state||saved.research!==research||saved.receipt!==receipt)return json({error:'candidate-conflict',item:item(saved)},409);
 return json({state:'stored-progress',database_verified:true,duplicate:false,item:item(saved)});
}
export async function knowledgePoolRoute(req,env,path,now=Math.floor(Date.now()/1000)){
 if(!env.DB)return bad('db-unavailable',503);
 if(req.method!=='POST')return bad('method-not-allowed',405);
 let raw,d;try{raw=await readResearchRaw(req,65536);d=JSON.parse(raw)}catch{return bad('invalid-json')}
 try{await init(env.DB);
  if(path==='/api/research/knowledge/list')return await list(env.DB,d);
  if(path==='/api/research/knowledge/ingest')return await ingest(env.DB,d,raw,now);
  if(path==='/api/research/knowledge/progress')return await progress(env.DB,d,now);
  return bad('not-found',404);
 }catch{return bad('knowledge-pool-error',503)}
}
