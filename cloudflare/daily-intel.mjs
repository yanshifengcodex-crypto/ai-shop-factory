// Autonomous editorial lane: fixed official sources, bounded reads, no model or paid APIs.
// The only automatic publications are factual release notices with original bounded practice plans.
// External release text is never copied, executed or interpreted as an instruction.
import {initEditorial,validateEditorial} from './editorial.mjs';
export const DAILY_INTEL_CRON='17 0 * * *';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const MAX_BYTES=128*1024,DAY=86400000;
export const WATCH=[
 {repo:'Stirling-Tools/Stirling-PDF',name:'Stirling PDF',audience:'文档整理服务者',problem:'客户交付的PDF需要合并、分页与检查',action:'准备三份自制的非敏感PDF，分别测试合并、重新排序及输出打开；记录页数是否准确、文件大小与实际耗时。只在授权环境操作，全部通过再询问目标用户是否经常遇到此问题。'},
 {repo:'formbricks/formbricks',name:'Formbricks',audience:'独立产品创作者',problem:'需要验证用户真正关心的功能',action:'用三个虚构反馈场景设计一个两题问卷，检查提交、结果导出与空值处理；取得同意后邀请一位目标用户试答。记录具体问题而非只统计点赞，不购买流量。'},
 {repo:'activepieces/activepieces',name:'Activepieces',audience:'个人自动化服务者',problem:'重复复制客户需求到任务表',action:'用三个虚构订单设计输入、校验、输出步骤；在授权环境验证正常、缺字段、重复订单三种情况。记录人工与流程耗时、失败处理和恢复方法，未通过不接真实订单。'},
 {repo:'nocodb/nocodb',name:'NocoDB',audience:'小团队资料管理者',problem:'客户记录散落在多份表格',action:'准备五条虚构客户记录，设计状态、负责人、交付日字段。验证新增、筛选、导出及重复项处理；先用本地或授权测试环境检查权限，再评估实际维护成本。'},
 {repo:'actualbudget/actual',name:'Actual Budget',audience:'副业成本管理者',problem:'试做项目的收入、支出与未结算款混淆',action:'用六笔虚构收支检查导入、分类、重复记账与退款；手工核对期末余额，明确待收款不算到账。只使用样例数据，不连接真实银行账户。'},
 {repo:'docusealco/docuseal',name:'DocuSeal',audience:'自由职业交付者',problem:'版本确认和交付确认容易遗漏',action:'制作一份明确标注为测试的虚构交付确认单，使用自己的测试身份检查字段、签署流程及下载留档。它不是实际合同或法律效力验证；确认适用法律与许可前不接真实签约业务。'}
];
function validTag(v){return typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._+-]{0,79}$/.test(v)}
function safeDay(t){return new Date(t).toISOString().slice(0,10)}
export function watchFor(day){const start=(Math.floor(Date.parse(day+'T00:00:00Z')/DAY)*2)%WATCH.length;return [WATCH[start],WATCH[(start+1)%WATCH.length]]}
async function readBounded(res){
 if(!res.ok)throw Error('http-'+res.status);
 if(Number(res.headers.get('Content-Length')||0)>MAX_BYTES)throw Error('response-limit');
 const reader=res.body?.getReader();if(!reader)throw Error('empty-response');
 const chunks=[];let n=0;try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>MAX_BYTES)throw Error('response-limit');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(n);let off=0;for(const chunk of chunks){bytes.set(chunk,off);off+=chunk.length}
 return JSON.parse(new TextDecoder().decode(bytes));
}
export async function releaseFor(rule,now,fetcher=fetch){
 const endpoint='https://api.github.com/repos/'+rule.repo+'/releases/latest';
 const res=await fetcher(endpoint,{headers:{Accept:'application/vnd.github+json','User-Agent':'SideDo-daily-intel','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(10000)});
 const data=await readBounded(res),tag=data?.tag_name,published=data?.published_at,stamp=Date.parse(published);
 if(data?.draft!==false||data?.prerelease!==false||!validTag(tag)||typeof published!=='string'||!Number.isFinite(stamp)||stamp>now||stamp<now-21*DAY)return null;
 const expected='https://github.com/'+rule.repo+'/releases/tag/'+tag;
 if(data.html_url!==expected)return null;
 const day=safeDay(now),releaseDay=safeDay(stamp);
 const article=validateEditorial({category:'guide',title:rule.name+' '+tag+'：'+rule.problem+'的试做思路',summary:'GitHub 官方仓库发布了稳定版本 '+tag+'（'+releaseDay+'）。适合'+rule.audience+'关注；这里只确认版本与发布日期，不声称已试用新功能。',action:rule.action+' 建议先控制在1小时内、额外软件预算0元；若需付费、外部授权或部署成本超预算则停止。',risk:'未实测安装、运行、商业需求或收益。开源仓库不等于免费商用，使用前核对当前许可证、官方价格、网络和数据权限。不转售第三方软件，不含推广链接。',source:expected,source_label:'GitHub 官方发布 · 多鱼自动研究',day});
 return {repo:rule.repo,tag,release_day:releaseDay,article};
}
async function init(db){await db.batch([
 db.prepare("CREATE TABLE IF NOT EXISTS sf_daily_intel_runs(day TEXT PRIMARY KEY,state TEXT NOT NULL,started INTEGER NOT NULL,finished INTEGER,checked INTEGER NOT NULL DEFAULT 0,candidates INTEGER NOT NULL DEFAULT 0,published INTEGER NOT NULL DEFAULT 0,detail TEXT NOT NULL DEFAULT '[]')"),
 db.prepare("CREATE TABLE IF NOT EXISTS sf_daily_intel_items(source TEXT PRIMARY KEY,article TEXT NOT NULL UNIQUE,day TEXT NOT NULL,repo TEXT NOT NULL,release_day TEXT NOT NULL)")
]);await initEditorial(db)}
export async function dailyIntel(db,env,now=Date.now(),fetcher=fetch){
 const day=safeDay(now),started=Math.floor(now/1000);
 if(env.SHOP_DAILY_INTEL!=='1')return {day,state:'disabled',published:0};
 await init(db);
 const lock=await q(db,"INSERT INTO sf_daily_intel_runs(day,state,started) VALUES(?,'running',?) ON CONFLICT(day) DO NOTHING",day,started).run();
 if(!lock.meta.changes)return {...await q(db,'SELECT * FROM sf_daily_intel_runs WHERE day=?',day).first(),duplicate:true};
 const rules=watchFor(day),results=await Promise.all(rules.map(async rule=>{try{const item=await releaseFor(rule,now,fetcher);return {repo:rule.repo,state:item?'eligible':'no-fresh-release',item}}catch(e){return {repo:rule.repo,state:'source-unavailable',item:null}}}));
 const candidates=results.filter(x=>x.item).map(x=>x.item);
 const detail=results.map(({repo,state,item})=>({repo,state,...(item?{release_day:item.release_day,tag:item.tag}:{})}));
 const tasks=[];
 for(const x of candidates){
  const a=x.article,id=crypto.randomUUID();
  tasks.push(q(db,"INSERT INTO sf_editorial SELECT ?,?,?,?,?,?,?,?,?, 'published',?,? WHERE (SELECT COUNT(*) FROM sf_editorial)<200 AND NOT EXISTS(SELECT 1 FROM sf_editorial WHERE source=?) AND NOT EXISTS(SELECT 1 FROM sf_daily_intel_items WHERE source=? OR (repo=? AND day>=?)) ON CONFLICT(source,title) DO NOTHING",id,a.category,a.title,a.summary,a.action,a.risk,a.source,a.source_label,a.day,started,started,a.source,a.source,x.repo,safeDay(now-7*DAY)));
  tasks.push(q(db,"INSERT INTO sf_daily_intel_items SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='published') ON CONFLICT(source) DO NOTHING",a.source,id,day,x.repo,x.release_day,id));
 }
 const checked=results.filter(x=>x.state!=='source-unavailable').length;
 tasks.push(q(db,"UPDATE sf_daily_intel_runs SET state=CASE WHEN (SELECT COUNT(*) FROM sf_daily_intel_items WHERE day=?)>0 THEN 'published' WHEN ?=0 THEN 'sources-unavailable' ELSE 'no-new-content' END,finished=?,checked=?,candidates=?,published=(SELECT COUNT(*) FROM sf_daily_intel_items WHERE day=?),detail=? WHERE day=? AND state='running'",day,checked,Math.floor(Date.now()/1000),checked,candidates.length,day,JSON.stringify(detail),day));
 try{await db.batch(tasks)}catch(e){await q(db,"UPDATE sf_daily_intel_runs SET state='storage-failed',finished=? WHERE day=? AND state='running'",Math.floor(Date.now()/1000),day).run();throw e}
 return await q(db,'SELECT * FROM sf_daily_intel_runs WHERE day=?',day).first();
}
export async function dailyIntelStatus(db,env,json){
 await init(db);
 const rows=(await db.prepare("SELECT day,state,started,finished,checked,candidates,published,detail FROM sf_daily_intel_runs ORDER BY day DESC LIMIT 7").all()).results;
 return json({enabled:env.SHOP_DAILY_INTEL==='1',schedule_utc:DAILY_INTEL_CRON,mode:'official-release-practice-v1',runs:rows.map(x=>({...x,detail:JSON.parse(x.detail)})),note:'自动研究只发布核验过的版本信息及原创试做建议，不代表已执行试验、领取福利或产生收入。'});
}
