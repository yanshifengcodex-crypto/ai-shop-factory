// One-time, code-reviewed release of the exact first Skill package.
// Not a publishing API: no request input, no external manifests, no automatic approval of later drafts.
// Approval scope is documented information and original practice material, not account/alert testing.
import {importInbox,validateInbox} from './skill-inbox.mjs';
import {initEditorial} from './editorial.mjs';
import {initGoods,validateKit} from './goods.mjs';
import {validateMaterialInbox} from './material-inbox.mjs';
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

// Operator explicitly requested publication on 2026-12-09 23:46 Beijing.
// Fixed, independently reviewed content only. No request parameters, no future auto-approval.
// Keep imported raw manifest immutable; correct the second draft as version 2 atomically.
export const MATERIAL_RELEASE='2026-12-09-two-original-kits-v1';
const MATERIAL_RAW="{\n  \"schema_version\": 2,\n  \"day\": \"2026-12-09\",\n  \"state\": \"review-required\",\n  \"published\": false,\n  \"sources\": [\n    {\n      \"title\": \"GitHub 仓库许可说明\",\n      \"url\": \"https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository\",\n      \"kind\": \"tutorial\",\n      \"rights\": \"link-only\",\n      \"state\": \"review-required\",\n      \"evidence\": \"2026-12-09 查官方许可文档；公开仓库的浏览与 fork 权利不等于任意商业再分发。应逐文件检查许可证和第三方素材。仅登记链接。\"\n    },\n    {\n      \"title\": \"Choose a License：无许可证\",\n      \"url\": \"https://choosealicense.com/no-permission/\",\n      \"kind\": \"tutorial\",\n      \"rights\": \"link-only\",\n      \"state\": \"review-required\",\n      \"evidence\": \"2026-12-09 查官方项目说明；没有许可证通常不能任意使用、修改或分享软件。适合作为素材筛选的停止条件；不复制原文。\"\n    },\n    {\n      \"title\": \"GitHub 发布版本说明\",\n      \"url\": \"https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases\",\n      \"kind\": \"tutorial\",\n      \"rights\": \"link-only\",\n      \"state\": \"review-required\",\n      \"evidence\": \"2026-12-09 查 GitHub Docs：release 可组织发行说明和可下载资源，源码压缩包可能与手工上传资源不同；需核对真实版本。\"\n    },\n    {\n      \"title\": \"GitHub 管理发布版本\",\n      \"url\": \"https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository\",\n      \"kind\": \"tutorial\",\n      \"rights\": \"link-only\",\n      \"state\": \"review-required\",\n      \"evidence\": \"2026-12-09 查 GitHub Docs：可准备草稿，启用不可变发布后资源与标签受限制；用作交付前核验步骤参考。\"\n    },\n    {\n      \"title\": \"GitHub Release Assets API\",\n      \"url\": \"https://docs.github.com/en/rest/releases/assets\",\n      \"kind\": \"tool\",\n      \"rights\": \"link-only\",\n      \"state\": \"review-required\",\n      \"evidence\": \"2026-12-09 查 REST 文档，资源信息可含大小与 digest；实际资源未提供哈希时需独立计算和记录，不能编造。\"\n    }\n  ],\n  \"materials\": [\n    {\n      \"id\": \"98db3ab5-bfcd-47e1-ac7e-c250d755b7ae\",\n      \"kind\": \"original-kit\",\n      \"state\": \"review-required\",\n      \"published\": false,\n      \"sources\": [\n        \"https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository\",\n        \"https://choosealicense.com/no-permission/\"\n      ],\n      \"kit\": {\n        \"title\": \"开源资料收集与商业授权核验工作表\",\n        \"summary\": \"独立开发者、资料运营者筛选开源教程、代码及资源时使用的原创工作表。逐项区分可链接、可复制、可改编、可商用及再分发条件；减少将公开误认为授权的风险。\",\n        \"sections\": [\n          {\n            \"heading\": \"确定使用目标\",\n            \"body\": \"选择一个准备收集的公开资源，先写清你仅提供原始链接、内部学习、改编内容，还是准备把原文件打包给用户。不同用途对应不同授权；本工作表只记录判断依据，不自动取得权利。预计每项10–20分钟，初次只核对三个资源，不购买服务。\"\n          },\n          {\n            \"heading\": \"查证原始权利\",\n            \"body\": \"打开原始仓库和许可证，记录文件或版本固定链接、权利人、许可证名称、条款链接和核验日期。参考 GitHub 官方许可说明（https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository）。不要把仓库级许可证套用于另行注明许可的图片、数据或引用。\"\n          },\n          {\n            \"heading\": \"区分可用与可售\",\n            \"body\": \"记录实际计划中的复制、修改、分发、商业使用以及署名义务，每项填写明确允许、明确限制或未知。无许可证或存在限制时只登记原始链接，停止复制和再分发。辅助参考 https://choosealicense.com/no-permission/ ，以实际许可证和权利人说明为准。\"\n          },\n          {\n            \"heading\": \"虚构练习案例\",\n            \"body\": \"假设A只有可公开浏览的页面，没有许可证：仅链接。假设B有明确允许商业复制的条款，但需要保留署名：先核对具体文件并保留完整声明，未满足前不分发。假设C代码有许可证但插图来自第三方且权利不明：隔离插图并停止整包发布。三个案例均为虚构，不代表任何实际项目审核结论。\"\n          },\n          {\n            \"heading\": \"交付审核与停止\",\n            \"body\": \"把需要署名的文本、许可证文件和修改说明作为待审交付物；由独立审核确认授权范围。验收：三项练习都能形成明确处置与证据位置；没有依据的项目全部保持仅链接。若关键权利不清或授权成本超过预算，删除复制件、保留合法来源链接并换题。\"\n          }\n        ],\n        \"rows\": [\n          [\n            \"使用场景\",\n            \"写明链接、学习、改编或再分发\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"原始来源\",\n            \"记录固定版本、权利人和许可文本\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"逐文件检查\",\n            \"检查图片、字体、数据和引用例外\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"假设A 无许可\",\n            \"仅链接，不复制或出售\",\n            \"练习预期\",\n            \"虚构\"\n          ],\n          [\n            \"假设B 条件许可\",\n            \"确认实际条款并完成署名后交审核\",\n            \"练习预期\",\n            \"虚构\"\n          ],\n          [\n            \"假设C 混合许可\",\n            \"隔离不明文件，暂停整包分发\",\n            \"练习预期\",\n            \"虚构\"\n          ],\n          [\n            \"发布复核\",\n            \"核对使用目的、证据和署名记录\",\n            \"待完成\",\n            \"\"\n          ]\n        ],\n        \"limitations\": \"原创筛选工具，不是法律意见或许可证明。三个示例为虚构练习；没有完成实际第三方文件级授权或下载，不能据此商用或分发任何具体资源。免费参考文档可能变化，以原文和具体文件条款为准。\"\n      }\n    },\n    {\n      \"id\": \"cdbfc566-5824-4d4c-9031-6843a7cc7da2\",\n      \"kind\": \"original-kit\",\n      \"state\": \"review-required\",\n      \"published\": false,\n      \"sources\": [\n        \"https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases\",\n        \"https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository\",\n        \"https://docs.github.com/en/rest/releases/assets\"\n      ],\n      \"kit\": {\n        \"title\": \"独立开发者版本发布与文件交付验收包\",\n        \"summary\": \"把发布版本、下载文件、校验和、交付说明及回滚记录放进同一份可执行清单，帮助小型开发项目降低错版本、漏文件和重复交付风险。\",\n        \"sections\": [\n          {\n            \"heading\": \"交付需求和范围\",\n            \"body\": \"用个人自有测试项目练习。先确定读者、交付物、版本、预期运行环境及验收结果；文件含私密数据或凭据时停止上传。预计30–60分钟准备，有现成设备和公开文档时新增软件费用预计为0；未验证客户付费需求。\"\n          },\n          {\n            \"heading\": \"固定可追踪版本\",\n            \"body\": \"在受控项目记录版本号、commit、变更说明、构建方式和待交付文件清单。GitHub 发布说明见 https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases 。不要把默认分支最新内容当作用户已获得的版本。\"\n          },\n          {\n            \"heading\": \"生成文件核验记录\",\n            \"body\": \"对自己生成的文件记录文件名、实际字节数和 SHA-256。可用 Python 标准库对本地文件读取后调用 hashlib.sha256，写下实际输出；下载后再次计算并比对。官方资源 API https://docs.github.com/en/rest/releases/assets 可提供部分资源元数据；若 digest 缺失，不得填写虚假值。\"\n          },\n          {\n            \"heading\": \"准备发布与恢复\",\n            \"body\": \"参考 https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository 。先检查草稿资源再发布；记录上一稳定版本和恢复方法。启用不可变发布时，已有资源和标签可能不能更换，应生成下一版。未经授权不发布外部项目。\"\n          },\n          {\n            \"heading\": \"三个练习样例\",\n            \"body\": \"虚构样例一：下载文件版本与清单一致、哈希相同，预期通过。样例二：用户拿到旧文件，预期拒绝并重新核对版本。样例三：字节相同但哈希不符，预期停止交付并调查。这里只给练习预期，尚未真实执行 GitHub release 或外部下载。\"\n          },\n          {\n            \"heading\": \"验收和经营复盘\",\n            \"body\": \"交付前实际运行一轮文件读回和哈希校验；确认回滚文件可访问、权限与许可一致、说明能够复现。记录完成时间、问题及恢复步骤。若不能复现或发现敏感信息，不交付；在自有样例稳定后才询问客户需求，不承诺收益。\"\n          }\n        ],\n        \"rows\": [\n          [\n            \"项目范围\",\n            \"记录读者、环境、预期产物\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"版本固定\",\n            \"记录版本、commit、变更说明\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"文件检查\",\n            \"记录实际字节、SHA-256 与许可\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"正常样例\",\n            \"版本与哈希一致，预期通过\",\n            \"练习预期\",\n            \"虚构\"\n          ],\n          [\n            \"旧版本样例\",\n            \"版本不同，预期拒绝\",\n            \"练习预期\",\n            \"虚构\"\n          ],\n          [\n            \"哈希异常\",\n            \"停止交付、调查来源\",\n            \"练习预期\",\n            \"虚构\"\n          ],\n          [\n            \"恢复计划\",\n            \"记录可回滚版本与复现步骤\",\n            \"待完成\",\n            \"\"\n          ],\n          [\n            \"复盘\",\n            \"记录实际耗时、用户反馈和成本\",\n            \"待完成\",\n            \"\"\n          ]\n        ],\n        \"limitations\": \"原创版本交付清单，基于官方公开文档范围核验。样例是设计用例，尚未实际上传 release、发送交付或确认外部下载。仅在自有或授权项目使用；价格、隐私、授权和工具规则需按实际情况核实。\"\n      }\n    }\n  ],\n  \"collections\": []\n}\n";
const MATERIAL_NOTE='2026-12-09 23:46 Beijing: operator requested all currently collected materials be published. Independent document review: original/link-only sources, guide and action table quality, fact/limitation accuracy, platform compliance. Corrected second kit byte-count wording. No third-party files, drive links, real external tests or revenue claims. See docs/audit/MATERIAL_REVIEW_20261209.md.';
export async function applyReviewedMaterialRelease(db,env,now=Date.now()){
 if(!db||env.SHOP_REVIEWED_MATERIAL_RELEASE!==MATERIAL_RELEASE||env.SHOP_SKILL_MATERIAL_INBOX!=='1'||env.SHOP_PUBLIC_REFRESH!=='1')return {state:'disabled'};
 const today=new Date(now+8*3600000).toISOString().slice(0,10);
 if(!['2026-12-09','2026-12-10'].includes(today))return {state:'outside-review-window'};
 const day='2026-12-09',pack=validateMaterialInbox(JSON.parse(MATERIAL_RAW),day);
 if(pack.materials.length!==2||pack.sources.length!==5||pack.collections.length!==0)throw Error('review scope');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(MATERIAL_RAW))),x=>x.toString(16).padStart(2,'0')).join('');
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_skill_releases(id TEXT PRIMARY KEY,day TEXT NOT NULL,review_mode TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL)").run();
 if(await q(db,'SELECT id FROM sf_skill_releases WHERE id=?',MATERIAL_RELEASE).first())return {state:'already-applied'};
 const table=await q(db,"SELECT name FROM sqlite_master WHERE type='table' AND name='sf_skill_material_runs'").first();
 if(!table)return {state:'blocked-inbox'};
 const receipt=await q(db,"SELECT day FROM sf_skill_material_runs WHERE day=? AND digest=? AND state='stored-draft' AND sources=5 AND materials=2 AND awaiting_files=0 AND skipped=0",day,hash).first();
 if(!receipt)return {state:'blocked-inbox'};
 const [a,b]=pack.materials;
 const revised=validateKit({...b.kit,sections:b.kit.sections.map((s,i)=>i===4?{...s,body:s.body.replace('字节相同但哈希不符','文件字节数相同但 SHA-256 不符')}:s)});
 if(JSON.stringify(revised)===JSON.stringify(b.kit))throw Error('missing correction');
 const originalPayloads=pack.materials.map(x=>JSON.stringify(x.kit));
 const guardParts=["NOT EXISTS(SELECT 1 FROM sf_skill_releases WHERE id=?)","EXISTS(SELECT 1 FROM sf_skill_material_runs WHERE day=? AND digest=? AND state='stored-draft' AND sources=5 AND materials=2 AND awaiting_files=0 AND skipped=0)"];
 const args=[MATERIAL_RELEASE,day,hash];
 for(let i=0;i<pack.materials.length;i++){
  const x=pack.materials[i];
  guardParts.push("EXISTS(SELECT 1 FROM sf_goods g JOIN sf_skill_material_evidence e ON e.gid=g.id WHERE g.id=? AND g.state='draft' AND g.version=1 AND g.published IS NULL AND g.mode='manual' AND g.basis='SideDo Skill 资料挖掘 · 原创待审' AND g.payload=? AND e.day=? AND e.source_urls=?)","NOT EXISTS(SELECT 1 FROM sf_goods_pdf WHERE gid=?)","NOT EXISTS(SELECT 1 FROM sf_goods_drive WHERE gid=?)","NOT EXISTS(SELECT 1 FROM sf_goods_claims WHERE gid=?)");
  args.push(x.id,originalPayloads[i],day,JSON.stringify(x.sources),x.id,x.id,x.id);
 }
 const mode='operator-authorized-document-review:'+crypto.randomUUID(),t=Math.floor(now/1000);
 const marker="EXISTS(SELECT 1 FROM sf_skill_releases WHERE id=? AND review_mode=?)";
 const result=await db.batch([
  q(db,'INSERT INTO sf_skill_releases SELECT ?,?,?,?,? WHERE '+guardParts.join(' AND '),MATERIAL_RELEASE,day,mode,MATERIAL_NOTE,t,...args),
  q(db,"UPDATE sf_goods SET state='published',published=? WHERE id=? AND state='draft' AND version=1 AND payload=? AND "+marker,t,a.id,originalPayloads[0],MATERIAL_RELEASE,mode),
  q(db,"UPDATE sf_goods SET title=?,summary=?,payload=?,version=2,state='published',published=? WHERE id=? AND state='draft' AND version=1 AND payload=? AND "+marker,revised.title,revised.summary,JSON.stringify(revised),t,b.id,originalPayloads[1],MATERIAL_RELEASE,mode)
 ]);
 return {state:result[0].meta.changes?'applied':'blocked-edited-or-reviewed'};
}
export async function reviewedMaterialReleaseStatus(db){
 const table=await q(db,"SELECT name FROM sqlite_master WHERE type='table' AND name='sf_skill_releases'").first();
 return table?await q(db,'SELECT id,day,created FROM sf_skill_releases WHERE id=?',MATERIAL_RELEASE).first():null;
}
