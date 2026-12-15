// Archived research index. No source collection or inventory mutation; retain historical metadata and licenses.
export const AWESOME_HOME='https://github.com/sindresorhus/awesome';
export const AWESOME_SOURCES=[
 {id:'root',repo:'sindresorhus/awesome',branch:'main',name:'Awesome 总目录',rights:'CC0'},
 {id:'genai',repo:'steven2358/awesome-generative-ai',branch:'main',name:'生成式 AI',rights:'CC0',category:'ai'},
 {id:'ai-engineering',repo:'owainlewis/awesome-artificial-intelligence',branch:'master',name:'AI 工程学习',rights:'MIT',category:'ai'},
 {id:'design',repo:'robinstickel/awesome-design-principles',branch:'master',name:'设计原则',rights:'Unlicense',category:'design'},
 {id:'startup',repo:'mmccaff/PlacesToPostYourStartup',branch:'master',name:'创业发布渠道',rights:'CC0',category:'business'},
 {id:'chatgpt',repo:'sindresorhus/awesome-chatgpt',branch:'main',name:'ChatGPT 资源',rights:'CC0',category:'ai'}
];
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const cats=['ai','code','design','business','learn','tools'];
async function init(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_awesome_items(source TEXT NOT NULL,id TEXT NOT NULL,title TEXT NOT NULL,url TEXT NOT NULL,summary TEXT NOT NULL,section TEXT NOT NULL,category TEXT NOT NULL,original TEXT NOT NULL,PRIMARY KEY(source,id))").run();await db.prepare("CREATE TABLE IF NOT EXISTS sf_awesome_state(source TEXT PRIMARY KEY,attempt INTEGER NOT NULL DEFAULT 0,synced INTEGER NOT NULL DEFAULT 0,count INTEGER NOT NULL DEFAULT 0,changed INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '',license TEXT NOT NULL DEFAULT '',digest TEXT NOT NULL DEFAULT '')").run()}
export async function awesomeStatus(db){await init(db);const rows=(await db.prepare('SELECT source,attempt,synced,count,changed,error FROM sf_awesome_state').all()).results;return {source:AWESOME_HOME,sources:AWESOME_SOURCES.map(s=>({...s,...(rows.find(x=>x.source===s.id)||{attempt:0,synced:0,count:0,changed:0,error:''})})),total:rows.reduce((n,x)=>n+x.count,0),interval_seconds:null}}
export async function publicAwesome(db,p){await init(db);const source=p.get('source')||'',category=p.get('category')||'',query=(p.get('q')||'').trim().slice(0,100),offset=Number(p.get('offset')||0);if(source&&!AWESOME_SOURCES.some(x=>x.id===source)||category&&!cats.includes(category)||!Number.isSafeInteger(offset)||offset<0||offset>10000)return null;
 if(p.get('license')==='1'){if(!source)return null;return {source,license:(await q(db,'SELECT license FROM sf_awesome_state WHERE source=?',source).first())?.license||''}}
 const ids=p.get('ids');if(ids!==null&&(!/^(?:[a-f0-9]{32}(?:,[a-f0-9]{32})*)?$/.test(ids)||ids.split(',').length>200))return null;
 const where=" WHERE (?='' OR source=?) AND (?='' OR category=?) AND (?='' OR instr(lower(title),lower(?))>0 OR instr(lower(summary),lower(?))>0 OR instr(lower(section),lower(?))>0) AND (? IS NULL OR id IN (SELECT value FROM json_each(?)))",args=[source,source,category,category,query,query,query,query,ids,ids===null?null:JSON.stringify(ids.split(',').filter(Boolean))];const count=await q(db,'SELECT COUNT(*) AS total FROM sf_awesome_items'+where,...args).first();const rows=(await q(db,"SELECT source,id,title,url,summary,section,category FROM sf_awesome_items"+where+" ORDER BY CASE WHEN source='root' THEN 1 ELSE 0 END,source,title,id LIMIT 25 OFFSET ?",...args,offset).all()).results;return {items:rows.slice(0,24),total:count.total,next_offset:rows.length>24?offset+24:null,status:await awesomeStatus(db)}
}
