import {initBenefits,publicBenefitGuard,radarHoldMarker,radarHoldStatement,radarRisk} from './benefits.mjs';
// The public API of the operator-selected Freebie Radar instance.
export const RADAR_ORIGIN='https://radar.zichuanlan.top/';
export const RADAR_FOCUS=['ai','cloud','vps','domain','dev','software','design','opensource','invite'];
export const RADAR_RESET_REVISION=11;
export const RADAR_HOURLY_CRON='17 1-23 * * *';
const PAGE_SIZE=100;
// The public instance rejects offset 200 and beyond. Read its latest two pages.
const MAX_PAGES=2;
const MAX_BYTES=2_000_000;
const RECIPES={ai:'ai',vps:'cloud',cloud:'cloud',domain:'cloud',software:'software',opensource:'software',dev:'software',design:'software',invite:'software',edu:'learning',course:'learning'};
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);

function upstreamUrl(offset){
 const url=new URL('api/items',RADAR_ORIGIN);
 url.search=new URLSearchParams({kind:'freebie',category:RADAR_FOCUS.join(','),obtain:'free,conditional',unexpired:'1',hideRejected:'1',merge:'1',sort:'newest',limit:String(PAGE_SIZE),offset:String(offset)});
 return url;
}

function date(value){
 const ms=typeof value==='string'?Date.parse(value):NaN;
 return Number.isFinite(ms)?Math.floor(ms/1000):null;
}

