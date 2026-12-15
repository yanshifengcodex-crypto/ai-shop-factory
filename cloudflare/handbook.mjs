// Licensed source articles; no model rewrite or content commits.
import {downloadHandbookArchive} from './handbook-archive.mjs';
import {initExperience,experienceColumn,withExperience} from './experience-enrichment.mjs';
export const HANDBOOK_REPO='XiaomingX/ai-money-maker-handbook';
export const HANDBOOK_HOME='https://github.com/'+HANDBOOK_REPO;
const DIR='程序员的副业赚钱宝典', q=(db,s,...v)=>db.prepare(s).bind(...v);
const fileURL=name=>HANDBOOK_HOME+'/blob/main/'+encodeURIComponent(DIR)+'/'+name;
const validName=s=>typeof s==='string'&&/^ch[0-9]{4,6}\.md$/.test(s);
const clean=(s,n)=>String(s||'').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/<[^>]*>/g,'').replace(/[*`_#]/g,'').replace(/\s+/g,' ').trim().slice(0,n);
const safeText=s=>!/(?:代写论文|论文代写|盗版|盗号|洗钱|刷单|刷量|薅羊毛|账号买卖|出售账号|破解付费|赌博|博彩|外挂|绕过验证|API\s*(?:Key|额度)\s*(?:代购|倒卖)|倒卖账号|伪造|盗用)/i.test(s);
export function parseHandbookChapter(md,name){
 if(!validName(name)||typeof md!=='string'||md.length>100000)return null;
 const lines=md.replace(/\r/g,'').split('\n'),title=clean(lines.find(x=>/^#\s+/.test(x)),120);
 if(!title||!safeText(title))return null;
 const intro=clean(lines.slice(lines.findIndex(x=>/^#\s+/.test(x))+1).find(x=>x.trim()&&!/^#|^[-*]|^>/.test(x.trim())),170);
 // Only short source excerpts; simulation, revenue figures and financial projections are not imported.
 const validation=clean(lines.find(x=>/^\s*[-*]\s*\*\*(?:目标人群|目标客户|目标用户)\*\*[:：]/.test(x)),130);
 const risk=clean(lines.find(x=>/^\s*[-*]\s*\*\*(?:版权合规|合规风险|安全性问题|API 成本失控)\*\*[:：]/.test(x)),110);
 if(!safeText([intro,validation,risk].join(' ')))return null;
 const category=/视频|图文|内容|图片|音乐|绘本|直播|自媒体|文案/.test(title)?'content':/电商|跨境|出海|营销|选品|流量/.test(title)?'commerce':/服务|培训|顾问|咨询|安装|接单/.test(title)?'service':/AI|Agent|自动化|SaaS|工具|软件|开发|API|编程/i.test(title)?'tech':'other';
 // Excerpt only explicitly labelled factual proposal fields. Never copy simulation or income projections.
 const fields=[['pain','需求痛点',/^(?:痛点|核心痛点|用户痛点)[:：]/],['verify','需求验证',/^(?:验证手段|验证方法|验证方式)[:：]/],['stack','技术方案',/^(?:技术栈|推荐技术栈|交付方式)[:：]/]];
 const sections=[];
 for(const [key,label,pattern] of fields){
  const line=lines.map(x=>clean(x.replace(/^\s*[-*]\s*/,''),260)).find(x=>pattern.test(x));
  if(line&&safeText(line)&&!/(?:月入|净利润|稳赚|保证收益|回本周期)/.test(line))sections.push({key,label,text:line.replace(pattern,'').trim().slice(0,180)});
 }
 return {title,summary:intro,audience:validation,risk,category,url:fileURL(name),sections};
}
export {init as initHandbook};
async function init(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_index(name TEXT PRIMARY KEY,sha TEXT NOT NULL,read_sha TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1,discovered INTEGER NOT NULL,read_at INTEGER NOT NULL DEFAULT 0,title TEXT NOT NULL DEFAULT '',summary TEXT NOT NULL DEFAULT '',audience TEXT NOT NULL DEFAULT '',risk TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT '',url TEXT NOT NULL DEFAULT '')").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_sections(name TEXT PRIMARY KEY,sha TEXT NOT NULL,sections TEXT NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_transport(id INTEGER PRIMARY KEY,transport TEXT NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_body(name TEXT PRIMARY KEY,sha TEXT NOT NULL,markdown TEXT NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_rights(id INTEGER PRIMARY KEY,license TEXT NOT NULL,notice TEXT NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_receipts(t INTEGER PRIMARY KEY,source_count INTEGER NOT NULL,eligible INTEGER NOT NULL,changed INTEGER NOT NULL,removed INTEGER NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_sync(id INTEGER PRIMARY KEY,attempt INTEGER NOT NULL,synced INTEGER NOT NULL,reported INTEGER NOT NULL,error TEXT NOT NULL)").run();
}
export async function handbookStatus(db){await init(db);const s=await db.prepare('SELECT attempt,synced,reported,error FROM sf_handbook_sync WHERE id=1').first();const counts=await db.prepare("SELECT COUNT(*) AS indexed,COALESCE(SUM(CASE WHEN title<>'' AND read_sha<>'' THEN 1 ELSE 0 END),0) AS available,COALESCE(SUM(CASE WHEN read_sha<>sha THEN 1 ELSE 0 END),0) AS pending FROM sf_handbook_index WHERE active=1").first();const tr=await db.prepare('SELECT transport FROM sf_handbook_transport WHERE id=1').first();const full=await db.prepare('SELECT COUNT(*) AS full_articles FROM sf_handbook_body b JOIN sf_handbook_index i ON i.name=b.name AND i.read_sha=b.sha WHERE i.active=1').first();const receipts=(await db.prepare('SELECT t,source_count,eligible,changed,removed FROM sf_handbook_receipts ORDER BY t DESC LIMIT 5').all()).results;return {diagnostic_revision:1,receipts,full_articles:full.full_articles,transport:tr?.transport||'not-synced',source:HANDBOOK_HOME,...(s||{attempt:0,synced:0,reported:0,error:''}),...counts,schedule_utc:null}}
export function handbookDue(s,t=Math.floor(Date.now()/1000)){const delay=s.error&&!/(?:upstream|archive)-http-(?:403|429)/.test(s.error)?900:3600;return !s.attempt||t-s.attempt>=delay}
export async function syncHandbookArchive(db,fetcher=fetch,t=Math.floor(Date.now()/1000)){
 await init(db);
 const lock=await q(db,"INSERT INTO sf_handbook_sync VALUES(1,?,0,0,'') ON CONFLICT(id) DO UPDATE SET attempt=excluded.attempt WHERE attempt<=? OR (attempt<=? AND error<>'' AND error NOT IN ('upstream-http-403','upstream-http-429','archive-http-403','archive-http-429'))",t,t-3600,t-900).run();
 if(!lock.meta.changes)return {state:'busy'};
 try{
  const pack=await downloadHandbookArchive(fetcher);
  const last=await db.prepare('SELECT reported FROM sf_handbook_sync WHERE id=1').first();
  // Reject drastic unexplained inventory shrink rather than publish a potentially incomplete snapshot.
  if(last?.reported>=50&&pack.files.length<last.reported*0.8)throw Error('archive-inventory-shrink');
  const previous=(await db.prepare('SELECT name,sha FROM sf_handbook_body').all()).results;
  const versions=new Map(previous.map(x=>[x.name,x.sha]));
  const rows=[];
  for(const f of pack.files){
   // Preserve original text only for eligible articles, without executing embedded markup or links.
   // Conservative rule-based exclusion, not a claim of comprehensive independent review.
   const r=parseHandbookChapter(f.md,f.name);
   if(r&&safeText(f.md)&&!/(?:绕过风控|批量注册账号|盗取|色情|钓鱼网站|窃取|恶意软件|伪造证件|洗稿|规避封号|验证码平台)/.test(f.md))rows.push({name:f.name,sha:f.sha,md:f.md,...r});
  }
  if(!rows.length)throw Error('archive-no-eligible-articles');
  const ids=JSON.stringify(rows.map(x=>x.name));
  const changed=rows.filter(x=>versions.get(x.name)!==x.sha),eligibleNames=new Set(rows.map(x=>x.name)),removed=previous.filter(x=>!eligibleNames.has(x.name)).length;
  if(previous.length>=50&&rows.length<previous.length*0.8)throw Error('archive-eligible-shrink');
  const tasks=[q(db,"UPDATE sf_handbook_index SET active=0 WHERE name NOT IN (SELECT value FROM json_each(?))",ids),q(db,"DELETE FROM sf_handbook_body WHERE name NOT IN (SELECT value FROM json_each(?))",ids)];
  // Bound individual D1 SQL parameters. No content is committed or included in deployed source.
  const chunks=[];let group=[],size=0;
  for(const x of changed){
   const n=new TextEncoder().encode(JSON.stringify(x)).length;
   if(group.length&&size+n>250000){chunks.push(group);group=[];size=0}
   group.push(x);size+=n;
  }
  if(group.length)chunks.push(group);
  for(const chunk of chunks){
   const raw=JSON.stringify(chunk);
   tasks.push(q(db,"INSERT INTO sf_handbook_index(name,sha,read_sha,active,discovered,read_at,title,summary,audience,risk,category,url) SELECT json_extract(value,'$.name'),json_extract(value,'$.sha'),json_extract(value,'$.sha'),1,?,?,json_extract(value,'$.title'),json_extract(value,'$.summary'),json_extract(value,'$.audience'),json_extract(value,'$.risk'),json_extract(value,'$.category'),json_extract(value,'$.url') FROM json_each(?) WHERE 1 ON CONFLICT(name) DO UPDATE SET sha=excluded.sha,read_sha=excluded.read_sha,active=1,read_at=excluded.read_at,title=excluded.title,summary=excluded.summary,audience=excluded.audience,risk=excluded.risk,category=excluded.category,url=excluded.url",t,t,raw));
   tasks.push(q(db,"INSERT INTO sf_handbook_body(name,sha,markdown) SELECT json_extract(value,'$.name'),json_extract(value,'$.sha'),json_extract(value,'$.md') FROM json_each(?) WHERE 1 ON CONFLICT(name) DO UPDATE SET sha=excluded.sha,markdown=excluded.markdown",raw));
  }
  tasks.push(q(db,"UPDATE sf_handbook_index SET active=1 WHERE name IN (SELECT value FROM json_each(?))",ids));
  tasks.push(q(db,"INSERT INTO sf_handbook_rights VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET license=excluded.license,notice=excluded.notice",pack.license,pack.notice));
  tasks.push(q(db,"UPDATE sf_handbook_sync SET synced=?,reported=?,error='' WHERE id=1",t,pack.files.length));
  tasks.push(q(db,"INSERT INTO sf_handbook_transport VALUES(1,'archive') ON CONFLICT(id) DO UPDATE SET transport=excluded.transport"));
  tasks.push(q(db,'INSERT INTO sf_handbook_receipts VALUES(?,?,?,?,?) ON CONFLICT(t) DO NOTHING',t,pack.files.length,rows.length,changed.length,removed));
  tasks.push(q(db,'DELETE FROM sf_handbook_receipts WHERE t < ?',t-30*86400));
  // Keep previous public inventory intact if a batch fails; group records below D1 query limits.
  if(tasks.length>80)throw Error('archive-batch-limit');
  await db.batch(tasks);
  return {state:'synced',indexed:pack.files.length,imported:changed.length,available:rows.length};
 }catch(e){const error=/^archive-[a-z0-9-]+$/.test(e?.message||'')?e.message:'archive-db-write-failed';await q(db,'UPDATE sf_handbook_sync SET error=? WHERE id=1',error).run();return {state:'failed',error}}
}
export async function publicHandbook(db,p){
 await init(db);await initExperience(db);
 if(p.get('license')==='1'){const rights=await db.prepare('SELECT license,notice FROM sf_handbook_rights WHERE id=1').first();return {source:HANDBOOK_HOME,...(rights||{license:'',notice:''})};}
 const id=p.get('id');
 if(id!==null){
  if(!validName(id))return null;
  const row=await q(db,"SELECT i.name,i.title,i.summary,i.audience,i.risk,i.category,i.url,i.discovered,i.read_at,s.sections,b.markdown,"+experienceColumn+" FROM sf_handbook_index i LEFT JOIN sf_handbook_sections s ON s.name=i.name AND s.sha=i.read_sha LEFT JOIN sf_handbook_body b ON b.name=i.name AND b.sha=i.read_sha WHERE i.name=? AND i.active=1 AND i.title<>'' AND i.read_sha<>''",id).first();
  return {items:row?[withExperience({...row,sections:JSON.parse(row.sections||'[]')},true)]:[],source:HANDBOOK_HOME,license:HANDBOOK_HOME+'/blob/main/LICENSE'};
 }
 const category=p.get('category')||'',query=(p.get('q')||'').trim().slice(0,100),offset=Number(p.get('offset')||0),sort=p.get('sort')||'latest',rawIds=p.get('ids');
 const ids=rawIds===null?null:rawIds.split(',').filter(Boolean);
 if(!['','tech','content','commerce','service','other'].includes(category)||!['latest','chapter'].includes(sort)||!Number.isSafeInteger(offset)||offset<0||offset>10000||(ids!==null&&(ids.length>200||ids.some(x=>!validName(x)))))return null;
 const args=[category,category,query,query,query,query,query,ids===null?null:JSON.stringify(ids),ids===null?null:JSON.stringify(ids)];
 const where="i.active=1 AND i.title<>'' AND i.read_sha<>'' AND (?='' OR i.category=?) AND (?='' OR instr(lower(i.title),lower(?))>0 OR instr(lower(i.summary),lower(?))>0 OR instr(lower(i.audience),lower(?))>0 OR instr(lower(COALESCE(b.markdown,'')),lower(?))>0) AND (? IS NULL OR i.name IN (SELECT value FROM json_each(?)))";
 const from=' FROM sf_handbook_index i LEFT JOIN sf_handbook_body b ON b.name=i.name AND b.sha=i.read_sha WHERE '+where;
 const count=await q(db,'SELECT COUNT(*) AS total'+from,...args).first();
 const order=sort==='chapter'?'i.name ASC':'i.name DESC';
 const rows=(await q(db,'SELECT i.name,i.title,i.summary,i.audience,i.risk,i.category,i.url,i.discovered,i.read_at,'+experienceColumn+from+' ORDER BY '+order+' LIMIT 25 OFFSET ?',...args,offset).all()).results;
 const categories=(await db.prepare("SELECT category,COUNT(*) AS count FROM sf_handbook_index WHERE active=1 AND title<>'' AND read_sha<>'' GROUP BY category").all()).results;
 return {items:rows.slice(0,24).map(row=>withExperience(row)),total:count.total,next_offset:rows.length>24?offset+24:null,categories,source:HANDBOOK_HOME,license:HANDBOOK_HOME+'/blob/main/LICENSE',status:await handbookStatus(db)};
}
