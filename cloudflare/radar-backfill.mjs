// Offline, operator-authorized bootstrap. No network, credentials, or automatic production writes.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {convertRadarItem,RADAR_ORIGIN} from './freebie-radar.mjs';
const quote=v=>v===null?'NULL':typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";

export async function prepareRadarBackfill(snapshot,now=Math.floor(Date.now()/1000)){
 if(snapshot?.source!==RADAR_ORIGIN||!Number.isSafeInteger(snapshot.total)||snapshot.total<1||snapshot.total>10000||
    !Array.isArray(snapshot.items)||snapshot.items.length!==snapshot.total)throw Error('Expected an authorized complete snapshot of the selected instance');
 const stamp=Date.parse(snapshot.exported_at)/1000;
 if(!Number.isFinite(stamp)||stamp>now||stamp<now-7*86400)throw Error('Snapshot must have a recent export time');
 const seen=new Set(),rows=[];
 for(const item of snapshot.items){
  if(!Number.isSafeInteger(item?.id)||item.id<=0||seen.has(item.id))throw Error('Missing or duplicate upstream ID');
  seen.add(item.id);
  const row=await convertRadarItem(item,now);
  if(row)rows.push(row);
 }
 if(!rows.length)throw Error('No eligible public benefits in snapshot');
 const sql=["CREATE TABLE IF NOT EXISTS sf_benefits(id TEXT PRIMARY KEY,title TEXT NOT NULL,provider TEXT NOT NULL,summary TEXT NOT NULL,conditions TEXT NOT NULL,category TEXT NOT NULL,source TEXT NOT NULL,claim TEXT NOT NULL,promoted INTEGER NOT NULL,expires INTEGER,reviewed INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1);"];
 // Backfill is insert-only: it must not overwrite newer daily data or reactivate a withdrawn row.
 for(const b of rows){
  const vals=[b.id,b.title,b.provider,b.summary,b.conditions,b.category,b.source,b.claim,0,b.expires,b.reviewed,1];
  sql.push("INSERT INTO sf_benefits(id,title,provider,summary,conditions,category,source,claim,promoted,expires,reviewed,active) VALUES("+vals.map(quote).join(",")+") ON CONFLICT(id) DO NOTHING;");
 }
 return {sql:sql.join("\n")+"\n",reported:snapshot.total,eligible:rows.length,skipped:snapshot.total-rows.length};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,flag,input,output]=process.argv;
 if(flag!=='--authorized' || !input || !output)throw Error('Usage: node radar-backfill.mjs --authorized snapshot.json backfill.sql');
 const raw=readFileSync(input,'utf8');
 if(Buffer.byteLength(raw)>32*1024*1024)throw Error('Snapshot too large');
 const {sql,...receipt}=await prepareRadarBackfill(JSON.parse(raw));
 writeFileSync(output,sql,{flag:'wx',mode:0o600});
 console.log(JSON.stringify({...receipt,state:'prepared-not-imported'}));
}
