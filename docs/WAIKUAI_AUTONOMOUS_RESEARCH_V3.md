# 外快自主研究与出版系统 V3.0

用户2026-12-14授权开始实现，不逐篇依赖人工审批。沿用唯一ChatGPT定时任务（每10小时）、现有GitHub及Worker，不新增模型API、任务、密钥。本文定义阶段一实现及尚未实现边界。

## 研究档案与选题机制

每轮读取近期研究档案、现有文章与真实反馈，主动发现公开商业机会。固定源只是线索，不是研究边界。允许GitHub、产品榜单、公开社区、官方文档和合法公开报价。禁止绕过平台限制、隐私抓取、编造需求与收入。

以 docs/ops-agent/opportunity-research/YYYY-MM-DD-主题.md 自由Markdown保存真实研究。建议记录：机会来源、具体用户问题、独立证据与反证、竞品和收费边界、可验证假设、实际实验/成果、失败及风险、下一步。非机械模板，不追求篇数。用规范化主题与来源链接检查重复，保留否定结论；新主题不能伪造现有 source_id。新独立主题接入公共目录是下一阶段。

## 低风险自动出版 V1

现有研究权限只入库，禁止通用批准。单独 /api/review/experience/auto 只接受已有独立审核凭据，不接受研究Token或GitHub OIDC研究身份。SHOP_AUTONOMOUS_PUBLISH 为紧急关闭开关。只接受与当前来源、精确投稿字节及存储摘要匹配的当前最新Markdown。现有旧审核、拒绝、撤回不能被覆盖。首期只允许 handbook/learn/material；免费权益及高风险类全部暂缓。审批事件标记 ai-policy-review，不冒充独立人工审核。

审核包归档 docs/ops-agent/autonomous-reviews/，文件名与投稿归档相同。必须有 policy_version:1,mode:ai-policy-review,decision:publish,id,version,digest,request_sha256。evidence 至少2个不同域名、日期有效、URL出现在真实正文，注明核查发现。assessment 六项为 utility(25),research(20),evidence(20),originality(15),visual(10),completeness(10)，每项 score,excerpt（原文确切摘录）,finding（独立具体理由），合计>=85且每项>=60%。这些是AI政策判断，不代表后端已验证事实真伪；没有证据宁可hold。checks:source/claims/rights/quality 均真。risk 显式包含 financial-advice,medical,legal-advice,identity-data,unsafe-instructions,unverified-income,copyright-uncertain,paid-claim,sensitive-operation,unverified-offer，全为false才有资格；unresolved 必须空。note/improvement/visual_mode/visual_reason 必填。视觉模式 original-assets/evidence-assets/text-sufficient，图必须是真实已入库资产。质量与来源规则无法代替人工风险识别，严禁把评分硬凑至85。

现有 reviewed-release 工作流新增发布步骤，沿用现有审核凭据，不新增调度。提交前先取得真实入库回执，重新阅读证据与正文评估；无合格稿不生成审核包。每次最多3次审批；无需审批旧稿。公开匿名读回必须核对标题、版本、全文及图像SHA。记录已审批、已公开分别计数。紧急停用开关仅阻止新自动发布，撤回需现有授权运营接口。

## 进度与验收

本阶段实现低风险现有目录自动出版门禁、可审计研究档案协议、现有发布流水线接入。下一阶段需要实际独立新选题数据模型、全文公开索引、图像及可编辑附件正式交付、可读反馈循环，并在真实运行环境验证现有ChatGPT任务能够读取最新Skill与提交合格审核包。无连续真实运行记录不得宣称无人值守已完成。上线前必须核验拒绝错误凭据、旧版本、低分、风险、缺证据和重放，正式发布以匿名读回为准。

