// Public upstream reference index; no generated income, full-text mirror or content commits.
export const HANDBOOK_REPO='XiaomingX/ai-money-maker-handbook';
export const HANDBOOK_HOME='https://github.com/'+HANDBOOK_REPO;
export const HANDBOOK_CRON='17 * * * *';
const DIR='程序员的副业赚钱宝典', LIMIT=8, q=(db,s,...v)=>db.prepare(s).bind(...v);
const dirURL='https://api.github.com/repos/'+HANDBOOK_REPO+'/git/trees/main?recursive=1';
const fileURL=(name,raw=false)=>(raw?'https://raw.githubusercontent.com/'+HANDBOOK_REPO+'/main/':HANDBOOK_HOME+'/blob/main/')+encodeURIComponent(DIR)+'/'+name;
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
async function init(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_index(name TEXT PRIMARY KEY,sha TEXT NOT NULL,read_sha TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1,discovered INTEGER NOT NULL,read_at INTEGER NOT NULL DEFAULT 0,title TEXT NOT NULL DEFAULT '',summary TEXT NOT NULL DEFAULT '',audience TEXT NOT NULL DEFAULT '',risk TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT '',url TEXT NOT NULL DEFAULT '')").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_sections(name TEXT PRIMARY KEY,sha TEXT NOT NULL,sections TEXT NOT NULL)").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_handbook_sync(id INTEGER PRIMARY KEY,attempt INTEGER NOT NULL,synced INTEGER NOT NULL,reported INTEGER NOT NULL,error TEXT NOT NULL)").run();
}
async function request(fetcher,url,kind){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{const r=await fetcher(url,{headers:{Accept:kind==='json'?'application/vnd.github+json':'text/plain','User-Agent':'SideDo-handbook-index/1.0'},redirect:'error',signal:controller.signal});if(!r.ok)throw Error('upstream-http-'+r.status);const body=await r.text();if(new TextEncoder().encode(body).length>1_000_000)throw Error('upstream-too-large');if(kind==='json'){try{return JSON.parse(body)}catch{throw Error('upstream-invalid-json')}}return body}catch(e){if(/^upstream-[a-z0-9-]+$/.test(e?.message))throw e;throw Error(controller.signal.aborted?'upstream-timeout':'upstream-transport')}finally{clearTimeout(timer)}
}
async function blobMatches(md,sha){const bytes=new TextEncoder().encode(md),prefix=new TextEncoder().encode('blob '+bytes.length+'\0'),all=new Uint8Array(prefix.length+bytes.length);all.set(prefix);all.set(bytes,prefix.length);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),x=>x.toString(16).padStart(2,'0')).join('');return hash===sha}
export async function handbookStatus(db){await init(db);const s=await db.prepare('SELECT attempt,synced,reported,error FROM sf_handbook_sync WHERE id=1').first();const counts=await db.prepare("SELECT COUNT(*) AS indexed,COALESCE(SUM(CASE WHEN title<>'' AND read_sha=sha THEN 1 ELSE 0 END),0) AS available,COALESCE(SUM(CASE WHEN read_sha<>sha THEN 1 ELSE 0 END),0) AS pending FROM sf_handbook_index WHERE active=1").first();return {source:HANDBOOK_HOME,...(s||{attempt:0,synced:0,reported:0,error:''}),...counts,schedule_utc:HANDBOOK_CRON}}
export function handbookDue(s,t=Math.floor(Date.now()/1000)){const delay=s.error&&!/upstream-http-(?:403|429)/.test(s.error)?900:3600;return !s.attempt||t-s.attempt>=delay}
export async function syncHandbook(db,fetcher=fetch,t=Math.floor(Date.now()/1000)){
 await init(db);
 const lock=await q(db,"INSERT INTO sf_handbook_sync VALUES(1,?,0,0,'') ON CONFLICT(id) DO UPDATE SET attempt=excluded.attempt WHERE attempt<=? OR (attempt<=? AND error<>'' AND error NOT IN ('upstream-http-403','upstream-http-429'))",t,t-3600,t-900).run();
 if(!lock.meta.changes)return {state:'busy'};
 let stage='index';
 try{
  const tree=await request(fetcher,dirURL,'json');
  if(tree?.truncated!==false||!Array.isArray(tree.tree)||tree.tree.length>15000)throw Error('upstream-index-incomplete');
  const files=tree.tree.filter(x=>x?.type==='blob'&&typeof x.path==='string'&&x.path.startsWith(DIR+'/')&&validName(x.path.slice(DIR.length+1))&&typeof x.sha==='string'&&/^[a-f0-9]{40}$/.test(x.sha)).map(x=>({name:x.path.slice(DIR.length+1),sha:x.sha}));
  if(!files.length||new Set(files.map(x=>x.name)).size!==files.length)throw Error('upstream-index-invalid');
  stage='index-write';
  await db.batch([q(db,'UPDATE sf_handbook_index SET active=0'),q(db,"INSERT INTO sf_handbook_index(name,sha,discovered) SELECT json_extract(value,'$.name'),json_extract(value,'$.sha'),? FROM json_each(?) WHERE 1 ON CONFLICT(name) DO UPDATE SET sha=excluded.sha,active=1",t,JSON.stringify(files))]);
  stage='chapter-query';
  const todo=(await q(db,'SELECT name,sha FROM sf_handbook_index i WHERE active=1 AND (read_sha<>sha OR NOT EXISTS (SELECT 1 FROM sf_handbook_sections s WHERE s.name=i.name AND s.sha=i.sha)) ORDER BY name DESC LIMIT ?',LIMIT).all()).results;
  let imported=0;
  for(const item of todo){
   stage='chapter-read';
   const md=await request(fetcher,fileURL(item.name,true),'text');
   if(!await blobMatches(md,item.sha))throw Error('upstream-changed-during-read');
   stage='chapter-write';
   const r=parseHandbookChapter(md,item.name);
   await db.batch([q(db,'UPDATE sf_handbook_index SET read_sha=?,read_at=?,title=?,summary=?,audience=?,risk=?,category=?,url=? WHERE name=? AND sha=?',item.sha,t,r?.title||'',r?.summary||'',r?.audience||'',r?.risk||'',r?.category||'',r?.url||'',item.name,item.sha),q(db,'INSERT INTO sf_handbook_sections VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET sha=excluded.sha,sections=excluded.sections',item.name,item.sha,JSON.stringify(r?.sections||[]))]);
   if(r)imported++;
  }
  stage='receipt';
  await q(db,"UPDATE sf_handbook_sync SET synced=?,reported=?,error='' WHERE id=1",t,files.length).run();
  return {state:'synced',indexed:files.length,imported};
 }catch(e){const error=/^upstream-[a-z0-9-]+$/.test(e?.message)?e.message:'handbook-'+stage+'-failed';await q(db,'UPDATE sf_handbook_sync SET error=? WHERE id=1',error).run();return {state:'failed',error}}
}
export async function publicHandbook(db,p){
 await init(db);
 const id=p.get('id');
 if(id!==null){
  if(!validName(id))return null;
  const row=await q(db,"SELECT i.name,i.title,i.summary,i.audience,i.risk,i.category,i.url,i.discovered,i.read_at,s.sections FROM sf_handbook_index i LEFT JOIN sf_handbook_sections s ON s.name=i.name AND s.sha=i.sha WHERE i.name=? AND i.active=1 AND i.title<>'' AND i.read_sha=i.sha",id).first();
  return {items:row?[{...row,sections:JSON.parse(row.sections||'[]')}]:[],source:HANDBOOK_HOME,license:HANDBOOK_HOME+'/blob/main/LICENSE'};
 }
 const category=p.get('category')||'',query=(p.get('q')||'').trim().slice(0,100),offset=Number(p.get('offset')||0);
 if(!['','tech','content','commerce','service','other'].includes(category)||!Number.isSafeInteger(offset)||offset<0||offset>10000)return null;
 const args=[category,category,query,query,query,query],where="active=1 AND title<>'' AND read_sha=sha AND (?='' OR category=?) AND (?='' OR instr(lower(title),lower(?))>0 OR instr(lower(summary),lower(?))>0 OR instr(lower(audience),lower(?))>0)";
 const count=await q(db,'SELECT COUNT(*) AS total FROM sf_handbook_index WHERE '+where,...args).first();
 const rows=(await q(db,'SELECT name,title,summary,audience,risk,category,url,discovered,read_at FROM sf_handbook_index WHERE '+where+' ORDER BY name DESC LIMIT 25 OFFSET ?',...args,offset).all()).results;
 return {items:rows.slice(0,24),total:count.total,next_offset:rows.length>24?offset+24:null,source:HANDBOOK_HOME,license:HANDBOOK_HOME+'/blob/main/LICENSE',status:await handbookStatus(db)};
}

 // Trusted collector import: fixed source, bounded raw chapter bytes, SHA validation, no arbitrary URLs.
 export async function ingestHandbook(db,pack,t=Math.floor(Date.now()/1000)){
  if(pack?.source!==HANDBOOK_REPO||!Array.isArray(pack.files)||!pack.files.length||pack.files.length>60)return {state:'invalid'};
  const rows=[],seen=new Set();
  for(const f of pack.files){
   if(!validName(f?.name)||seen.has(f.name)||typeof f.sha!=='string'||!/^[a-f0-9]{40}$/.test(f.sha)||typeof f.md!=='string'||f.md.length>50000||!await blobMatches(f.md,f.sha))return {state:'invalid'};
   seen.add(f.name);rows.push({name:f.name,sha:f.sha,r:parseHandbookChapter(f.md,f.name)});
  }
  await init(db);
  const tasks=[];
  for(const {name,sha,r} of rows){
   tasks.push(q(db,"INSERT INTO sf_handbook_index(name,sha,read_sha,active,discovered,read_at,title,summary,audience,risk,category,url) VALUES(?,?,?,1,?,?,?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET sha=excluded.sha,read_sha=excluded.read_sha,active=1,read_at=excluded.read_at,title=excluded.title,summary=excluded.summary,audience=excluded.audience,risk=excluded.risk,category=excluded.category,url=excluded.url",name,sha,sha,t,t,r?.title||'',r?.summary||'',r?.audience||'',r?.risk||'',r?.category||'',r?.url||''));
   tasks.push(q(db,"INSERT INTO sf_handbook_sections VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET sha=excluded.sha,sections=excluded.sections",name,sha,JSON.stringify(r?.sections||[])));
  }
  tasks.push(q(db,"INSERT INTO sf_handbook_sync VALUES(1,?,?,0,'') ON CONFLICT(id) DO UPDATE SET attempt=excluded.attempt,synced=excluded.synced,error=''",t,t));
  await db.batch(tasks);
  return {state:'synced',processed:rows.length,available:rows.filter(x=>x.r).length,...await handbookStatus(db)};
 }
 export async function handbookVersions(db){await init(db);return (await db.prepare('SELECT name,sha,read_sha FROM sf_handbook_index WHERE active=1 ORDER BY name').all()).results}
