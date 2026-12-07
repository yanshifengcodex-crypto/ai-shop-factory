// Editorial evidence registry. Reviewed official public pages, not a claim of user eligibility.
// Network checks measure only source availability; never renew the editorial review date.
export const BENEFITS=[
  {
    "id": "cloudflare-workers",
    "provider": "Cloudflare",
    "title": "免费 Serverless 部署",
    "category": "cloud",
    "type": "quota",
    "quota": "Workers Free 每天 100,000 次请求（另有 CPU 等限制）",
    "use": "适合小网站、API、自动化入口。",
    "steps": "注册后选择 Workers Free，使用 workers.dev 域名；勿升级付费套餐。",
    "risk": "海外服务；中国大陆访问质量需实测。",
    "url": "https://developers.cloudflare.com/workers/platform/limits/",
    "reviewed": "2026-12-07"
  },
  {
    "id": "oracle-compute",
    "provider": "Oracle Cloud",
    "title": "Always Free 云主机",
    "category": "cloud",
    "type": "ongoing",
    "quota": "部分计算资源属于 Always Free，实际规格及库存以账户主区域为准",
    "use": "适合自建 Linux 服务与学习部署。",
    "steps": "注册并完成身份/付款方式验证（如要求）；只选 Always Free 合格资源。",
    "risk": "区域容量可能不足，闲置资源可能被回收；不承诺一定领到。",
    "url": "https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm",
    "reviewed": "2026-12-07"
  },
  {
    "id": "tencent-trial",
    "provider": "腾讯云",
    "title": "云服务器及云产品免费试用",
    "category": "cloud",
    "type": "trial",
    "quota": "官方体验馆按产品展示当前试用期限、规格和资格",
    "use": "适合国内网站、小程序及开发测试。",
    "steps": "进入免费体验馆，登录、核对新用户资格、试用期与续费设置后领取。",
    "risk": "试用并非长期免费；到期前备份并核对续费。",
    "url": "https://cloud.tencent.com/act/pro/free",
    "reviewed": "2026-12-07"
  },
  {
    "id": "aliyun-models",
    "provider": "阿里云百炼",
    "title": "部分模型新人免费额度",
    "category": "ai",
    "type": "trial",
    "quota": "按模型、开通时间和账户显示实际额度；有效期政策曾调整",
    "use": "适合文本、图片及其他模型原型。",
    "steps": "在百炼控制台查看模型免费额度，确认支持并启用用完即停。",
    "risk": "未启用用完即停或额度耗尽可能计费；以当期价格页为准。",
    "url": "https://help.aliyun.com/zh/model-studio/new-free-quota",
    "reviewed": "2026-12-07"
  },
  {
    "id": "gemini-api",
    "provider": "Google AI",
    "title": "Gemini API 部分模型免费层",
    "category": "ai",
    "type": "quota",
    "quota": "部分模型提供免费调用层，模型和限额以官方价格页为准",
    "use": "适合文本处理、结构化输出和原型验证。",
    "steps": "核对支持地区与免费层模型，再创建项目；不要默认启用付费计费。",
    "risk": "中国大陆可用性、数据处理条款及配额需核实。",
    "url": "https://ai.google.dev/gemini-api/docs/pricing",
    "reviewed": "2026-12-07"
  },
  {
    "id": "modelscope-cpu",
    "provider": "魔搭 ModelScope",
    "title": "社区 CPU 资源与限额 GPU",
    "category": "ai",
    "type": "quota",
    "quota": "官方资源页列有长期免费 CPU 和限额 GPU 资源",
    "use": "适合模型体验、学习和低成本实验。",
    "steps": "登录魔搭，查看资源使用页及账户的当前资格、限额。",
    "risk": "GPU 不保证立即可用；不要把免费计算资源当成生产 SLA。",
    "url": "https://modelscope.cn/magicube/usage",
    "reviewed": "2026-12-07"
  },
  {
    "id": "supabase-free",
    "provider": "Supabase",
    "title": "免费 PostgreSQL 与后端",
    "category": "data",
    "type": "quota",
    "quota": "Free 项目含 500 MB 数据库；项目数和其他配额见价格页",
    "use": "适合 MVP 数据库、认证和 API。",
    "steps": "选择 Free 项目，核对数据库、流量和停用政策。",
    "risk": "海外服务；免费项目存在限额与暂停政策。",
    "url": "https://supabase.com/pricing",
    "reviewed": "2026-12-07"
  },
  {
    "id": "github-actions",
    "provider": "GitHub",
    "title": "公开仓库自动化免费运行",
    "category": "dev",
    "type": "quota",
    "quota": "标准 GitHub-hosted runner 的公开仓库 Actions 免费；私有仓库规则不同",
    "use": "适合 CI、测试与定时生成任务。",
    "steps": "创建仓库和 Actions 工作流，检查 runner、存储和计费设置。",
    "risk": "非标准 runner、私有仓库超额及部分存储可能收费；遵守使用条款。",
    "url": "https://docs.github.com/en/actions/concepts/billing-and-usage",
    "reviewed": "2026-12-07"
  },
  {
    "id": "github-student",
    "provider": "GitHub Education",
    "title": "学生开发者福利包",
    "category": "learn",
    "type": "eligible",
    "quota": "认证学生可按当前合作伙伴条款领取开发、云及学习权益",
    "use": "适合学生开发、作品集和技术学习。",
    "steps": "使用真实学生资格申请 Education 验证，核对各权益激活条件。",
    "risk": "仅符合资格者；伙伴权益、期限与地域可能变化。",
    "url": "https://education.github.com/pack",
    "reviewed": "2026-12-07"
  }
];
export function benefitItems(now=new Date()){
 const day=now.toISOString().slice(0,10);
 return BENEFITS.map(x=>({...x,review_status:Math.floor((Date.parse(day)-Date.parse(x.reviewed))/86400000)>30?'review_due':'source_reviewed'}));
}
async function initBenefitChecks(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_benefit_checks(id TEXT PRIMARY KEY, checked TEXT NOT NULL, state TEXT NOT NULL)').run();
}
export async function publicBenefits(db,now=new Date()){
 let checks=[];
 if(db){await initBenefitChecks(db);checks=(await db.prepare('SELECT id,checked,state FROM sf_benefit_checks').all()).results}
 const byId=new Map(checks.map(x=>[x.id,x]));
 const items=new Map(benefitItems(now).map(x=>[x.id,x]));
 if(db){
  await initBenefitCatalog(db);
  const rows=(await db.prepare('SELECT id,published,withdrawn FROM sf_benefit_catalog').all()).results;
  for(const row of rows){
   if(row.withdrawn){items.delete(row.id);continue}
   if(!row.published)continue;
   const x=decodeBenefit(row.published);
   if(!x||x.expires&&x.expires<now.toISOString().slice(0,10)){items.delete(row.id);continue}
   items.set(row.id,{...x,review_status:Math.floor((Date.parse(now.toISOString().slice(0,10))-Date.parse(x.reviewed))/86400000)>30?'review_due':'source_reviewed'});
  }
 }
 return {items:[...items.values()].map(x=>({...x,source_check:byId.get(x.id)||null})),notice:'免费额度不是无限资源。申请资格、库存、到期和费用以官方页面及个人账户为准。'};
}
// Fixed official HTTPS URLs only; no redirects, login, application, credential or paid calls.
// Rotate two sources per day to respect the existing free Worker budget.
export async function checkBenefitSources(db,day,fetcher=fetch){
 await initBenefitChecks(db);
 const start=Math.floor(Date.parse(day+'T00:00:00Z')/86400000)*2;
 const picked=[0,1].map(i=>BENEFITS[((start+i)%BENEFITS.length+BENEFITS.length)%BENEFITS.length]);
 const out=[];
 for(const item of picked){
  const existing=await db.prepare('SELECT checked FROM sf_benefit_checks WHERE id=?').bind(item.id).first();
  if(existing?.checked===day)continue;
  let state='unreachable';
  try{const r=await fetcher(item.url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(5000)});state=r.ok?'reachable':r.status>=300&&r.status<400?'redirect':'review_needed'}catch{}
  await db.prepare('INSERT INTO sf_benefit_checks VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,state=excluded.state').bind(item.id,day,state).run();
  out.push({id:item.id,state});
 }
 return out;
}

 
// Platform-owned catalog. Research agents submit drafts through this contract later.
// Published snapshots remain independent of editing. No remote fetches of admin input.
const CATEGORIES=new Set(['cloud','ai','data','dev','learn']);
const TYPES=new Set(['ongoing','quota','trial','eligible']);
const HOSTS=new Set([...BENEFITS.map(x=>new URL(x.url).hostname),'aws.amazon.com','developers.google.com','huggingface.co']);
const ID=/^[a-z0-9][a-z0-9-]{2,39}$/;
const dayFormat=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const nowDay=()=>new Date().toISOString().slice(0,10);
const validString=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
const decodeBenefit=x=>{try{return JSON.parse(x)}catch{return null}};
export async function initBenefitCatalog(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_benefit_catalog(id TEXT PRIMARY KEY,draft TEXT,published TEXT,withdrawn INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL)').run();
}
export function validateBenefitDraft(d){
 if(!d||!ID.test(d.id||'')||!CATEGORIES.has(d.category)||!TYPES.has(d.type))throw Error('分类或资源编号无效');
 for(const [key,n] of Object.entries({provider:80,title:100,quota:300,use:300,steps:500,risk:500,url:1000}))if(!validString(d[key],n))throw Error('资源字段无效：'+key);
 let url;try{url=new URL(d.url)}catch{throw Error('官方地址无效')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||!HOSTS.has(url.hostname))throw Error('仅支持已登记的官方来源');
 const expires=d.expires||null;if(expires&&!dayFormat(expires))throw Error('到期日期无效');
 return {id:d.id,provider:d.provider.trim(),title:d.title.trim(),category:d.category,type:d.type,quota:d.quota.trim(),use:d.use.trim(),steps:d.steps.trim(),risk:d.risk.trim(),url:url.href,expires};
}
export async function catalogAdmin(db){
 await initBenefitCatalog(db);
 const rows=(await db.prepare('SELECT * FROM sf_benefit_catalog ORDER BY updated DESC,id').all()).results;
 const byId=new Map(rows.map(x=>[x.id,{...x,draft:decodeBenefit(x.draft),published:decodeBenefit(x.published)}]));
 for(const seed of BENEFITS){const existing=byId.get(seed.id);if(!existing)byId.set(seed.id,{id:seed.id,draft:null,published:seed,withdrawn:0,version:0,updated:seed.reviewed});else if(!existing.published&&!existing.withdrawn)existing.published=seed}
 return {items:[...byId.values()],allowed_hosts:[...HOSTS]};
}
export async function adminBenefitCatalog(db,path,method,d,json){
 await initBenefitCatalog(db);
 if(method==='GET'&&path==='/api/admin/benefits/catalog')return json(await catalogAdmin(db));
 if(method!=='POST')return json({error:'操作无效'},405);
 if(!d||!ID.test(d.id||'')||!Number.isSafeInteger(d.version)||d.version<0)return json({error:'资源编号或版本无效'},400);
 const existing=await db.prepare('SELECT * FROM sf_benefit_catalog WHERE id=?').bind(d.id).first();
 if((existing?.version||0)!==d.version)return json({error:'资源已更新，请刷新后再操作'},409);
 const seed=BENEFITS.find(x=>x.id===d.id),today=nowDay();
 if(path==='/api/admin/benefits/catalog/draft'){
  let draft;try{draft=validateBenefitDraft(d)}catch(e){return json({error:e.message},400)}
  if(!existing&&(await db.prepare('SELECT COUNT(*) n FROM sf_benefit_catalog').first()).n>=200)return json({error:'目录容量已满'},409);
  const saved=await db.prepare('INSERT INTO sf_benefit_catalog VALUES(?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,version=sf_benefit_catalog.version+1,updated=excluded.updated WHERE sf_benefit_catalog.version=?').bind(d.id,JSON.stringify(draft),seed?JSON.stringify(seed):null,0,today,d.version).run();
  return saved.meta.changes?json({ok:true},201):json({error:'资源已更新，请刷新'},409);
 }
 if(path==='/api/admin/benefits/catalog/publish'){
  if(d.source_checked!==true||d.quota_checked!==true||d.cost_checked!==true)return json({error:'须核对官方来源、资格额度和费用风险'},400);
  const draft=decodeBenefit(existing?.draft);if(!draft)return json({error:'请先保存草稿'},409);
  let item;try{item=validateBenefitDraft(draft)}catch(e){return json({error:e.message},400)}
  if(item.expires&&item.expires<today)return json({error:'资源已经过期，不能发布'},400);
  const r=await db.prepare('UPDATE sf_benefit_catalog SET published=?,draft=NULL,withdrawn=0,version=version+1,updated=? WHERE id=? AND version=?').bind(JSON.stringify({...item,reviewed:today}),today,d.id,d.version).run();
  return r.meta.changes?json({ok:true}):json({error:'资源已更新，请刷新'},409);
 }
 if(path==='/api/admin/benefits/catalog/withdraw'){
  if(d.confirm!==true||(!existing&&!seed))return json({error:'需要确认撤回已存在资源'},400);
  const r=await db.prepare('INSERT INTO sf_benefit_catalog VALUES(?,NULL,?,1,1,?) ON CONFLICT(id) DO UPDATE SET withdrawn=1,version=sf_benefit_catalog.version+1,updated=excluded.updated WHERE sf_benefit_catalog.version=?').bind(d.id,seed?JSON.stringify(seed):null,today,d.version).run();
  return r.meta.changes?json({ok:true}):json({error:'资源已更新，请刷新'},409);
 }
 return json({error:'操作无效'},404);
}


