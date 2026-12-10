import {initBenefits} from './benefits.mjs';
// The public API of the operator-selected Freebie Radar instance.
export const RADAR_ORIGIN='https://radar.zichuanlan.top/';
const PAGE_SIZE=100;
// The public instance rejects offset 200 and beyond. Read its latest two pages.
const MAX_PAGES=2;
const MAX_BYTES=2_000_000;
const RECIPES={ai:'ai',vps:'cloud',cloud:'cloud',domain:'cloud',software:'software',opensource:'software',dev:'software',design:'software',edu:'learning',course:'learning'};
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);

function upstreamUrl(offset){
 const url=new URL('api/items',RADAR_ORIGIN);
 url.search=new URLSearchParams({kind:'freebie',obtain:'free,conditional',unexpired:'1',hideRejected:'1',merge:'1',sort:'newest',limit:String(PAGE_SIZE),offset:String(offset)});
 return url;
}

function date(value){
 const ms=typeof value==='string'?Date.parse(value):NaN;
 return Number.isFinite(ms)?Math.floor(ms/1000):null;
}

// Only known platform-specific paths qualify as direct platform entrances.
// Never guess destinations, follow arbitrary redirects, or copy private/single-use codes.
function platformEntrance(raw){
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)return null;
  const h=u.hostname.toLowerCase(),p=u.pathname;
  const match=(h==='store.epicgames.com'&&/^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?p\/[a-z0-9-]+\/?$/i.test(p))||
   (h==='store.steampowered.com'&&/^\/app\/\d+(?:\/[a-z0-9_%-]+)?\/?$/i.test(p))||
   (h==='www.gog.com'&&/^\/(?:[a-z]{2}\/)?game\/[a-z0-9_]+\/?$/i.test(p))||
   (h==='openrouter.ai'&&/^\/[a-z0-9_.-]+\/[a-z0-9_.:-]+\/?$/i.test(p)&&!/^\/(?:docs|api|settings|activity|chat)\//i.test(p));
  return match?u.href:null;
 }catch{return null}
}
export function radarClaimEntrance(item,original){
 const direct=platformEntrance(original);
 if(direct)return {url:direct,mode:'platform'};
 // Only explicit claim-labelled URLs in already public upstream text; ambiguity falls back to the original.
 const candidates=new Set();
 for(const value of [item.summary,item.content]){
  if(typeof value!=='string')continue;
  for(const m of value.slice(0,12000).matchAll(/(?:官方领取(?:地址|链接|入口)?|领取(?:地址|链接|入口)|claim(?:\s+(?:link|url))?)\s*[:：]\s*(https:\/\/[^\s<>"'，。；）)\]]+)/gi)){
   const url=platformEntrance(m[1]);if(url)candidates.add(url);
  }
 }
 return candidates.size===1?{url:[...candidates][0],mode:'platform'}:{url:original,mode:'reference'};
}
export async function convertRadarItem(item,now){
 if(!Number.isSafeInteger(item?.id)||item.id<=0||item.kind!=='freebie'||!['free','conditional'].includes(item.obtain)||item.status!=='active')return null;
 if(typeof item.title!=='string'||!item.title.trim()||typeof item.url!=='string'||item.url.length>2000)return null;
 let link;
 try{link=new URL(item.url)}catch{return null}
 if(link.protocol!=='https:'||link.username||link.password||link.port||!link.hostname.includes('.'))return null;
 const expires=date(item.expires_at);
 if(item.expires_at!=null&&(expires===null||expires<=now))return null;
 const reviewed=date(item.published_at)??date(item.first_seen_at);
 if(reviewed===null||reviewed<=0)return null;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(RADAR_ORIGIN+item.id))),x=>x.toString(16).padStart(2,'0')).join('');
 const id=[hash.slice(0,8),hash.slice(8,12),'5'+hash.slice(13,16),'8'+hash.slice(17,20),hash.slice(20,32)].join('-');
 const summary=typeof item.summary==='string'?item.summary.trim().slice(0,240):'';
 const entrance=radarClaimEntrance(item,link.href);
 const base=item.obtain==='free'?'上游标为直接免费。':'上游标为有条件免费。';
 const conditions=base+(entrance.mode==='platform'?'已识别平台入口，实际资格与费用以平台为准。':'尚未确认直接领取入口，请核对原始信息。')+'\n入口类型：'+entrance.mode+'\n原始来源：'+link.href;
 return {id,title:item.title.trim().slice(0,100),provider:'Freebie Radar',summary,conditions,
  category:Object.hasOwn(RECIPES,item.category)?RECIPES[item.category]:'other',source:RADAR_ORIGIN,claim:entrance.url,promoted:0,expires,reviewed};
}

export async function readRadarCatalog(fetcher=fetch,now=Math.floor(Date.now()/1000)){
 let total;
 const seen=new Set(),rows=[];
 let fetched=0;
 for(let page=0;page<MAX_PAGES;page++){
  const offset=page*PAGE_SIZE;
  let response,text,data;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
   response=await fetcher(upstreamUrl(offset),{headers:{Accept:'application/json'},redirect:'manual',signal:controller.signal});
   if(!response.ok)throw Error('upstream-http-'+response.status);
   text=await response.text();
  }catch(error){
   if(/^upstream-http-\d{3}$/.test(error?.message))throw error;
   throw Error(controller.signal.aborted?'upstream-timeout':'upstream-network-failed');
  }finally{clearTimeout(timer)}
  if(new TextEncoder().encode(text).byteLength>MAX_BYTES)throw Error('upstream-page-too-large');
  try{data=JSON.parse(text)}catch{throw Error('upstream-invalid-json')}
  if(!Number.isSafeInteger(data.total)||data.total<0||data.offset!==offset||data.limit!==PAGE_SIZE||
   !Array.isArray(data.items)||data.items.length>PAGE_SIZE||(!data.items.length&&offset<data.total))throw Error('upstream-pagination-invalid');
  total=data.total;
  for(const item of data.items){
   if(seen.has(item?.id))continue;
   seen.add(item?.id);
   let row;try{row=await convertRadarItem(item,now)}catch{throw Error('upstream-item-conversion-failed')}
   if(row)rows.push(row);
  }
  fetched+=data.items.length;
  if(offset+data.items.length>=total||page===MAX_PAGES-1){
   if(fetched<Math.min(total,MAX_PAGES*PAGE_SIZE)||!rows.length&&total>0)throw Error('upstream-snapshot-incomplete');
   return {rows,total,fetched};
  }
  if(data.items.length!==PAGE_SIZE)throw Error('upstream-pagination-incomplete');
 }
 throw Error('upstream-page-limit');
}

