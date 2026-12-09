// One-time, code-reviewed release of the exact first Skill package.
// Not a publishing API: no request input, no external manifests, no automatic approval of later drafts.
// Approval scope is documented information and original practice material, not account/alert testing.
import {importInbox,validateInbox} from './skill-inbox.mjs';
import {initEditorial} from './editorial.mjs';
import {initGoods} from './goods.mjs';
import {publicBenefits,adminBenefits,validateBenefit} from './benefits.mjs';
export const RELEASE='2026-12-09-monitoring-v1';
const RAW="{\n  \"schema_version\": 1,\n  \"day\": \"2026-12-09\",\n  \"state\": \"review-required\",\n  \"published\": false,\n  \"editorial\": [\n    {\n      \"state\": \"review-required\",\n      \"published\": false,\n      \"verified_revenue\": null,\n      \"category\": \"guide\",\n      \"title\": \"别让副业网站和定时任务悄悄停摆\",\n      \"summary\": \"GitHub 免费资源清单提供监控工具线索；Better Stack 官方将免费可观测性定位于个人项目，Healthchecks.io 的 Hobbyist 计划提供20个任务。适合已发布个人网站或定时脚本的开发者练习，不能把个人免费计划视作收费客户项目的商用许可。\",\n      \"action\": \"先用自有测试项目列出网页HTTP状态、关键内容与任务成功回执。准备正常、漏跑、失败、无回执四组虚构样例，分别记录实际判断；在获得授权的监控账号内验证通知和恢复。预计准备30–60分钟，观察至少一个任务周期；符合免费资格时新增软件成本可为0。若无法可靠区分失败或没有维护责任人，暂停投入。\",\n      \"risk\": \"四组本地样例已通过，不代表第三方监控告警已验证。账户、地区、绑卡与商业许可仍待核实；心跳地址不得公开。未验证实际购买意愿和收益。\",\n      \"source\": \"https://github.com/ripienaar/free-for-dev/blob/5296e2a37363855a9d3842467482a5670bc0c5e0/README.md\"\n    }\n  ],\n  \"benefits\": [\n    {\n      \"id\": \"better-stack-personal-monitoring\",\n      \"title\": \"Better Stack 个人监控练习\",\n      \"provider\": \"Better Stack\",\n      \"category\": \"software\",\n      \"summary\": \"适合自有个人测试网站的可用性监控、任务心跳与状态页练习。\",\n      \"conditions\": \"官方定价将免费可观测性定位于个人项目；Uptime 产品页列出3分钟检查。不要把个人免费计划视作商业项目许可，账号、绑卡、续费、地区及具体额度尚待核对。\",\n      \"source\": \"https://betterstack.com/pricing?region=us_east\",\n      \"claim\": \"https://betterstack.com/uptime\",\n      \"expires\": null,\n      \"reviewed\": false,\n      \"promoted\": false,\n      \"state\": \"review-required\",\n      \"published\": false,\n      \"missing\": [\n        \"实际开户、绑卡及续费条件\",\n        \"地区与商业使用限制\",\n        \"实际监控及告警\"\n      ],\n      \"evidence\": [\n        \"https://betterstack.com/uptime\",\n        \"https://betterstack.com/pricing?region=us_east\"\n      ]\n    },\n    {\n      \"id\": \"healthchecks-hobbyist\",\n      \"title\": \"Healthchecks.io 定时任务监控\",\n      \"provider\": \"Healthchecks.io\",\n      \"category\": \"software\",\n      \"summary\": \"用于发现定时任务是否漏跑或超时，适合验证小型自动化工作流。\",\n      \"conditions\": \"Hobbyist 免费计划支持20个任务、每任务100条日志。付费计划与免费条件以官方为准；开户绑卡、地区及具体商业适用性待核实，未测试实际告警。\",\n      \"source\": \"https://healthchecks.io/pricing/\",\n      \"claim\": \"https://healthchecks.io/\",\n      \"expires\": null,\n      \"reviewed\": false,\n      \"promoted\": false,\n      \"state\": \"review-required\",\n      \"published\": false,\n      \"missing\": [\n        \"开户及绑卡、续费条件\",\n        \"地区与实际商业使用条件\",\n        \"真实告警测试\"\n      ],\n      \"evidence\": [\n        \"https://healthchecks.io/docs/faq/\",\n        \"https://healthchecks.io/about/\"\n      ]\n    }\n  ],\n  \"material\": {\n    \"id\": \"182d342d-b2e0-4e74-a063-c39863473380\",\n    \"state\": \"review-required\",\n    \"published\": false,\n    \"kit\": {\n      \"title\": \"轻量网站与任务监控验收表\",\n      \"summary\": \"面向个人网站和自动化脚本维护者，用虚构样例区分成功、失败、漏跑和无回执，建立可重复验证的监控交付清单。\",\n      \"sections\": [\n        {\n          \"heading\": \"先定义监控对象\",\n          \"body\": \"只选择有权测试的个人网站和一项固定间隔的本地任务。列出预期状态、关键产物、运行间隔、宽限时间与处理责任人。已有设备且符合免费计划时，预计新增软件成本为0，准备30–60分钟，另需观察一个运行周期。\"\n        },\n        {\n          \"heading\": \"可复制字段模板\",\n          \"body\": \"复制 CSV 表头：任务,间隔分钟,宽限分钟,最近回执距今分钟,回执状态,预期判断,实际判断。可另加处理人、恢复时间和证据。心跳链接属于私密凭据，不提交仓库。\"\n        },\n        {\n          \"heading\": \"四组虚构样例\",\n          \"body\": \"正常：30分钟间隔、5分钟宽限、10分钟前成功；漏跑：40分钟前成功；失败：5分钟前明确失败；无回执：未知。判断顺序为无回执→未验证，失败→失败待调查，超出间隔加宽限→超时待调查，其余成功→正常。前一轮实际本地样例4/4通过。\"\n        },\n        {\n          \"heading\": \"验证工具与告警\",\n          \"body\": \"参考 https://betterstack.com/pricing?region=us_east 和 https://healthchecks.io/pricing/ 。只在授权测试账号验证真实通知、时间、恢复与误报。Better Stack 个人免费计划不等于免费商用，实际账号尚未操作。\"\n        },\n        {\n          \"heading\": \"验收与停止\",\n          \"body\": \"正常、失败、超时、无回执四类必须可区分，告警实际到达并可恢复，成功回执对应真实产物。免费条件不适用、无法可靠告警或没有人负责处理时暂停，不对客户保证零故障。\"\n        }\n      ],\n      \"rows\": [\n        [\n          \"正常样例\",\n          \"30/5/10分钟，success，预期正常\",\n          \"本地样例通过\",\n          \"非线上告警\"\n        ],\n        [\n          \"漏跑样例\",\n          \"30/5/40分钟，success，预期超时待调查\",\n          \"本地样例通过\",\n          \"非线上告警\"\n        ],\n        [\n          \"失败样例\",\n          \"30/5/5分钟，failed，预期失败待调查\",\n          \"本地样例通过\",\n          \"非线上告警\"\n        ],\n        [\n          \"无回执样例\",\n          \"30/5/未知，unknown，预期未验证\",\n          \"本地样例通过\",\n          \"非线上告警\"\n        ],\n        [\n          \"真实验证\",\n          \"在授权测试账户检查通知及恢复\",\n          \"待完成\",\n          \"\"\n        ],\n        [\n          \"经营复盘\",\n          \"记录实际成本、维护责任和需求\",\n          \"待完成\",\n          \"\"\n        ]\n      ],\n      \"limitations\": \"原创监控验收表，仅四组本地合成样例通过。未测试第三方监控账户或真实告警，不承诺商业收益、零故障或免费商用；部署前核对价格、许可、地区、隐私及授权。\"\n    }\n  }\n}\n";
const PACK=JSON.parse(RAW);
const DAY=PACK.day;
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const note='2026-12-09 ChatGPT 按运营者授权完成文档范围审核：官方价格及用途核实，未实测账号、地区、绑卡或真实告警；这些限制已经在公开条件明确披露，不宣称可商用、领取成功或收益。';
const approvedConditions=[
 '官方 Uptime 页面列出个人免费方案：10个监控、10个心跳及状态页，3分钟检查。官方定价明确免费供个人使用。仅建议个人测试用途；收费客户项目、地区、注册绑卡与续费须自行核对。多鱼未创建账号、未测试实际告警，不提供推广链接。',
 '官方 Hobbyist 方案为每月0美元，20个任务，每任务100条日志。官方 About 说明适用于个人兴趣、开源项目和非营利组织；付费计划另行计费及续费。注册绑卡、地区与具体商用条件须在领取前确认；多鱼未测试真实账号及告警，不提供推广链接。'
];
const benefitIds=['beec3601-6397-4685-98a9-fc5f3d9b36c0','beec3602-6397-4685-98a9-fc5f3d9b36c0'];
const noop=(v,status=200)=>Response.json(v,{status});
export async function applyReviewedRelease(db,env,now=Date.now()){
 if(!db||env.SHOP_SKILL_RELEASE!==RELEASE||env.SHOP_SKILL_INBOX!=='1')return {state:'disabled'};
 // Release only within the review validity period; never seed stale offers into a future database.
 const today=new Date(now+8*3600000).toISOString().slice(0,10);
 if(today!==DAY&&today!=='2026-12-10')return {state:'outside-review-window'};
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_releases(id TEXT PRIMARY KEY,day TEXT NOT NULL,review_mode TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL)").run();
 const prior=await q(db,'SELECT id FROM sf_skill_releases WHERE id=?',RELEASE).first();
 if(prior)return {state:'already-applied'};
 const receipt=await importInbox(db,DAY,RAW,now);
 if(receipt.state!=='stored-draft'||receipt.editorial!==1||receipt.benefits!==2||receipt.materials!==1)return {state:'blocked-inbox',receipt};
 const pack=validateInbox(PACK,DAY,now),t=Math.floor(now/1000);
 await initEditorial(db);await initGoods(db);
 await publicBenefits(db,noop);
 await adminBenefits(db,'/api/admin/benefits/drafts','GET',null,noop);
 // Compare exact original reviewed payloads. Never overwrite a manually revised, rejected or withdrawn item.
 const e=pack.editorial[0],m=pack.material;
 const editorial=await q(db,'SELECT id,state FROM sf_editorial WHERE source=? AND title=? AND category=? AND summary=? AND action=? AND risk=?',e.source,e.title,e.category,e.summary,e.action,e.risk).first();
 const material=await q(db,'SELECT id,state,version FROM sf_goods WHERE id=? AND payload=?',m.id,JSON.stringify(m.kit)).first();
 if(!editorial||editorial.state!=='draft'||!material||material.state!=='draft'||material.version!==1)return {state:'blocked-edited-or-reviewed'};
 const benefits=[];
 for(let i=0;i<pack.benefits.length;i++){
  const x=pack.benefits[i],draft=await q(db,'SELECT payload FROM sf_benefit_drafts WHERE id=?',x.id).first(),review=await q(db,'SELECT id FROM sf_benefit_draft_reviews WHERE id=?',x.id).first();
  if(!draft||draft.payload!==x.payload||review)return {state:'blocked-edited-or-reviewed'};
  const b=validateBenefit({...JSON.parse(x.payload),conditions:approvedConditions[i],reviewed:true,promoted:false},t);
  const duplicate=await q(db,'SELECT id FROM sf_benefits WHERE source=? AND title=?',b.source,b.title).first();
  if(duplicate)return {state:'blocked-existing-benefit'};
  benefits.push({x,b,id:benefitIds[i]});
 }
 // The guard rechecks all exact drafts and review states inside the atomic batch.
 // A completed release marker prevents any re-publication following a later withdrawal.
 const guard="NOT EXISTS(SELECT 1 FROM sf_skill_releases WHERE id=?) AND EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='draft' AND category=? AND title=? AND summary=? AND action=? AND risk=? AND source=?) AND EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND state='draft' AND version=1 AND payload=?) AND EXISTS(SELECT 1 FROM sf_benefit_drafts WHERE id=? AND payload=?) AND EXISTS(SELECT 1 FROM sf_benefit_drafts WHERE id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM sf_benefit_draft_reviews WHERE id IN (?,?)) AND NOT EXISTS(SELECT 1 FROM sf_benefits WHERE id IN (?,?) OR (source=? AND title=?) OR (source=? AND title=?))";
 const args=[RELEASE,editorial.id,e.category,e.title,e.summary,e.action,e.risk,e.source,m.id,JSON.stringify(m.kit),benefits[0].x.id,benefits[0].x.payload,benefits[1].x.id,benefits[1].x.payload,benefits[0].x.id,benefits[1].x.id,benefits[0].id,benefits[1].id,benefits[0].b.source,benefits[0].b.title,benefits[1].b.source,benefits[1].b.title];
 // Use a unique per-attempt token so a concurrently completed transaction is never reused.
 const attempt=crypto.randomUUID();
 // Store the unique token in review_mode. Receipt remains immutable after approval.
 const marker="EXISTS(SELECT 1 FROM sf_skill_releases WHERE id=? AND review_mode=?)";
 const mode='documented-only:'+attempt;
 const tasks=[
  q(db,"INSERT INTO sf_skill_releases SELECT ?,?,?,?,? WHERE "+guard,RELEASE,DAY,mode,note,t,...args),
  q(db,"UPDATE sf_editorial SET state='published',published=?,source_label='多鱼 Skill · 文档核验' WHERE id=? AND state='draft' AND "+marker,t,editorial.id,RELEASE,mode),
  q(db,"UPDATE sf_goods SET state='published',published=? WHERE id=? AND state='draft' AND version=1 AND "+marker,t,m.id,RELEASE,mode)
 ];
 for(const {x,b,id} of benefits){
  tasks.push(q(db,"INSERT INTO sf_benefits SELECT ?,?,?,?,?,?,?,?,?,?,?,1 WHERE "+marker,id,b.title,b.provider,b.summary,b.conditions,b.category,b.source,b.claim,b.promoted,b.expires,t,RELEASE,mode));
  tasks.push(q(db,"INSERT INTO sf_benefit_draft_reviews SELECT ?,'approve',?,?,? WHERE "+marker,x.id,note,id,t,RELEASE,mode));
 }
 const result=await db.batch(tasks);
 return {state:result[0].meta.changes?'applied':'already-applied-or-conflict'};
}
// Read-only public receipt; never disclose operator data or arbitrary draft contents.
export async function reviewedReleaseStatus(db){
 const row=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sf_skill_releases'").first();
 if(!row)return null;
 return await q(db,'SELECT id,day,created FROM sf_skill_releases WHERE id=?',RELEASE).first();
}
