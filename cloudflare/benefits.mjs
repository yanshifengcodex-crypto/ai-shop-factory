// Curated public offers. No automated scraping, claiming or revenue assumptions.
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
export const categories=['cloud','ai','software','learning','other'];
const now=()=>Math.floor(Date.now()/1000);
const idPattern=/^[a-f0-9-]{36}$/;
// Quarantine unreviewed source leads. Do not expose text or try any suspected credential.
const radarOrigin='https://radar.zichuanlan.top/';
export const radarHoldMarker='\n安全隔离：review-required\n';
// Public ID-only safety review queue from the 2027-01-02 production readback.
// Entries are held for review, not labelled as confirmed credentials or permanently deleted.
const auditedHoldIds=["1051556d-4107-583f-81ce-909eab43f708","284ab649-290a-5925-8ba4-066ac32f0a95","381613dd-fcf6-567d-8110-41976a0361ed","4213d87c-07a2-58a4-8b09-2d2f1c9386bf","436a7407-abad-5deb-82a8-db63e8e078fe","46a9fa5c-a172-59bb-8cc5-e96bf8432a47","4d0114dd-9870-526d-8475-3d2bb7f3869f","66e9fb16-ba46-5998-8960-655419eadb06","68ea48d2-44cf-5040-8da3-0dc805880232","6fe873aa-397a-56c4-87bb-7bbaf53955bb","703fd89e-983d-5a62-8403-b435f4771722","8e761fe7-73d8-5ff9-88a2-f8870adbdf7a","935a8c8f-9fe2-5ce7-848f-7c083094f7de","9529f612-0656-56c2-8e2b-9a3102262a0f","9ddcf562-ad1e-5c45-8ac4-d118abd29b19","abf59524-6304-500d-8ae3-1c366501bb67","bc7053bc-f224-5e1d-8011-ea362679ba52","c1df8d2a-8d27-588a-8b74-0f05a733b591","c2198204-6f2a-5563-8fc6-c130920e5b39","c4fc21cc-0557-5f98-8af7-58e001223381","e1a73120-18ac-532e-855b-c26818d81708"];
const holdTerms=['已经没了','活动都没了','没有了','已经结束','已结束','已失效','已过期','停止领取','领完了','已领完','名额已满','账号共享','共享账号','帐号共享','共享帐号','出售账号','出售帐号','出租账号','出租帐号','转让账号','转让帐号','代实名认证','借用身份证','借用身份','nsfw','露点图','漏点图','色情','成人生图','成人内容','露骨图像','裸照'];
const sharedWords=['送','发几个','分发','放几个','分享几个','白送','转赠','出几个'];
const sharedCredentialWords=['email—password—2fa','email-password-2fa','email/password/2fa','账号—密码—2fa','帐号—密码—2fa','账号密码2fa'];
// Rich classification at ingestion; no expensive repeated GLOB across the public corpus.
export function radarRisk(row){
 const title=String(row.title||'').toLowerCase();
 const text=[title,row.summary,row.conditions,row.content].map(v=>String(v||'').toLowerCase()).join('\n');
 const compact=text.replace(/[\s　]/g,'').replaceAll('：',':');
 return auditedHoldIds.includes(row.id)||holdTerms.some(x=>text.includes(x))||
 (sharedWords.some(x=>title.includes(x))&&/账号|帐号/.test(title))||
 sharedCredentialWords.some(x=>compact.includes(x))||
 (title.includes('认证')&&title.includes('显示不能参与'))||
 /(?:密钥|秘钥|令牌|apikey|api_key|api-key|accesstoken|password|密码):[a-z0-9._-]{12,}|authorization:bearer[a-z0-9._-]{12,}|[?&](?:token|secret|password|signature|api_key|apikey|api-key|credential|auth)=[a-z0-9._-]{12,}|\bsk-[a-z0-9._-]{12,}/i.test(compact);
}
const sqlLiteral=v=>"'"+v.replaceAll("'","''")+"'";
const containsAny=(value,terms)=>'('+terms.map(v=>'instr('+value+','+sqlLiteral(v)+')>0').join(' OR ')+')';
// Lightweight SQL for old rows and public queries; exact audited IDs and marker are sticky.
// The full ingestion classifier above catches new suspicious tokens before write.
export function publicBenefitGuard(alias=''){
 const title="lower("+alias+"title)";
 const text="lower("+alias+"title||"+alias+"summary||"+alias+"conditions)";
 const legacyTitle=containsAny(title,holdTerms);
 const bodyRisk=containsAny(text,['nsfw','露点图','漏点图','色情','成人生图','成人内容','露骨图像','裸照',...sharedCredentialWords]);
 const sharedAccount='('+containsAny(title,sharedWords)+' AND '+containsAny(title,['账号','帐号'])+')';
 const eligibility='('+containsAny(title,['认证'])+' AND '+containsAny(title,['显示不能参与'])+')';
 const hold='('+alias+'id IN ('+auditedHoldIds.map(sqlLiteral).join(',')+') OR '+legacyTitle+' OR '+bodyRisk+' OR '+sharedAccount+' OR '+eligibility+' OR instr('+alias+'conditions,'+sqlLiteral(radarHoldMarker)+')>0)';
 return '('+alias+'source<>'+sqlLiteral(radarOrigin)+' OR NOT '+hold+')';
}
// Mark legacy or audited holds before upsert; newly imported rows are classified in JS.
export function radarHoldStatement(db){
 return q(db,"UPDATE sf_benefits SET conditions=conditions||? WHERE source=? AND instr(conditions,?)=0 AND NOT ("+publicBenefitGuard()+")",radarHoldMarker,radarOrigin,radarHoldMarker);
}
function present(row,t){
 return {...row,availability_status:row.source===radarOrigin?'unverified':'reviewed-at-import',
  claim_status:row.source===radarOrigin?(String(row.conditions).includes('\n入口类型：platform\n')?'source-provided-unverified':'reference-only'):'operator-reviewed-link'};
}
function field(d,k,max){const v=d[k];if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('字段无效：'+k);return v.trim()}
function https(v){if(typeof v!=='string'||v.length>2000)throw Error('链接无效');const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||u.port)throw Error('仅支持公开 HTTPS 链接');return u.href}
export function validateBenefit(d,t=now()){
 const title=field(d,'title',100),provider=field(d,'provider',60),summary=field(d,'summary',500),conditions=field(d,'conditions',1000);
 if(!categories.includes(d.category))throw Error('分类无效');
 const source=https(d.source),claim=https(d.claim);
 if(typeof d.promoted!=='boolean'||d.promoted&&d.promotion_confirmed!==true)throw Error('请确认推广授权及披露');
 if(d.reviewed!==true)throw Error('请先核实官方来源、免费范围、领取条件与链接');
 const expires=d.expires==null||d.expires===''?null:Number(d.expires);
 if(expires!==null&&(!Number.isSafeInteger(expires)||expires<=t||expires>t+86400*366*5))throw Error('有效期无效');
 return {title,provider,summary,conditions,category:d.category,source,claim,promoted:d.promoted?1:0,expires};
}
export async function initBenefits(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_benefits(id TEXT PRIMARY KEY,title TEXT NOT NULL,provider TEXT NOT NULL,summary TEXT NOT NULL,conditions TEXT NOT NULL,category TEXT NOT NULL,source TEXT NOT NULL,claim TEXT NOT NULL,promoted INTEGER NOT NULL,expires INTEGER,reviewed INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1)").run()}
// Agent submissions remain in a separate private queue; no research call can activate a benefit.
export async function initBenefitDrafts(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_benefit_drafts(id TEXT PRIMARY KEY,payload TEXT NOT NULL,created INTEGER NOT NULL)").run()}
async function initBenefitReviews(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_benefit_draft_reviews(id TEXT PRIMARY KEY,decision TEXT NOT NULL,note TEXT NOT NULL,public_id TEXT,reviewed INTEGER NOT NULL)").run()}
export function normalizeBenefitDraft(d,t=now()){
  if(d.state!=='review-required'||d.published!==false||d.reviewed!==false||d.promoted!==false||typeof d.id!=='string'||!(/^[a-z0-9][a-z0-9-]{0,79}$/).test(d.id))throw Error('draft');
  if(!Array.isArray(d.missing)||d.missing.length>12||d.missing.some(x=>typeof x!=='string'||!x.trim()||x.length>200)||!Array.isArray(d.evidence)||d.evidence.length>12)throw Error('evidence');
  const {title,provider,summary,conditions,category,source,claim,expires}=validateBenefit({...d,reviewed:true,promoted:false},t);
  const evidence=d.evidence.map(https);
  return JSON.stringify({title,provider,summary,conditions,category,source,claim,expires,promoted:false,reviewed:false,missing:d.missing,evidence,state:'review-required',published:false});
}
export async function saveBenefitDraft(db,d,json,t=now()){
 let payload;try{payload=normalizeBenefitDraft(d,t)}catch{return json({error:'福利候选或核验字段无效'},400)}
 await initBenefitDrafts(db);
 const r=await q(db,"INSERT INTO sf_benefit_drafts SELECT ?,?,? WHERE (SELECT COUNT(*) FROM sf_benefit_drafts)<300 ON CONFLICT(id) DO NOTHING",d.id,payload,t).run();
 if(r.meta.changes)return json({id:d.id,state:'review-required',published:false},201);
 const existing=await q(db,"SELECT payload FROM sf_benefit_drafts WHERE id=?",d.id).first();
 if(existing?.payload===payload)return json({id:d.id,state:'review-required',published:false});
 return json({error:'候选已变化或待审库已满；请使用新版本编号'},409);
}
const pageOffset=v=>{const n=Number(v??0);if(!Number.isSafeInteger(n)||n<0||n>100000)throw Error('分页参数无效');return n};
export async function publicBenefits(db,json,t=now(),offset=0,id=null,query='',category='',source='',options={}){
 try{offset=pageOffset(offset)}catch(e){return json({error:e.message},400)}
 await initBenefits(db);
 if(id!==null){if(!idPattern.test(id))return json({error:'资源编号无效'},400);const row=await q(db,"SELECT * FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND (?='' OR source=?) AND "+publicBenefitGuard(),id,t,source,source).first();return json({items:row?[present(row,t)]:[],limit:200,next_offset:null,...(source?{catalog_source:source}:{})})}
 if(options.ids!=null){
  const ids=typeof options.ids==='string'?options.ids.split(','):[];
  if(!ids.length||ids.length>40||ids.some(x=>!idPattern.test(x)))return json({error:'资源编号列表无效'},400);
  const unique=[...new Set(ids)];
  const rows=(await q(db,"SELECT * FROM sf_benefits WHERE id IN (SELECT value FROM json_each(?)) AND active=1 AND (expires IS NULL OR expires>?) AND (?='' OR source=?) AND "+publicBenefitGuard()+" ORDER BY reviewed DESC,id",JSON.stringify(unique),t,source,source).all()).results;
  const found=new Set(rows.map(x=>x.id));
  return json({items:rows.map(x=>present(x,t)),unavailable:unique.filter(x=>!found.has(x)),...(source?{catalog_source:source}:{})});
 }
 const channel=options.channel||'',tag=options.tag||'';
 if(!['','focus','ai','side'].includes(channel)||typeof tag!=='string'||tag.length>48)return json({error:'筛选参数无效'},400);
 const kind=options.kind||'',period=options.period||'',sort=options.sort||'',limit=options.limit==null||options.limit===''?200:Number(options.limit);
 if(typeof query!=='string'||query.length>100||category&&!categories.includes(category)||!['','free','conditional'].includes(kind)||!['','today','recent','expiring'].includes(period)||!['','popular'].includes(sort)||!Number.isSafeInteger(limit)||limit<1||limit>200)return json({error:'筛选参数无效'},400);
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const where=["active=1","(expires IS NULL OR expires>?)","(?='' OR category=?)","(?='' OR source=?)",publicBenefitGuard()],args=[t,category,category,source,source];
 if(channel)where.push(channel==='ai'?"category='ai'":channel==='side'?"category IN ('cloud','software')":"category IN ('ai','cloud','software')");
 if(tag){const tail="substr(conditions,instr(conditions,char(10)||'标签：')+length(char(10)||'标签：'))";where.push("EXISTS (SELECT 1 FROM json_each(CASE WHEN instr(conditions,char(10)||'标签：')>0 AND json_valid("+tail+") THEN "+tail+" ELSE '[]' END) WHERE value=?)");args.push(tag)}
 for(const word of words){where.push("instr(lower(title||' '||provider||' '||summary||' '||conditions),?)>0");args.push(word)}
 if(kind){where.push('conditions LIKE ?');args.push(kind==='free'?'上游标为直接免费。%':'上游标为有条件免费。%')}
 if(period==='today'){const midnight=Math.floor((t+28800)/86400)*86400-28800;where.push('reviewed>=? AND reviewed<=?');args.push(midnight,t)}
 if(period==='recent'){where.push('reviewed>=? AND reviewed<=?');args.push(t-86400,t)}
 if(period==='expiring'){where.push('expires IS NOT NULL AND expires<=?');args.push(t+7*86400)}
 let table='sf_benefits',select='*',order=period==='expiring'?'expires ASC,reviewed DESC,id':'reviewed DESC,id';
 if(sort==='popular'){
  await initClicks(db);
  const cutoff=new Date((t-6*86400)*1000).toISOString().slice(0,10),end=new Date(t*1000).toISOString().slice(0,10);
  table="(SELECT b.*,COALESCE((SELECT SUM(c.clicks) FROM sf_benefit_click_days c WHERE c.bid=b.id AND c.day>=? AND c.day<=?),0) AS clicks_7d FROM sf_benefits b)";
  args.unshift(cutoff,end);where.push('clicks_7d>0');order='clicks_7d DESC,reviewed DESC,id';
 }
 const predicate=where.join(' AND ');
 const count=await q(db,'SELECT COUNT(*) AS total FROM '+table+' WHERE '+predicate,...args).first();
 const r=await q(db,'SELECT '+select+' FROM '+table+' WHERE '+predicate+' ORDER BY '+order+' LIMIT ? OFFSET ?',...args,limit+1,offset).all();
 return json({items:r.results.slice(0,limit).map(x=>present(x,t)),limit,total:count.total,next_offset:r.results.length>limit?offset+limit:null,...(source?{catalog_source:source}:{})});
}
export async function adminBenefits(db,path,method,d,json,t=now(),offset=0){
 if(path==='/api/admin/benefits/drafts'&&method==='GET'){
  try{offset=pageOffset(offset)}catch(e){return json({error:e.message},400)}
  await initBenefitDrafts(db);
  await initBenefitReviews(db);
  const rows=(await q(db,"SELECT d.id,d.payload,d.created,r.decision,r.public_id,r.reviewed AS reviewed_at FROM sf_benefit_drafts d LEFT JOIN sf_benefit_draft_reviews r ON r.id=d.id ORDER BY d.created DESC,d.id LIMIT 51 OFFSET ?",offset).all()).results;
  return json({items:rows.slice(0,50).map(x=>({id:x.id,created:x.created,...JSON.parse(x.payload),decision:x.decision,public_id:x.public_id,reviewed_at:x.reviewed_at})),next_offset:rows.length>50?offset+50:null});
 }
 await initBenefits(db);
 if(path==='/api/admin/benefits/drafts/review'&&method==='POST'){
  if(typeof d?.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(d.id)||!['approve','reject'].includes(d.decision)||typeof d.note!=='string'||d.note.trim().length<10||d.note.length>1000)return json({error:'须填写审核决定和依据'},400);
  await initBenefitDrafts(db);
  await initBenefitReviews(db);
  const draft=await q(db,'SELECT payload FROM sf_benefit_drafts WHERE id=?',d.id).first();
  if(!draft)return json({error:'待审候选不存在'},404);
  const prior=await q(db,'SELECT decision,public_id FROM sf_benefit_draft_reviews WHERE id=?',d.id).first();
  if(prior)return json({error:'已审核，不重复发布',...prior},409);
  if(d.decision==='reject'){
   await q(db,"INSERT INTO sf_benefit_draft_reviews VALUES(?,'reject',?,NULL,?) ON CONFLICT(id) DO NOTHING",d.id,d.note.trim(),t).run();
   return json({id:d.id,state:'rejected'});
  }
  const raw=JSON.parse(draft.payload);
  if(!['source_checked','conditions_checked','rights_checked','quality_checked'].every(k=>d[k]===true)||!Array.isArray(d.resolved)||!raw.missing.every(x=>d.resolved.includes(x)))return json({error:'请核对官方来源、领取条件、许可、质量并解决全部待核验项'},400);
  // Preserve the original draft and allow the operator to record verified conditions instead of publishing stale uncertainty.
  let b;try{b=validateBenefit({...raw,...(d.conditions!==undefined?{conditions:d.conditions}:{}),reviewed:true,promoted:false},t)}catch(e){return json({error:e.message},400)}
  const id=crypto.randomUUID();
  const result=await db.batch([
   q(db,"INSERT INTO sf_benefits SELECT ?,?,?,?,?,?,?,?,?,?,?,1 WHERE NOT EXISTS(SELECT 1 FROM sf_benefit_draft_reviews WHERE id=?) AND NOT EXISTS(SELECT 1 FROM sf_benefits WHERE source=? AND title=?)",id,b.title,b.provider,b.summary,b.conditions,b.category,b.source,b.claim,b.promoted,b.expires,t,d.id,b.source,b.title),
   q(db,"INSERT INTO sf_benefit_draft_reviews SELECT ?,'approve',?,?,? WHERE EXISTS(SELECT 1 FROM sf_benefits WHERE id=?) ON CONFLICT(id) DO NOTHING",d.id,d.note.trim(),id,t,id)
  ]);
  return result[1].meta.changes?json({id:d.id,public_id:id,state:'published'},201):json({error:'已审核或公开目录已有相同资源'},409);
 }
 if(path==='/api/admin/benefits'&&method==='GET'){
  try{offset=pageOffset(offset)}catch(e){return json({error:e.message},400)}
  await initClicks(db);
  const cutoff=new Date((t-29*86400)*1000).toISOString().slice(0,10);
  const rows=await q(db,'SELECT b.*,COALESCE((SELECT SUM(c.clicks) FROM sf_benefit_click_days c WHERE c.bid=b.id AND c.day>=?),0) clicks_30d FROM sf_benefits b ORDER BY b.reviewed DESC,b.id LIMIT 201 OFFSET ?',cutoff,offset).all();
  return json({items:rows.results.slice(0,200),next_offset:rows.results.length>200?offset+200:null,metric:'Recorded outbound click events; not unique people, confirmed claims or commissions'});
 }
 if(method!=='POST')return json({error:'不支持此操作'},405);
 if(path==='/api/admin/benefits/save'){
   let b;try{b=validateBenefit(d,t)}catch(e){return json({error:e.message},400)}
   const editing=d.id!=null&&d.id!=='';
   if(editing&&(typeof d.id!=='string'||!idPattern.test(d.id)))return json({error:'编号无效'},400);
   const args=[b.title,b.provider,b.summary,b.conditions,b.category,b.source,b.claim,b.promoted,b.expires,t];
   if(editing){const r=await q(db,'UPDATE sf_benefits SET title=?,provider=?,summary=?,conditions=?,category=?,source=?,claim=?,promoted=?,expires=?,reviewed=? WHERE id=?',...args,d.id).run();return r.meta.changes?json({ok:true,id:d.id}):json({error:'资源不存在'},404)}
   const id=crypto.randomUUID(),r=await q(db,'INSERT INTO sf_benefits VALUES(?,?,?,?,?,?,?,?,?,?,?,1)',id,...args).run();
   return r.meta.changes?json({ok:true,id},201):json({error:'资源库已达到容量上限'},409);
 }
 if(path==='/api/admin/benefits/status'){
   if(typeof d.id!=='string'||!idPattern.test(d.id)||typeof d.active!=='boolean')return json({error:'请求无效'},400);
   if(d.active){
    const row=await q(db,'SELECT promoted,expires FROM sf_benefits WHERE id=?',d.id).first();if(!row)return json({error:'资源不存在'},404);
    if(row.expires!==null&&row.expires<=t)return json({error:'资源已过期，请更新有效期并重新核实'},409);
    if(d.reviewed!==true||(row.promoted&&d.promotion_confirmed!==true))return json({error:'重新发布前请复核官方条件及推广授权'},400);
    const r=await q(db,'UPDATE sf_benefits SET active=1,reviewed=? WHERE id=? AND (expires IS NULL OR expires>?) AND (promoted=0 OR ?=1)',t,d.id,t,d.promotion_confirmed===true?1:0).run();return r.meta.changes?json({ok:true}):json({error:'资源状态已变化，请重新核实'},409);
   }
   const r=await q(db,'UPDATE sf_benefits SET active=0 WHERE id=?',d.id).run();
   return r.meta.changes?json({ok:true}):json({error:'资源不存在'},404);
 }
 return json({error:'操作不存在'},404);
}

async function initPersonal(db){
 await initBenefits(db);
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_benefit_saves(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,bid TEXT NOT NULL REFERENCES sf_benefits(id) ON DELETE CASCADE,saved INTEGER NOT NULL,PRIMARY KEY(uid,bid))").run();
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_benefit_claim_notes(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,bid TEXT NOT NULL REFERENCES sf_benefits(id) ON DELETE CASCADE,marked INTEGER NOT NULL,PRIMARY KEY(uid,bid))").run();
}
export async function personalBenefits(db,uid,path,method,d,json,t=now()){
 await initPersonal(db);
 if(method==='GET'&&path==='benefit-personal'){
  const [saved,marked,unavailable]=await db.batch([q(db,'SELECT bid FROM sf_benefit_saves WHERE uid=? ORDER BY saved DESC,bid LIMIT 300',uid),q(db,'SELECT bid FROM sf_benefit_claim_notes WHERE uid=? ORDER BY marked DESC,bid LIMIT 300',uid),q(db,'SELECT b.id,CASE WHEN NOT ('+publicBenefitGuard('b.')+') THEN \'安全隔离的福利\' ELSE b.title END AS title,b.provider,b.category,b.expires,b.reviewed,b.active,CASE WHEN b.source=\'https://radar.zichuanlan.top/\' THEN 1 ELSE 0 END AS radar FROM sf_benefits b WHERE (b.active=0 OR (b.expires IS NOT NULL AND b.expires<=?) OR NOT ('+publicBenefitGuard('b.')+')) AND (EXISTS(SELECT 1 FROM sf_benefit_saves s WHERE s.uid=? AND s.bid=b.id) OR EXISTS(SELECT 1 FROM sf_benefit_claim_notes n WHERE n.uid=? AND n.bid=b.id)) ORDER BY b.reviewed DESC,b.id LIMIT 600',t,uid,uid)]);
  if(d?.include==='1'){const active=(await q(db,'SELECT b.* FROM sf_benefits b WHERE b.active=1 AND (b.expires IS NULL OR b.expires>?) AND '+publicBenefitGuard('b.')+' AND (EXISTS(SELECT 1 FROM sf_benefit_saves s WHERE s.uid=? AND s.bid=b.id) OR EXISTS(SELECT 1 FROM sf_benefit_claim_notes n WHERE n.uid=? AND n.bid=b.id)) ORDER BY b.reviewed DESC,b.id LIMIT 600',t,uid,uid).all()).results;return json({saved:saved.results.map(x=>x.bid),marked:marked.results.map(x=>x.bid),unavailable:unavailable.results,active:active.map(x=>present(x,t))})}
  return json({saved:saved.results.map(x=>x.bid),marked:marked.results.map(x=>x.bid),unavailable:unavailable.results});
 }
 if(method!=='POST'||!['benefit-save','benefit-mark'].includes(path))return json({error:'操作不存在'},404);
 if(typeof d.id!=='string'||!idPattern.test(d.id)||typeof d.enabled!=='boolean')return json({error:'请求无效'},400);
 const save=path==='benefit-save',table=save?'sf_benefit_saves':'sf_benefit_claim_notes',stamp=save?'saved':'marked';
 if(!d.enabled){await q(db,'DELETE FROM '+table+' WHERE uid=? AND bid=?',uid,d.id).run();return json({ok:true,enabled:false})}
 const available=await q(db,'SELECT id FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+'',d.id,t).first();
 if(!available)return json({error:'福利已失效或不存在'},404);
 const result=await q(db,'INSERT INTO '+table+'(uid,bid,'+stamp+') SELECT ?,id,? FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+' AND (SELECT COUNT(*) FROM '+table+' WHERE uid=?)<300 ON CONFLICT(uid,bid) DO NOTHING',uid,t,d.id,t,uid).run();
 if(!result.meta.changes&&!await q(db,'SELECT bid FROM '+table+' WHERE uid=? AND bid=?',uid,d.id).first()){const count=await q(db,'SELECT COUNT(*) n FROM '+table+' WHERE uid=?',uid).first();return Number(count.n)>=300?json({error:'记录已达300条，请先清理历史记录'},409):json({error:'福利已失效或不存在'},404)}
 return json({ok:true,enabled:true});
}

async function initClicks(db){
 await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS sf_benefit_click_days(bid TEXT NOT NULL REFERENCES sf_benefits(id) ON DELETE CASCADE,day TEXT NOT NULL,clicks INTEGER NOT NULL,PRIMARY KEY(bid,day))'),db.prepare('CREATE TABLE IF NOT EXISTS sf_benefit_click_minutes(bid TEXT NOT NULL REFERENCES sf_benefits(id) ON DELETE CASCADE,minute INTEGER NOT NULL,clicks INTEGER NOT NULL,PRIMARY KEY(bid,minute))')]);
}
// Store only per-resource daily aggregates. No visitor identifier, IP, or arbitrary destination.
export async function recordBenefitClick(db,d,json,t=now()){
 if(typeof d.id!=='string'||!idPattern.test(d.id))return json({error:'资源编号无效'},400);
 await initBenefits(db);await initClicks(db);
 const minute=Math.floor(t/60);
 const minuteResult=await q(db,'INSERT INTO sf_benefit_click_minutes(bid,minute,clicks) SELECT id,?,1 FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+' ON CONFLICT(bid,minute) DO UPDATE SET clicks=clicks+1 WHERE clicks<120',minute,d.id,t).run();
 if(!minuteResult.meta.changes){const row=await q(db,'SELECT id FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+'',d.id,t).first();return row?json({error:'资源点击统计暂时达到频率上限，领取链接仍可使用'},429):json({error:'福利已失效或不存在'},404)}
 // Minute buckets hold no personal data; prune older buckets on first recorded event in a resource/minute.
 const bucket=await q(db,'SELECT clicks FROM sf_benefit_click_minutes WHERE bid=? AND minute=?',d.id,minute).first();
 if(Number(bucket?.clicks)===1)await q(db,'DELETE FROM sf_benefit_click_minutes WHERE minute<?',minute-60).run();
 const day=new Date(t*1000).toISOString().slice(0,10);
 // A fixed daily resource cap bounds count inflation; these events remain unverified.
 const cutoff=new Date((t-89*86400)*1000).toISOString().slice(0,10);
 if(Number(bucket?.clicks)===1)await q(db,'DELETE FROM sf_benefit_click_days WHERE day<?',cutoff).run();
 const result=await q(db,'INSERT INTO sf_benefit_click_days(bid,day,clicks) SELECT id,?,1 FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+' ON CONFLICT(bid,day) DO UPDATE SET clicks=clicks+1 WHERE clicks<10000',day,d.id,t).run();
 if(!result.meta.changes){const row=await q(db,'SELECT id FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+'',d.id,t).first();return row?json({error:'当日统计已达上限'},429):json({error:'福利已失效或不存在'},404)}
 return json({ok:true});
}

// Resolve the current authorized destination at navigation time, never from caller input.
export async function benefitDestination(db,id,t=now()){
 if(!idPattern.test(id))return null;await initBenefits(db);
 const row=await q(db,'SELECT claim FROM sf_benefits WHERE id=? AND active=1 AND (expires IS NULL OR expires>?) AND '+publicBenefitGuard()+'',id,t).first();
 if(!row)return null;try{return https(row.claim)}catch{return null}
}
