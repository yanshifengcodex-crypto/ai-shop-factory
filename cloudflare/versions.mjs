// Published product revision history and version-specific evidence. No personal notes.
const q=(db,s,...v)=>db.prepare(s).bind(...v);
export async function initVersions(db){await db.batch([
 'CREATE TABLE IF NOT EXISTS sf_goods_archive(gid TEXT NOT NULL REFERENCES sf_goods(id), version INTEGER NOT NULL, payload TEXT NOT NULL, published INTEGER, PRIMARY KEY(gid,version))',
 'CREATE TABLE IF NOT EXISTS sf_version_events(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,gid TEXT NOT NULL REFERENCES sf_goods(id),version INTEGER NOT NULL,delivered INTEGER NOT NULL,helpful INTEGER,PRIMARY KEY(uid,gid,version))',
 'CREATE TABLE IF NOT EXISTS sf_revisions(gid TEXT NOT NULL REFERENCES sf_goods(id),base_version INTEGER NOT NULL,state TEXT NOT NULL,payload TEXT NOT NULL,basis TEXT NOT NULL,created INTEGER NOT NULL,reviewed INTEGER,PRIMARY KEY(gid,base_version))',
 'CREATE TABLE IF NOT EXISTS sf_learning(day TEXT NOT NULL,gid TEXT NOT NULL,version INTEGER NOT NULL,decision TEXT NOT NULL,delivered INTEGER NOT NULL,yes INTEGER NOT NULL,no INTEGER NOT NULL,PRIMARY KEY(day,gid,version))'
 ].map(s=>db.prepare(s)))}
export async function versionMetrics(db){
 await initVersions(db);
 return (await db.prepare("SELECT g.id,g.title,g.topic,g.version,g.published,g.payload,g.mode,(SELECT COUNT(*) FROM sf_version_events e WHERE e.gid=g.id AND e.version=g.version) delivered,(SELECT COUNT(*) FROM sf_version_events e WHERE e.gid=g.id AND e.version=g.version AND e.helpful=1) yes,(SELECT COUNT(*) FROM sf_version_events e WHERE e.gid=g.id AND e.version=g.version AND e.helpful=0) no,EXISTS(SELECT 1 FROM sf_revisions r WHERE r.gid=g.id AND r.base_version=g.version) reviewed FROM sf_goods g WHERE g.state='published' ORDER BY g.published DESC LIMIT 200").all()).results;
}
export function versionDecision(m){
 if(m.reviewed)return 'revision-already-recorded';
 if(m.no>=3&&m.no>=m.yes)return 'revise';
 if(m.yes>=5&&m.yes>=3*m.no)return 'retain';
 return 'collect';
}
export async function rememberVersions(db,day){
 const metrics=await versionMetrics(db);
 const tasks=metrics.filter(m=>m.yes+m.no>0).map(m=>q(db,'INSERT INTO sf_learning VALUES(?,?,?,?,?,?,?) ON CONFLICT(day,gid,version) DO NOTHING',day,m.id,m.version,versionDecision(m),m.delivered,m.yes,m.no));
 // D1 batches remain bounded; no feedback or credentials copied to the journal.
 for(let i=0;i<tasks.length;i+=40)await db.batch(tasks.slice(i,i+40));
 return metrics;
}
export async function chooseRevision(db){
 const rows=(await versionMetrics(db)).filter(m=>versionDecision(m)==='revise'&&m.version<100);
 rows.sort((a,b)=>b.no-a.no||a.id.localeCompare(b.id));
 return rows[0]||null;
}
export async function saveRevision(db,m,kit,now){
 const payload=JSON.stringify(kit);
 if(payload===JSON.stringify(JSON.parse(m.payload)))return false;
 const r=await q(db,"INSERT INTO sf_revisions SELECT id,version,'draft',?,?,?,NULL FROM sf_goods WHERE id=? AND version=? AND state='published' ON CONFLICT(gid,base_version) DO NOTHING",payload,'版本 '+m.version+'：'+m.delivered+' 个账号获得内容，'+m.yes+' 个正向、'+m.no+' 个负向反馈；未证明因果',now,m.id,m.version).run();
 return !!r.meta.changes;
}
export async function adminVersions(db,path,method,d,json,validate){
 await initVersions(db);
 if(method==='GET'&&path==='/api/admin/versions'){
  const [metrics,revisions,history,memory]=await Promise.all([versionMetrics(db),db.prepare('SELECT * FROM sf_revisions ORDER BY created DESC LIMIT 100').all(),db.prepare('SELECT gid,version,COUNT(*) delivered,COALESCE(SUM(helpful=1),0) yes,COALESCE(SUM(helpful=0),0) no FROM sf_version_events GROUP BY gid,version ORDER BY gid,version DESC LIMIT 400').all(),db.prepare('SELECT * FROM sf_learning ORDER BY day DESC LIMIT 100').all()]);
  return json({metrics:metrics.map(({payload,...m})=>({...m,decision:versionDecision(m)})),revisions:revisions.results.map(({payload,...r})=>({...r,kit:JSON.parse(payload)})),history:history.results,memory:memory.results});
 }
 if(method!=='POST'||typeof d?.id!=='string'||!Number.isSafeInteger(d.version))return json({error:'请求无效'},400);
 const r=await q(db,"SELECT r.*,g.version,g.state product_state FROM sf_revisions r JOIN sf_goods g ON g.id=r.gid WHERE r.gid=? AND r.base_version=?",d.id,d.version).first();
 if(!r||r.state!=='draft'||r.version!==d.version||r.product_state!=='published')return json({error:'草稿已处理或版本冲突'},409);
 const now=Math.floor(Date.now()/1000);
 if(path==='/api/admin/versions/reject'){
  const x=await q(db,"UPDATE sf_revisions SET state='rejected',reviewed=? WHERE gid=? AND base_version=? AND state='draft'",now,d.id,d.version).run();return x.meta.changes?json({ok:true}):json({error:'版本冲突'},409);
 }
 if(path!=='/api/admin/versions/publish'||!['original','quality','claims','platform'].every(k=>d[k]===true))return json({error:'必须完成四项审核'},400);
 const kit=validate(JSON.parse(r.payload));
 // Archive and promote atomically. Never reset entitlement or rewrite earlier feedback.
 const result=await db.batch([
 q(db,"INSERT INTO sf_goods_archive SELECT g.id,g.version,g.payload,g.published FROM sf_goods g JOIN sf_revisions r ON r.gid=g.id AND r.base_version=g.version WHERE g.id=? AND g.version=? AND g.state='published' AND r.state='draft' AND r.payload=? ON CONFLICT(gid,version) DO NOTHING",d.id,d.version,r.payload),
 q(db,"UPDATE sf_goods SET version=version+1,title=?,summary=?,payload=?,published=? WHERE id=? AND version=? AND state='published' AND EXISTS(SELECT 1 FROM sf_revisions WHERE gid=? AND base_version=? AND state='draft' AND payload=?) AND EXISTS(SELECT 1 FROM sf_goods_archive WHERE gid=? AND version=?)",kit.title,kit.summary,r.payload,now,d.id,d.version,d.id,d.version,r.payload,d.id,d.version),
 q(db,"UPDATE sf_revisions SET state='published',reviewed=? WHERE gid=? AND base_version=? AND state='draft' AND EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND version=? AND payload=?)",now,d.id,d.version,d.id,d.version+1,r.payload)
 ]);
 return result[1].meta.changes===1?json({ok:true,version:d.version+1}):json({error:'版本冲突'},409);
}
