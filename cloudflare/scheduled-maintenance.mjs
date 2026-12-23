// Execution/maintenance only: never initiates independent research, AI or content production.
import {RADAR_HOURLY_CRON} from './freebie-radar.mjs';
import {pullCollectionRequest} from './chatgpt-collection.mjs';
import {requestCatalogs} from './chatgpt-catalogs.mjs';
import {initCustomers,retryEmailDeletions} from './customer.mjs';
import {prunePilot} from './pilot.mjs';
import {pruneWechatState} from './wechat-auth.mjs';
import {DAILY_INTEL_CRON} from './daily-intel.mjs';
import {SKILL_INBOX_CRON,pullSkillInbox} from './skill-inbox.mjs';
import {MATERIAL_INBOX_CRON,pullMaterialInbox} from './material-inbox.mjs';
import {collectPublisherPdf} from './publisher-pdf-pull.mjs';
import {applyReviewedRelease} from './reviewed-skill-release.mjs';

export const catalogFlags=env=>({
 radar:env.SHOP_RADAR_BENEFITS==='1',
 handbook:env.SHOP_HANDBOOK==='1',
 learn:env.SHOP_AWESOME==='1'
});
const CATALOG_POLLS=new Set([DAILY_INTEL_CRON,SKILL_INBOX_CRON,RADAR_HOURLY_CRON]);
const SHARED_INBOX_POLLS=new Set([SKILL_INBOX_CRON,'37 1,7,13 * * *']);
const ACCOUNT_MAINTENANCE_CRON='0 1 * * *';

async function pollCatalogs(db,env,scheduledTime){
 const flags=catalogFlags(env);
 if(!Object.values(flags).some(Boolean))return;
 try{
  await pullCollectionRequest(db,Math.floor(scheduledTime/1000),fetch,
   (db,d,now,fetcher)=>requestCatalogs(db,d,now,fetcher,flags));
 }catch{console.warn('ChatGPT catalog request unavailable')}
}
async function maintainAccounts(db,env,scheduledTime){
 await retryEmailDeletions(db,env);
 await initCustomers(db);
 const now=Math.floor(scheduledTime/1000);
 await pruneWechatState(db,env,now);
 await prunePilot(db,now);
 await db.batch([
  db.prepare('DELETE FROM sf_sessions WHERE expires<=?').bind(now),
  db.prepare('DELETE FROM sf_limits WHERE expires<?').bind(now-172800)
 ]);
}
export async function scheduledMaintenance(event,env){
 const db=env.DB;
 if(!db)return;
 const {cron,scheduledTime}=event;
 if(CATALOG_POLLS.has(cron))await pollCatalogs(db,env,scheduledTime);
 if(cron===RADAR_HOURLY_CRON)return;
 if(!env.SHOP_PASSWORD||env.SHOP_PASSWORD.length<16)return;
 if(cron===MATERIAL_INBOX_CRON){
  await pullMaterialInbox(db,env,scheduledTime,fetch,null,'cron-independent');
  return;
 }
 if(SHARED_INBOX_POLLS.has(cron)){
  if(env.SHOP_PUBLIC_REFRESH==='1')await applyReviewedRelease(db,env,scheduledTime);
  await pullSkillInbox(db,env,scheduledTime);
  await pullMaterialInbox(db,env,scheduledTime,fetch,null,'cron-shared');
  await collectPublisherPdf(db,env,scheduledTime);
  return;
 }
 if(cron===DAILY_INTEL_CRON)return;
 if(cron===ACCOUNT_MAINTENANCE_CRON||cron===undefined)await maintainAccounts(db,env,scheduledTime);
}