async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_radar_sync(id INTEGER PRIMARY KEY,attempt INTEGER NOT NULL,synced INTEGER NOT NULL,reported INTEGER NOT NULL,fetched INTEGER NOT NULL,imported INTEGER NOT NULL,error TEXT NOT NULL)').run();
}

export async function radarStatus(db){
 await init(db);
 const row=await db.prepare('SELECT attempt,synced,reported,fetched,imported,error FROM sf_radar_sync WHERE id=1').first();
 await initBenefits(db);
 const t=Math.floor(Date.now()/1000);
 const counts=await q(db,"SELECT COUNT(*) AS stored, COALESCE(SUM(CASE WHEN active=1 AND (expires IS NULL OR expires>?) THEN 1 ELSE 0 END),0) AS available, COALESCE(SUM(CASE WHEN active=1 AND (expires IS NULL OR expires>?) AND instr(conditions,?)>0 THEN 1 ELSE 0 END),0) AS platform_entries, COALESCE(SUM(CASE WHEN active=1 AND (expires IS NULL OR expires>?) AND (instr(conditions,?)>0 OR instr(conditions,?)>0) THEN 1 ELSE 0 END),0) AS classified_entries FROM sf_benefits WHERE source=?",t,t,'\n入口类型：platform\n',t,'\n入口类型：platform\n','\n入口类型：reference\n',RADAR_ORIGIN).first();
 return {source:RADAR_ORIGIN,...(row??{attempt:0,synced:0,reported:0,fetched:0,imported:0,error:''}),...counts,pending_entries:counts.available-counts.platform_entries,mode:'incremental',coverage:row?.synced?(row.fetched>=row.reported?'complete-window':'partial-window'):'not-synced'};
}

// Asia/Shanghai day boundary and 08:17 target; throttle retries even on failure.
export function radarDue(state,now=Math.floor(Date.now()/1000)){
 if((state.attempt||0)>now-900)return false;
 if(!state.synced)return true;
 // One migration refresh for previously imported, unclassified inventory; normal throttle still applies.
 if(state.available>0&&state.classified_entries===0)return true;
 const shifted=now+8*3600,day=Math.floor(shifted/86400);
 return shifted%86400>=8*3600+17*60&&Math.floor((state.synced+8*3600)/86400)<day;
}

// Partial windows only upsert: omission is not evidence of expiry or withdrawal.
// A genuinely complete upstream window can reconcile inactive records. Stable IDs preserve bookmarks.
export async function syncRadar(db,fetcher=fetch,now=Math.floor(Date.now()/1000)){
 await init(db);
 const lock=await q(db,"INSERT INTO sf_radar_sync VALUES(1,?,0,0,0,0,'') ON CONFLICT(id) DO UPDATE SET attempt=excluded.attempt WHERE attempt<=?",now,now-900).run();
 if(!lock.meta.changes)return {state:'busy'};
 let stage='read';
 try{
  const {rows,total,fetched}=await readRadarCatalog(fetcher,now);
  stage='schema';
  await initBenefits(db);
  stage='prepare';
  const tasks=[];
  if(fetched>=total)tasks.push(q(db,'UPDATE sf_benefits SET active=0 WHERE source=?',RADAR_ORIGIN));
  for(let i=0;i<rows.length;i+=100){
   tasks.push(q(db,`INSERT INTO sf_benefits(id,title,provider,summary,conditions,category,source,claim,promoted,expires,reviewed,active)
    SELECT json_extract(value,'$.id'),json_extract(value,'$.title'),json_extract(value,'$.provider'),
     json_extract(value,'$.summary'),json_extract(value,'$.conditions'),json_extract(value,'$.category'),
     json_extract(value,'$.source'),json_extract(value,'$.claim'),0,json_extract(value,'$.expires'),json_extract(value,'$.reviewed'),1
    FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET title=excluded.title,provider=excluded.provider,
     summary=excluded.summary,conditions=excluded.conditions,category=excluded.category,source=excluded.source,
     claim=excluded.claim,promoted=0,expires=excluded.expires,reviewed=excluded.reviewed,active=1`,JSON.stringify(rows.slice(i,i+100))));
  }
  tasks.push(q(db,"UPDATE sf_radar_sync SET synced=?,reported=?,fetched=?,imported=?,error='' WHERE id=1",now,total,fetched,rows.length));
  stage='write';
  await db.batch(tasks);
  return {state:'synced',reported:total,fetched,imported:rows.length};
 }catch(error){
  const reason=/^upstream-[a-z0-9-]+$/.test(error?.message)?error.message:'radar-'+stage+'-failed';
  console.warn('Freebie Radar sync failure',reason,String(error?.name||'Error').slice(0,80));
  await q(db,'UPDATE sf_radar_sync SET error=? WHERE id=1',reason).run();
  return {state:'failed',reason};
 }
}
