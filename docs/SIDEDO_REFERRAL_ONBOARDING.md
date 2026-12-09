# SIDEDO 推广经营与专属链接获取方案（2026-12-09）
状态：设计及开发任务，未实现实际注册/申请/链接获取，不能计为收益。沿用 main、Cloudflare、既有审核及定时知识挖掘 Skill。以 SIDEDO_OPERATING_STRATEGY_20261209.md 第6节为准。

## 1. 三类执行能力
- 官方推广者 API 优先：先核对接口的调用方角色、授权、可申请活动/生成链接/读取报表能力，不将品牌方 API 当作推广者 API。
- 官方页面浏览器 Agent：在用户控制的专用已授权浏览器会话中，检查现有账号，准备真实站点资料，按平台允许的方式填表，暂停于人机验证、实名、协议、付款或收款授权；用户完成必要步骤后恢复同一任务。当前 Chat 聊天连接器仅能读浏览器标签，不能执行注册；需 Work/具备浏览器执行能力的环境实际验证。没有持久运行器时不宣称无人值守。
- 手工授权接管：明确具体平台、官方地址、原因、下一步；不要采集短信验证码、密码、登录链接、Cookie、实名或收款数据到 GitHub。只在安全的提供商页面完成。
- 不新增付费资源，不用批量注册、自邀刷量、虚假身份、猜邀请码或绕过限制。禁止自动接受未审阅的商业协议。账号属于用户控制的真实经营主体。

## 2. 研究发现与首批试点
- impact.com 聚合品牌推广：官方 https://help.impact.com/partner/what-would-you-like-to-learn-about/platform-features/working-with-brands/applying-to-brands/find-and-apply-to-brands 说明加入品牌需要申请、审阅条款和批准后才能取得专属链接；https://help.impact.com/partner/what-would-you-like-to-learn-about/platform-features/tracking/tracking-links/create-and-manage-links/create-tracking-links 描述推广后台创建链接；https://integrations.impact.com/ 提供 Partner API 入口。先验证中国大陆经营主体资格、收款、免费有效注册奖励、渠道和具体 API 权限。不是自动获批。
- PartnerStack 官方 https://docs.partnerstack.com/reference/partner-api-authentication 证明推广者侧存在 API Key；https://docs.partnerstack.com/reference/get_v2-links-partnership-identifier 是 vendor/company auth，不能拿来假定推广者可生成链接。开户后只用实际允许的接口。
- Better Stack 官方 https://betterstack.com/affiliates ：付费客户首年净收入25%，超过100美元、PayPal、60日退款期后才具备相应结算条件；https://betterstack.com/users/sign-up 有邮箱 magic link。只适合作为技术闭环候选，不是免费注册奖励。现有福利可保留官方入口，尚无真实专属链接。
- 夸克网盘官方 https://www.quark.cn/documents/help/quark-drive-skill 说明授权 Skill 可存储、下载、分享等；可用于已有 n8n 合法资源包的真实文件交付。推广资格与网盘文件授权是两个独立门槛。百度、UC 及夸克推广服务商有第三方自述，但未取得官方认可证据，不自动绑定或承诺佣金；核验授权、渠道与可能不可逆绑定、结算和退出条件后才申请。免费有效拉新优于付费销售类，具体规则以官方/获授权的提供方为准。

