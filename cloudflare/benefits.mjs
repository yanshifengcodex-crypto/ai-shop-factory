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
    "reviewed": "2026-12-07",
    "eligibility": "适合需要轻量网站、API 或自动化入口的开发者；须符合 Cloudflare 账户及服务条款。",
    "requirements": "先核对支持地区、Free 套餐及 CPU、请求量限制；是否需要额外验证以账户页面为准。",
    "guide": "进入官方限制说明，确认免费计划与所需功能。\n在控制台创建 Worker，选择 Free 计划并核对计费选项。\n使用 workers.dev 提供的地址部署最小测试服务。\n查看用量统计与限制，确认未添加需要单独计费的产品。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合能够管理 Linux 云主机、符合账户与区域资格的用户；不保证有可用库存。",
    "requirements": "提前核对身份及支付方式验证要求、主区域与 Always Free 合格资源。",
    "guide": "阅读 Always Free 官方文档，核对当前合格规格和配额。\n注册并按照官方要求完成验证，选择符合条件的主区域。\n创建实例前确认计算、存储和网络均在免费范围内。\n设置用量监控并备份数据，核对闲置回收与超额收费条款。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合国内开发测试，是否属于可领取的新用户以官方活动及账户资格为准。",
    "requirements": "登录腾讯云账户，核对实名认证、活动资格、免费期限和续费规则。",
    "guide": "进入官方免费体验馆，选择需要的云产品。\n核对账户实际可领取规格、期限、流量和费用条件。\n确认订单费用与续费选项后按官方流程开通。\n记录到期日、备份数据，避免到期后产生未预期费用。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合做 AI 原型的开发者；实际赠送额度与模型、账户和开通时间有关。",
    "requirements": "使用合规账户开通百炼；先核对免费额度、有效期和用完即停设置。",
    "guide": "在官方额度说明中找到计划使用的模型。\n进入控制台确认当前账户可用额度与到期时间。\n确认用完即停等费用保护后，再创建 API Key 并妥善保管。\n用小请求验证功能，持续检查用量和账单；不要在公开网页粘贴密钥。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合在官方支持地区开展原型实验的开发者；不同模型免费层与条款不同。",
    "requirements": "核对支持地区、模型价格、速率限制及数据处理条款。",
    "guide": "阅读官方价格页，区分免费层和付费层。\n确认账户所在地及项目符合官方支持条件。\n选择免费层可用模型，使用最小测试请求验证；避免启用未确认的付费计费。\n查看额度和数据使用条款，不发送未经授权的敏感信息。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合学习、模型体验与低成本实验；免费 GPU 资源受资格和配额限制。",
    "requirements": "准备魔搭账户，查看资源管理页中的可用 CPU、GPU 与使用限制。",
    "guide": "进入官方资源使用页，确认当前账户实际配额。\n根据任务选择可用的 CPU 或限额 GPU 资源。\n先运行小规模样例，记录资源占用和剩余时长。\n停止不再使用的任务，保存产物，避免把限额资源当生产服务。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合验证小型应用、数据库和认证功能；免费项目资源受额度及停用政策限制。",
    "requirements": "先核对免费计划项目数、数据库容量、流量以及暂停政策。",
    "guide": "打开官方价格页，确认 Free 计划的适用范围。\n创建免费项目前确认套餐及是否需要额外付费功能。\n创建最小数据库与测试应用，配置正确的数据访问权限。\n监控容量、流量及项目活动状态，定期导出重要数据。"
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
    "reviewed": "2026-12-07",
    "eligibility": "适合自动化构建与测试；公开仓库的标准 GitHub 托管 runner 与私有仓库计费规则不同。",
    "requirements": "准备仓库并阅读 Actions 计费说明，确认代码公开不会泄露个人信息或密钥。",
    "guide": "确认仓库可见性及所需 runner 的官方计费规则。\n先创建简单的构建或测试工作流。\n使用标准 runner 验证一次任务并查看运行时间和存储用量。\n避免将密钥写进代码或日志，控制产物保留时间与任务频率。"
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
    "reviewed": "2026-12-07",
    "eligibility": "仅适用于符合 GitHub Education 官方学生资格及各合作伙伴条件的用户。",
    "requirements": "准备真实有效的学生证明；不符合资格者不应申请。",
    "guide": "阅读 GitHub Education 官方福利包与资格条件。\n按官方流程使用真实学生身份申请验证。\n通过后逐项阅读合作伙伴的地区、期限与激活规则。\n只领取实际需要的权益，到期前复核续费及迁移安排。"
  },
  {
    "id": "cloudflare-d1",
    "provider": "Cloudflare D1",
    "title": "免费 SQLite 数据库",
    "category": "data",
    "type": "quota",
    "quota": "Workers Free 每日500万行读取、10万行写入；其他容量限制见官方价格页。",
    "use": "轻量应用的数据持久化、学习 SQL 和后端原型。",
    "steps": "在 Free 计划下创建 D1，绑定测试 Worker，监控行读取与写入量。",
    "risk": "免费层达到每日限制后查询会失败；索引维护也可能消耗写入额度。勿误将行数当成请求数。",
    "url": "https://developers.cloudflare.com/d1/platform/pricing/",
    "reviewed": "2026-12-08",
    "eligibility": "符合 Cloudflare 账户和服务条件、使用 Workers Free 的开发者。",
    "requirements": "先核对数据库容量、单次调用查询限制和日配额；备份数据。",
    "guide": "阅读官方价格与限制说明，确认 Free 计划。\n在控制台创建 D1 测试数据库，绑定现有 Worker。\n建小表并执行少量读写，确认账户和数据隔离。\n使用索引减少扫描，监控每日行数并定期导出备份。"
  },
  {
    "id": "google-e2-micro",
    "provider": "Google Cloud",
    "title": "指定区域 e2-micro 免费层",
    "category": "cloud",
    "type": "quota",
    "quota": "合格美国区域每月提供一个非抢占式 e2-micro 等效时长；另有标准磁盘与流量条件。",
    "use": "适合低负载 Linux 学习实验；不是无条件零成本生产服务器。",
    "steps": "先核对结算账户资格、区域、实例规格、磁盘、公网 IP 与流量价格，再决定是否开通。",
    "risk": "需要结算账户；外部 IPv4、超额流量、错误区域或规格可能收费。预算提醒不是硬性停费开关。",
    "url": "https://docs.cloud.google.com/free/docs/free-cloud-features?hl=zh-CN",
    "reviewed": "2026-12-08",
    "eligibility": "仅适用符合 Google Cloud 免费层资格、位于指定支持区域的账户。",
    "requirements": "确认账户结算状态，核对 us-west1、us-central1、us-east1 对应资源的具体免费条件；不能接受潜在费用时不要开通。",
    "guide": "阅读官方免费层及实例网络计费文档。\n核对控制台所示规格、区域、磁盘、公网地址与预计费用。\n仅在明确接受计费条件后创建最小测试实例。\n监控账单，结束实验后删除不再需要的实例、磁盘和地址。"
  },
  {
    "id": "github-pages",
    "provider": "GitHub Pages",
    "title": "公开仓库免费静态站点",
    "category": "dev",
    "type": "quota",
    "quota": "GitHub Free 公开仓库可用 Pages；站点大小、构建和流量有官方限制。",
    "use": "开源项目文档、个人作品集和非商业学习展示。",
    "steps": "创建合适的公开仓库，选择 Pages 发布来源，部署静态页面。",
    "risk": "不可用于运营网上生意、电商、以商业交易或商业 SaaS 为主的网站；勿处理密码、信用卡等敏感数据。",
    "url": "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "reviewed": "2026-12-08",
    "eligibility": "符合 GitHub Pages 使用条款的公开仓库与非商业展示项目。",
    "requirements": "确保代码及资料可以公开，检查站点容量、构建频率和流量限制。",
    "guide": "核对官方用途限制，确认是文档或非商业展示项目。\n在公开仓库准备不含密钥的静态 HTML 和资源。\n在 Pages 设置选择发布分支，等待部署完成。\n访问公开地址检查效果，定期检查构建与流量限制。"
  },
  {
    "id": "hf-static-spaces",
    "provider": "Hugging Face",
    "title": "免费 Static Spaces 演示页",
    "category": "dev",
    "type": "ongoing",
    "quota": "Static Spaces 对所有用户免费；计算型 Gradio 或 Docker Spaces 通常需要付费计划。",
    "use": "适合纯前端模型展示、项目介绍与浏览器内交互演示。",
    "steps": "选择 Static SDK，发布静态前端；不要把免费静态空间误当成免费模型推理后端。",
    "risk": "静态托管不含服务器推理；新建计算型空间及升级硬件可能产生费用。核对服务条款和内容公开范围。",
    "url": "https://huggingface.co/docs/hub/spaces-overview",
    "reviewed": "2026-12-08",
    "eligibility": "具备合规 Hugging Face 账户、无需服务器端计算的演示项目。",
    "requirements": "准备静态前端代码，确认没有模型密钥、敏感文件或需要后端的依赖。",
    "guide": "阅读 Spaces 官方文档，区分静态与计算型空间。\n创建 Static SDK 空间，确认未选用收费计算资源。\n上传可在浏览器独立运行的静态页面。\n验证公开页面与隐私边界；需模型 API 时单独核对该服务计费。"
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
 const optional={};for(const [key,max] of [['eligibility',300],['requirements',400]]){
  const v=d[key]??'';if(typeof v!=='string'||v.trim()&&!validString(v,max))throw Error('资源字段无效：'+key);optional[key]=v.trim();
 }
 const rawGuide=d.guide??'';if(typeof rawGuide!=='string'||rawGuide.length>1800)throw Error('领取指南过长或格式无效');
 const lines=rawGuide.replace(/\r\n/g,'\n').split('\n').map(x=>x.trim()).filter(Boolean);
 if(lines.length>8||lines.some(x=>!validString(x,300)))throw Error('领取指南最多8步，每步最多300字');
 optional.guide=lines.join('\n');
 return {id:d.id,provider:d.provider.trim(),title:d.title.trim(),category:d.category,type:d.type,quota:d.quota.trim(),use:d.use.trim(),steps:d.steps.trim(),risk:d.risk.trim(),url:url.href,expires,...optional};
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
  const r=await db.prepare('UPDATE sf_benefit_catalog SET published=?,draft=NULL,withdrawn=0,version=version+1,updated=? WHERE id=? AND version=?').bind(JSON.stringify({...item,reviewed:today,published_at:Date.now()}),today,d.id,d.version).run();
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
 if(path==='benefit-bookmarks-remove'){
  if(d?.confirm!==true||!Array.isArray(d.ids)||d.ids.length<1||d.ids.length>100||!d.ids.every(isId))return json({error:'请确认批量取消收藏，最多100项'},400);
  const ids=[...new Set(d.ids)];let removed=0;
  for(let i=0;i<ids.length;i+=40){const chunk=ids.slice(i,i+40);const r=await db.prepare('DELETE FROM sf_benefit_bookmarks WHERE uid=? AND benefit IN ('+chunk.map(()=>'?').join(',')+')').bind(uid,...chunk).run();removed+=Number(r.meta.changes||0)}
  return json({items:await list(),limit:100,removed});
 }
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


// Users record their own progress; neither a click nor a self-report verifies eligibility.
const PROGRESS=new Set(['applying','claimed','blocked','none']);
const ISSUES=new Set(['expired','broken_link','unexpected_cost','eligibility_changed','guide_outdated','other']);
export async function initBenefitActivity(db){
 await db.batch([
  'CREATE TABLE IF NOT EXISTS sf_benefit_progress(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,benefit TEXT NOT NULL,state TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(uid,benefit))',
  'CREATE TABLE IF NOT EXISTS sf_benefit_reports(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,benefit TEXT NOT NULL,reason TEXT NOT NULL,updated INTEGER NOT NULL,reviewed INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid,benefit))',
  'CREATE INDEX IF NOT EXISTS sf_benefit_reports_pending ON sf_benefit_reports(reviewed,benefit,reason)'
 ].map(s=>db.prepare(s)));
}
export async function benefitActivitySummary(db){
 if(!db)return {};
 await initBenefitActivity(db);
 const rows=(await db.prepare("SELECT benefit,state,COUNT(*) n FROM sf_benefit_progress WHERE state IN ('claimed','blocked') GROUP BY benefit,state").all()).results;
 const out=Object.create(null);
 for(const r of rows){if(r.n<3)continue;(out[r.benefit]??={})[r.state]=r.n}
 return out;
}
export async function userBenefitActivity(db,uid,path,method,d,json){
 await initBenefitActivity(db);
 const active=new Set((await publicBenefits(db)).items.map(x=>x.id));
 const list=async()=>({progress:(await db.prepare('SELECT benefit id,state,updated FROM sf_benefit_progress WHERE uid=? ORDER BY updated DESC LIMIT 100').bind(uid).all()).results.map(x=>({...x,available:active.has(x.id)})),reports:(await db.prepare('SELECT benefit id,reason,updated,reviewed FROM sf_benefit_reports WHERE uid=? ORDER BY updated DESC LIMIT 50').bind(uid).all()).results.map(x=>({...x,available:active.has(x.id)}))});
 if(method==='GET'&&path==='benefit-activity')return json(await list());
 if(method!=='POST')return json({error:'操作无效'},405);
 if(typeof d?.id!=='string'||!ID.test(d.id))return json({error:'福利编号无效'},400);
 const now=Date.now();
 if(path==='benefit-progress'){
  if(!PROGRESS.has(d.state))return json({error:'领取状态无效'},400);
  if(d.state==='none'){await db.prepare('DELETE FROM sf_benefit_progress WHERE uid=? AND benefit=?').bind(uid,d.id).run();return json(await list())}
  if(!active.has(d.id))return json({error:'该福利已下架或过期'},409);
  const r=await db.prepare('INSERT INTO sf_benefit_progress SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM sf_benefit_progress WHERE uid=? AND benefit=?) OR (SELECT COUNT(*) FROM sf_benefit_progress WHERE uid=?)<100 ON CONFLICT(uid,benefit) DO UPDATE SET state=excluded.state,updated=excluded.updated').bind(uid,d.id,d.state,now,uid,d.id,uid).run();
  if(!r.meta.changes)return json({error:'领取记录已达100条'},409);
  return json(await list());
 }
 if(path==='benefit-report'){
  if(!ISSUES.has(d.reason)||d.confirm!==true)return json({error:'请选择问题类型并确认反馈真实'},400);
  if(!active.has(d.id))return json({error:'该福利已下架或过期'},409);
  const old=await db.prepare('SELECT reason,reviewed FROM sf_benefit_reports WHERE uid=? AND benefit=?').bind(uid,d.id).first();
  if(old?.reason===d.reason&&!old.reviewed)return json(await list());
  const r=await db.prepare('INSERT INTO sf_benefit_reports SELECT ?,?,?,?,0 WHERE EXISTS(SELECT 1 FROM sf_benefit_reports WHERE uid=? AND benefit=?) OR (SELECT COUNT(*) FROM sf_benefit_reports WHERE uid=?)<50 ON CONFLICT(uid,benefit) DO UPDATE SET reason=excluded.reason,updated=excluded.updated,reviewed=0').bind(uid,d.id,d.reason,now,uid,d.id,uid).run();
  if(!r.meta.changes)return json({error:'反馈记录已达50条'},409);
  return json(await list());
 }
 return json({error:'操作无效'},404);
}
export async function adminBenefitReports(db,path,method,d,json){
 await initBenefitActivity(db);
 if(method==='GET'&&path==='/api/admin/benefits/reports'){
  const rows=(await db.prepare('SELECT benefit id,reason,COUNT(*) n,MAX(updated) latest FROM sf_benefit_reports WHERE reviewed=0 GROUP BY benefit,reason ORDER BY latest DESC LIMIT 200').all()).results;
  const progress=(await db.prepare('SELECT benefit id,state,COUNT(*) n FROM sf_benefit_progress GROUP BY benefit,state ORDER BY benefit,state LIMIT 600').all()).results;
  return json({items:rows,progress});
 }
 if(method==='POST'&&path==='/api/admin/benefits/reports/review'){
  if(typeof d?.id!=='string'||!ID.test(d.id)||!ISSUES.has(d.reason)||!Number.isSafeInteger(d.latest)||d.latest<=0||d.confirm!==true)return json({error:'须确认已核对相关反馈'},400);
  const r=await db.prepare('UPDATE sf_benefit_reports SET reviewed=1 WHERE benefit=? AND reason=? AND reviewed=0 AND updated<=?').bind(d.id,d.reason,d.latest).run();
  return json({ok:true,reviewed:r.meta.changes});
 }
 return json({error:'操作无效'},404);
}