## 独立新选题出版适配（V3.1）
kind=opportunity，ID 使用 opp- 开头的稳定主题 slug，不再借用旧目录。先把实际研究线索及证据归档 opportunity-research/*.md，再将 source JSON 保存 docs/ops-agent/opportunity-sources/<id>.json，字段 schema_version:1,id,title,primary_url,discovered_day,evidence_urls（2–12条真实HTTPS、含primary_url）,research_summary（30–2000字符，不含隐私或秘密）。source_sha 为该原始JSON文件精确字节SHA256；source_url=primary_url。投稿 docs/ops-agent/experience-drafts/<id>-vN.json 沿用原自由Markdown及图片协议。现有relay先注册私有不可覆盖源再投稿，验证真实回执；新源不能被公开查询，审核批准后 /api/opportunities 和 /research?id=<id> 免登录阅读。低风险AI审核包沿用原门禁；原始研究来源不自动证明真实性。不得伪造时间、证据、收益。新源及原稿不可改写，后续研究更新使用新文章版本，或真正不同的机会ID。正式出版仍需匿名正文与图像读回，真实部署前不能宣称成功。

## 自动出版身份补齐（V3.2）
首次生产审核包被真实拒绝，GitHub发布任务未配置独立审核Secret。新增独立的短期GitHub OIDC身份，只接受固定仓库ID、main、GitHub托管runner、sidedo-reviewed-release.yml工作流和专用 /api/review/experience/auto audience，RS256及有效期严格检查。研究OIDC和研究Secret均不允许使用出版路径；出版OIDC不能访问采集、后台、一般审核或撤回接口。不新增定时任务及长期Secret。保留自动出版总开关及OIDC单独开关。生产未核实身份前不得计发布。

## V3.3 定时任务实配与发布诊断（2026-12-14）
既有唯一ChatGPT任务提示词已真实更新成功，保持每10小时调度：短时限预检后优先独立发现与研究；至少一半精力用于新选题和实质成果，尽力形成至少一篇高质量原创图文，不凑数。已验证10个主题生产入库，包括独立字幕机会。发布任务07:05 UTC OIDC本地claims核对无差异，公网503来自JWKS验证阶段；仍需精确诊断网络原因。对专用发布POST仅在503时最多重试两次，保留确切同一审核包；只输出白名单故障码，不泄漏凭据，不回退研究权限。尚未确认正式公开或新版自然调度成功。

## V3.4 生产版本门禁（2026-12-14）
V4.1本地Cloudflare测试129/129通过（49251809867/job151523492416）；真实自动发布49251809708仍返回503 jwks-transport-redirect，未公开。官方GitHub OIDC discovery 与固定 JWKS 地址已核对正确；尚未区分旧部署、运行时请求错误及实际非预期跳转。新增 health publication_transport_revision=3，现有发布任务必须先实际读到新版才请求专用OIDC并提交，失败明确标记 blocked-deployment-version；不降级权限。公开只读库存回执同时记录版本及反馈revision。区分拒绝跳转目标和循环，拒绝时不重试；独立reviewer凭据成功时不额外请求OIDC。后续以真实回执确认原因，不将改代码当上线。

## V3.5 首次真实自动出版（2026-12-14）
北京时间17:22:34，49253287835/job151528492779 确认 opp-caption-qa-delivery v1，AI政策审核86分，匿名全文及图片读回成功（public-readback-verified）。这是首个独立机会的真实出版回执，非自然定时发现成功，也不是客户/收入验证。自定义域名此前只读库存显示反馈revision=1、旧transport版本（当时发布尚未完成），访客与公开路由已通过；新增自定义域名正文、图片、目录、30日反馈聚合、390px/1280px阅读验收，不写入反馈。旧版发布任务空队列报告no-manifest，缺审核仍失败；严格每日经营验收维持不变，12月11–14日仍缺完整记录，禁止伪造补齐。生产稳定性、真实用户反馈及V4新稿仍待验证。

## V3.6 D1直传稿件自动出版（2026-12-15）
新ChatGPT插件直接写D1，正文和图片不进入GitHub。保持独立出版OIDC及现有严格审核门；现有出版工作流允许审核包额外声明 transport=d1-direct、kind（非福利），仅归档审核摘要/证据/精确D1收据，不再要求正文档案。后端仅在原字节收据、源、版本、风险及质量门全部通过且独立出版批准后返回公开投影SHA256和图片SHA清单；匿名读回独立核对标题/版本/Markdown/图片清单及实际图片字节。新路径要求 health direct_publication_revision=1；旧归档流程不降级。无权限不回退投稿凭据。此为AI政策复核，不冒充独立人工审核。
用户明确高质量低风险稿自动发布；可修复的质量/证据缺陷由生产者自主修订，不通知用户；重复或低价值淘汰；仅无法自主解决的版权授权、重大事实争议、实际资金/对外承诺、敏感操作、福利条件等需本人决定，保留草稿并列明确问题。未发布不得标为已公开。现有插件只提供投稿/回执，当前发布仍用独立工作流传输审核元数据，不再传输文章正文；未来可通过单独授权的出版工具免审核包归档，不扩展现有投稿权限。不恢复已暂停调度。

## V3.7 独立出版吞吐修复（2026-12-26）
现有同名 reviewed-release 工作流由每日一次调整为每三小时一次（UTC 02:40/05:40/08:40/11:40/14:40/17:40/20:40/23:40），保留每次最多三次新增审批、原权限、串行并发组以及全部真实回执和匿名正文/图片校验。实际历史任务 51889243962 的 runner 到回执上传耗时约12分钟，尽管出版步骤完成，整体状态取消；将超时由8分钟提高到20分钟，不假称已证明取消原因为超时。为减少旧稿反复验收造成的阻塞，匿名公开目录仅用于排序提示，完整且有界分页时优先尝试缺失或更新的机会稿，保留同一ID版本降序。目录不证明精确版本/摘要/审核或图片读回，不替代受权POST或真实验收；预算延后条目仍不计公开，目录失败回退旧序。未解决的投稿单次行动审批另行处理；每日24篇上限仅为理论容量，仍以真实入库、实际发布及回执为准。正式部署后的首次运行仍需验收。

## V3.8 本批新稿优先（2026-12-26）
23:45 真实定时任务完成三篇独立 D1 入库及回执，但首次自动出版因旧的按 ID 排序规则先占一席，只出版两篇本批新稿和一篇历史稿。修订排序：push 时仅使用当前提交相对父提交实际新增/修改的审核文件作为本批优先提示；完整匿名目录的待公开组内，本批 ID 先于历史稿，再按最新审核包证据日期排序；同一 ID 版本降序不变。非 push 时按待公开组及审核包证据日期排序。如目录查询失败，只使用本批 ID 作为顺序提示，不改变精确受权请求、审查预算或公开读回门禁。深度为2的 checkout 供 push 顶端文件差异识别；多提交 push 仅提示顶端提交，其他稿件仍正常处理。每轮最多三次新增审批不变，未知或不可读结果不得当作公开。
