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
 return {items:benefitItems(now).map(x=>({...x,source_check:byId.get(x.id)||null})),notice:'免费额度不是无限资源。申请资格、库存、到期和费用以官方页面及个人账户为准。'};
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