// Generic mapping from explicitly labelled upstream links; no provider-specific rules.
export function radarClaimEntrance(item,original){
 // Only explicit claim-labelled URLs in already public upstream text; ambiguity falls back to the original.
 const candidates=new Set();
 for(const value of [item.summary,item.content]){
  if(typeof value!=='string')continue;
  for(const m of value.slice(0,12000).matchAll(/(?:官方领取(?:地址|链接|入口)?|领取(?:地址|链接|入口)|claim(?:\s+(?:link|url))?)\s*[:：]\s*(https:\/\/[^\s<>"'，。；）)\]]+)/gi)){
   try{const url=new URL(m[1]);if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&url.hostname.includes('.')&&url.href.length<=2000)candidates.add(url.href)}catch{}
  }
 }
 return candidates.size===1?{url:[...candidates][0],mode:'platform'}:{url:original,mode:'reference'};
}
export async function convertRadarItem(item,now){
 if(!Number.isSafeInteger(item?.id)||item.id<=0||item.kind!=='freebie'||!['free','conditional'].includes(item.obtain)||item.status!=='active')return null;
 if(!RADAR_FOCUS.includes(item.category))return null;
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
 const summary=typeof item.summary==='string'?item.summary.trim().slice(0,500):'';
 const entrance=radarClaimEntrance(item,link.href);
 const base=item.obtain==='free'?'上游标为直接免费。':'上游标为有条件免费。';
 const tags=Array.isArray(item.tags)?[...new Set(item.tags.filter(x=>typeof x==='string'&&x.trim()&&x.length<=48&&!/[\r\n]/.test(x)).map(x=>x.trim()))].slice(0,12):[];
 const conditions=base+(entrance.mode==='platform'?'来源明确提供领取链接，实际资格与费用以平台为准。':'来源未单独提供明确领取链接，可查看原始信息。')+'\n入口类型：'+entrance.mode+'\n原始来源：'+link.href+'\n标签：'+JSON.stringify(tags);
 const hold=radarRisk({id,title:item.title,summary:item.summary,conditions,content:item.content});
 return {id,title:item.title.trim().slice(0,100),provider:'Freebie Radar',summary,conditions:hold?conditions+radarHoldMarker:conditions,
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
   return {rows,total,fetched,complete:seen.size===total&&fetched===total};
  }
  if(data.items.length!==PAGE_SIZE)throw Error('upstream-pagination-incomplete');
 }
 throw Error('upstream-page-limit');
}

async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_radar_sync(id INTEGER PRIMARY KEY,attempt INTEGER NOT NULL,synced INTEGER NOT NULL,reported INTEGER NOT NULL,fetched INTEGER NOT NULL,imported INTEGER NOT NULL,error TEXT NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_radar_reset(revision INTEGER PRIMARY KEY,completed INTEGER NOT NULL,removed INTEGER NOT NULL,retained INTEGER NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_radar_arrivals(bid TEXT PRIMARY KEY,discovered INTEGER NOT NULL)').run();
 await db.prepare('CREATE INDEX IF NOT EXISTS sf_radar_arrivals_time ON sf_radar_arrivals(discovered)').run();
}

export async function radarStatus(db){
 await init(db);
 const row=await db.prepare('SELECT attempt,synced,reported,fetched,imported,error FROM sf_radar_sync WHERE id=1').first();
 await initBenefits(db);
 const t=Math.floor(Date.now()/1000);
 const counts=await q(db,"SELECT COUNT(*) AS stored, COALESCE(SUM(CASE WHEN active=1 AND (expires IS NULL OR expires>?) AND "+publicBenefitGuard()+" THEN 1 ELSE 0 END),0) AS available, COALESCE(SUM(CASE WHEN active=1 AND (expires IS NULL OR expires>?) AND "+publicBenefitGuard()+" AND instr(conditions,?)>0 THEN 1 ELSE 0 END),0) AS platform_entries, COALESCE(SUM(CASE WHEN active=1 AND (expires IS NULL OR expires>?) AND "+publicBenefitGuard()+" AND (instr(conditions,?)>0 OR instr(conditions,?)>0) THEN 1 ELSE 0 END),0) AS classified_entries FROM sf_benefits WHERE source=?",t,t,'\n入口类型：platform\n',t,'\n入口类型：platform\n','\n入口类型：reference\n',RADAR_ORIGIN).first();
 const midnight=Math.floor((t+28800)/86400)*86400-28800;
 const arrivals=await q(db,'SELECT COUNT(*) AS new_today FROM sf_radar_arrivals WHERE discovered>=? AND discovered<=?',midnight,t).first();
 const reset=await q(db,'SELECT completed,removed,retained FROM sf_radar_reset WHERE revision=?',RADAR_RESET_REVISION).first();
 return {new_today:arrivals.new_today,arrival_tracking_revision:1,reset_revision:RADAR_RESET_REVISION,reset_completed:reset?.completed??0,reset_removed:reset?.removed??0,reset_retained:reset?.retained??0,source:RADAR_ORIGIN,...(row??{attempt:0,synced:0,reported:0,fetched:0,imported:0,error:''}),...counts,held_entries:(await q(db,'SELECT COUNT(*) AS n FROM sf_benefits WHERE source=? AND active=1 AND NOT ('+publicBenefitGuard()+')',RADAR_ORIGIN).first()).n,pending_entries:counts.available-counts.platform_entries,mode:'incremental',coverage:row?.synced?(row.fetched>=row.reported?'complete-window':'partial-window'):'not-synced'};
}

// Hourly sync; keep the 15-minute attempt throttle even during the one-time reset.
export function radarDue(state,now=Math.floor(Date.now()/1000)){
 if((state.attempt||0)>now-900)return false;
 if(!state.synced||state.reset_completed===0)return true;
 // One migration refresh for previously imported, unclassified inventory; normal throttle still applies.
 if(state.available>0&&state.classified_entries===0)return true;
 return now-state.synced>=3600;
}

// Partial windows only upsert: omission is not evidence of expiry or withdrawal.
// A genuinely complete upstream window can reconcile inactive records. Stable IDs preserve bookmarks.
export async function syncRadar(db,fetcher=fetch,now=Math.floor(Date.now()/1000)){
 await init(db);
 const lock=await q(db,"INSERT INTO sf_radar_sync VALUES(1,?,0,0,0,0,'') ON CONFLICT(id) DO UPDATE SET attempt=excluded.attempt WHERE attempt<=?",now,now-900).run();
 if(!lock.meta.changes)return {state:'busy'};
 let stage='read';
 try{
  const {rows,total,fetched,complete}=await readRadarCatalog(fetcher,now);
  stage='schema';
  await initBenefits(db);
  stage='prepare';
  const tasks=[radarHoldStatement(db)];
  const reset=await q(db,'SELECT completed FROM sf_radar_reset WHERE revision=?',RADAR_RESET_REVISION).first();
  const ids=JSON.stringify(rows.map(x=>x.id));
  if(!reset){
   if(!rows.length)throw Error('upstream-reset-empty');
   // One-time user-requested reset, scoped to the public Radar inventory.
   // Keep matching stable IDs and their existing user references; remove only obsolete Radar rows.
   // D1 batch is atomic: no deletion is committed unless fresh rows and the receipt also commit.
   tasks.push(q(db,"INSERT INTO sf_radar_reset(revision,completed,removed,retained) SELECT ?,?,SUM(CASE WHEN id NOT IN (SELECT value FROM json_each(?)) THEN 1 ELSE 0 END),SUM(CASE WHEN id IN (SELECT value FROM json_each(?)) THEN 1 ELSE 0 END) FROM sf_benefits WHERE source=? HAVING COUNT(*)>0",RADAR_RESET_REVISION,now,ids,ids,RADAR_ORIGIN));
   tasks.push(q(db,"INSERT INTO sf_radar_reset VALUES(?,?,0,0) ON CONFLICT(revision) DO NOTHING",RADAR_RESET_REVISION,now));
   tasks.push(q(db,"DELETE FROM sf_benefits WHERE source=? AND id NOT IN (SELECT value FROM json_each(?))",RADAR_ORIGIN,ids));
  }else if(complete)tasks.push(q(db,"UPDATE sf_benefits SET active=0 WHERE source=? AND category IN ('ai','cloud','software')",RADAR_ORIGIN));
  // Count genuinely new IDs before upsert; known old rows are not newly discovered.
  tasks.push(q(db,"INSERT INTO sf_radar_arrivals(bid,discovered) SELECT value,? FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM sf_benefits b WHERE b.id=json_each.value) ON CONFLICT(bid) DO NOTHING",now,ids));
  for(let i=0;i<rows.length;i+=20){
   tasks.push(q(db,`INSERT INTO sf_benefits(id,title,provider,summary,conditions,category,source,claim,promoted,expires,reviewed,active)
    SELECT json_extract(value,'$.id'),json_extract(value,'$.title'),json_extract(value,'$.provider'),
     json_extract(value,'$.summary'),json_extract(value,'$.conditions'),json_extract(value,'$.category'),
     json_extract(value,'$.source'),json_extract(value,'$.claim'),0,json_extract(value,'$.expires'),json_extract(value,'$.reviewed'),1
    FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET title=excluded.title,provider=excluded.provider,
     summary=excluded.summary,conditions=CASE WHEN instr(sf_benefits.conditions,?)>0 AND instr(excluded.conditions,?)=0 THEN excluded.conditions||? ELSE excluded.conditions END,category=excluded.category,source=excluded.source,
     claim=excluded.claim,promoted=0,expires=excluded.expires,reviewed=excluded.reviewed,active=1`,JSON.stringify(rows.slice(i,i+20)),radarHoldMarker,radarHoldMarker,radarHoldMarker));
  }
  tasks.push(radarHoldStatement(db));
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
