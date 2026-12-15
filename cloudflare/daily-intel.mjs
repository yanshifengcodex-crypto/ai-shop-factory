// Historical release receipts only. The former cron is retained solely for authorized catalog command polling.
export const DAILY_INTEL_CRON='17 0 * * *';
async function init(db){await db.batch([
 db.prepare("CREATE TABLE IF NOT EXISTS sf_daily_intel_runs(day TEXT PRIMARY KEY,state TEXT NOT NULL,started INTEGER NOT NULL,finished INTEGER,checked INTEGER NOT NULL DEFAULT 0,candidates INTEGER NOT NULL DEFAULT 0,published INTEGER NOT NULL DEFAULT 0,detail TEXT NOT NULL DEFAULT '[]')"),
 db.prepare("CREATE TABLE IF NOT EXISTS sf_daily_intel_items(source TEXT PRIMARY KEY,article TEXT NOT NULL UNIQUE,day TEXT NOT NULL,repo TEXT NOT NULL,release_day TEXT NOT NULL)")
])}
export async function dailyIntelStatus(db,env,json){
 await init(db);
 const rows=(await db.prepare("SELECT day,state,started,finished,checked,candidates,published,detail FROM sf_daily_intel_runs ORDER BY day DESC LIMIT 7").all()).results;
 return json({enabled:false,schedule_utc:null,mode:'archived-read-only',runs:rows.map(x=>({...x,detail:JSON.parse(x.detail)})),note:'旧自动情报已停用；仅展示历史回执。新研究由唯一 ChatGPT 经营任务完成。'});
}