// Private account collection. Only current published benefits can be returned or saved.
// Public catalog remains anonymous; guest storage is never silently imported.
export async function benefitBookmarks(db,uid,path,method,d,json){
 await db.prepare('CREATE TABLE IF NOT EXISTS sf_benefit_bookmarks(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,benefit TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(uid,benefit))').run();
 const published=new Set((await publicBenefits(db)).items.map(x=>x.id));
 const list=async()=>(await db.prepare('SELECT benefit FROM sf_benefit_bookmarks WHERE uid=? ORDER BY created DESC,benefit LIMIT 100').bind(uid).all()).results.map(x=>x.benefit).filter(id=>published.has(id));
 if(method==='GET'&&path==='benefit-bookmarks')return json({items:await list(),limit:100});
 if(method!=='POST')return json({error:'操作无效'},405);
 const isId=id=>typeof id==='string'&&ID.test(id);
 if(path==='benefit-bookmarks'&&(!isId(d?.id)||typeof d.saved!=='boolean'))return json({error:'收藏参数无效'},400);
 if(path==='benefit-bookmarks-import'&&(d?.confirm!==true||!Array.isArray(d.ids)||d.ids.length<1||d.ids.length>20||!d.ids.every(isId)))return json({error:'须确认导入，每次最多20条'},400);
 if(!['benefit-bookmarks','benefit-bookmarks-import'].includes(path))return json({error:'操作无效'},404);
 const stored=(await db.prepare('SELECT benefit FROM sf_benefit_bookmarks WHERE uid=?').bind(uid).all()).results;
 const cleanup=stored.filter(x=>!published.has(x.benefit)).map(x=>db.prepare('DELETE FROM sf_benefit_bookmarks WHERE uid=? AND benefit=?').bind(uid,x.benefit));
 if(cleanup.length)await db.batch(cleanup);
 const insert=id=>db.prepare('INSERT INTO sf_benefit_bookmarks SELECT ?,?,? WHERE (SELECT COUNT(*) FROM sf_benefit_bookmarks WHERE uid=?)<100 ON CONFLICT(uid,benefit) DO NOTHING').bind(uid,id,Math.floor(Date.now()/1000),uid);
 if(path==='benefit-bookmarks'){
  if(d.saved&&!published.has(d.id))return json({error:'该资源已下架或过期'},409);
  if(d.saved)await insert(d.id).run();else await db.prepare('DELETE FROM sf_benefit_bookmarks WHERE uid=? AND benefit=?').bind(uid,d.id).run();
  const items=await list();if(d.saved&&!items.includes(d.id))return json({error:'收藏已达上限'},409);
  return json({items,limit:100});
 }
 const ids=[...new Set(d.ids)],eligible=ids.filter(id=>published.has(id));
 if(eligible.length)await db.batch(eligible.map(insert));
 const items=await list();return json({items,limit:100,accepted:ids.filter(id=>items.includes(id)).length,requested:ids.length});
}