## 3. 实施拆分
A. .claude/skills/referral-operator/SKILL.md（待开发）：接收知识挖掘的活动线索；核对地域、奖励事件、免费范围、续费、资格、发布渠道、申请入口及条款版本；决定复用现有联盟账号、准备申请、拒绝或保留官方入口。每天检查待办与回执，按实际结果调整次日计划。
B. Cloudflare D1 私有经营队列（待开发）：provider_id + offer_id + owner_ref 唯一键；状态 discovered / eligibility-reviewed / authorization-required / application-prepared / submitted / pending-review / approved / link-obtained / link-verified / ready-for-review / active / expired / rejected / blocked。记录 evidence_url、terms_version/hash、reward_event、valid_until、updated_at、retry_after、attempt_id、脱敏回执。状态转换须校验官方真实回执；不自动重试未知结果的提交，先查是否已申请。状态与凭据分开；密钥只在已有合法 Secret 管理环境保存。
C. 运营后台 /admin/benefits 扩展（待开发）：申请队列、待授权操作、已提交/待审批、可领取真实链接、权益及条款审核、失效提醒。保留现有后台认证；只读公开端不得泄漏内部账号信息或密钥。使用固定已审核提供商域及显式授权执行器，不暴露任意 URL/任意命令执行接口。
D. 自有链接登记与发布（待开发）：复用 ops_agent/referrals.py 精确匹配规则；生产持久化关联 benefit_id + provider_id + offer_id，保留原 official_claim_url，与经过审核的 owned_referral_url 分开，记录用户权益不劣于官方、允许的渠道、验证时间和到期。现有 cloudflare/benefits.mjs 的 publicBenefits / benefitDestination / personalBenefits 应使用同一受控选择结果，避免公开列表和跳转不一致；失效/撤回回退官方入口并更新推广披露。继续独立发布审核，不直接覆盖 sf_benefits.claim，不把真实未审核链接写入公开 GitHub inbox。原有 promoted/claim 数据兼容须有迁移及测试。
E. 真实收益回执（待开发）：provider_event_id 去重；点击、有效注册/转存、待结算、确认佣金、实际到账、退款/费用分开，金额币种明确；提供方报表/API 证据、记录时间及人工导入标记。禁止测试转化冒充收入。网盘上传、分享、下载哈希验证与推广资质分开。
F. 执行环境（待验证）：现有 ChatGPT 日程负责研究、规划及只含公开内容的 GitHub 待审投递；现有 Worker 负责数据、审核和路由。首次实际开户使用 Work 浏览器或官方支持的执行器；只有当持久授权和后续自动恢复能力已证实时，才标为可无人值守。无需新建收费服务器或另一个 Agent SDK。

## 4. 验收顺序
1. 先实现队列、状态机、官方回退、授权接管，测试重复任务、超时、申请不明结果、未获批不能发布、冒用他人链接、活动不匹配、过期/撤销、游客无权访问后台、现有福利不退化。
2. 真实试点一项：一个已有/新授权的真实用户账号、官方申请回执、获批、专属链接从后台/API读回、归属及权益确认，独立运营审核发布后公网读回。
3. 验证多鱼官方入口及推广入口正确、对用户显式披露、到期回退、重跑幂等。不用自邀或合成转化来测真实收益。
4. 另跑夸克官方 Skill + n8n 合法资源包：授权、上传、下载 SHA256、分享有效期、撤回，另证实推广资格及真实提供方有效拉新/结算。
5. 再扩展联盟及不同提供商适配器；已有日程连续三天独立研究、复盘和下一轮任务，不能仅凭配置宣称运行成功。

## 5. 卡点与恢复条件
2026-12-09 21:02 用户确认先保留本方案，优先开发前端交互与自动内容更新。以下是独立商业验收轨，不阻塞产品开发。

| 卡点 | 真实限制 | 恢复条件 / 解决方向 |
|---|---|---|
| 推广开户及资格 | 不同地域、实名、协议、活动审批、收款资格；尚无真实专属链接 | 优先聚合联盟；核对官方条款，合法代办注册，必要时用户扫码/实名/确认协议；获批后官方读回 |
| Agent 执行环境 | 当前 Chat 连接仅可读标签；现有 Worker 未具备已验证持久浏览器会话 | 优先官方 API；验证 Work 的浏览器操作和安全任务恢复，若不足再评估独立执行器；不先购买资源 |
| 奖励真实性 | 免费注册/转存并不必然获佣金 | 核验具体活动的奖励事件、地域、渠道、有效期、提现及官方提供方回执；区分盈利型、付费转化型、引流型 |
| 网盘交付和推广 | 文件操作授权与推广资格不同；真实上传/分享/转存未验收 | 先选一个官方授权网盘，真实上传合法资料、下载哈希、分享和撤回；单独核验推广资格及有效拉新 |
| 链接自动替换 | 已有 Python 精确匹配原型，生产持久登记与自动匹配尚待开发 | 按 provider_id/offer_id 精确关联，保留官方回退、推广披露及有效期；无真实自有链接仍能发布官方入口 |
| 收益闭环 | 暂无真实佣金到账凭证 | 实际用户转化和提供方回执、结算到账、去重及复盘；禁止以测试或自邀替代 |

下一阶段先完成用户端交互和每日内容链路，保留接口与授权状态；在官方资格和执行环境可用时恢复真实商业试点。允许开发测试夹具，但必须与真实生产经营数据隔离。没有新增费用授权不购买资源；不得索取或保存账号秘密到仓库。
