# V2.0 产品重构（2026-12-07）
用户在 16:07 北京时间明确解除 V1.6 设计冻结，要求 Apple Design Skill 重构所有页面、使用常见邮箱/账号密码体系、参考成熟产品而非密钥原型。V2 在独立分支开发，未合并 main 或部署生产；两条经营 Loop 及真实收益验收仍为核心任务。
## 本轮实际实现
- 阅读仓库 .agents/skills/apple-design/SKILL.md 和 animation-performance/SKILL.md，参考 Apple HIG（color、typography、layout）、Gumroad 用户资料库及 Supabase Auth/OWASP。六份共享样式调整灰白、黑灰、蓝色主操作，去掉暖绿风格；首页由装饰图改为实际可点击的情报、资料、工具三入口，用户主导航增加订单、后台入口移到页脚；情报、个人空间、经营工作台、管理员登录和旧商机页面移除旧静物图。保留现有路由与业务数据。
- 新账号 UI：邮箱（作为登录账号）、昵称、用户自定密码和二次确认、密码显隐、验证码输入、重发、忘记密码和重置。旧版登录仅为兼容，正式 email 模式禁止旧版新注册；未配置 email 模式时仍为 legacy 测试兼容。
- customer.mjs 增加受配置门禁的 Supabase Auth REST 适配；固定 HTTPS Supabase 项目 origin、禁止重定向、服务端检查已验证 email 与 provider UUID，通过稳定 UUID 映射现有 D1 sf_users；密码/认证 token 不存 D1，不返回 provider token。保持 HttpOnly 同源 Cookie，独立管理员认证。新增按 IP 与邮箱（散列）限流。密码重置撤销旧 app 会话，但并发安全需专项验收。现有旧密钥账号不能自动按邮箱或昵称合并；真实迁移待开发。
- 配置：SHOP_AUTH_MODE=email、SHOP_AUTH_URL、SHOP_AUTH_PUBLIC_KEY（仅 publishable/anon，不使用 service_role）、SHOP_AUTH_SMTP_READY=1（必须实际完成邮件配置才设置）。Supabase 项目要求开启 Confirm Email，配置 signup/recovery 6位验证码模板、邮件发送与滥用防护。默认 SMTP 仅团队地址/2封每小时，不用于正式用户；未创建服务、未配置真实邮箱、未发送实际邮件。配置门禁不等于已验证生产服务。
## 真实验收
- 第一轮视觉样式 ffae96a 的 Cloudflare 47777909431、国内容器 47777909369、MVP 47777909388 全部 success；仅第一轮视觉基础，不是最终 V2。
- 后续 V2 页面及账号代码 b60e648/5cb0855 首轮 CI 暴露 customer.mjs SQL 字符串引号语法错误（47779182133、47779182022、47779235336），9588d4a 修正。最新 CI 47779345969 / 47779345762 / 47779345972 尚待最终日志。新增 provider adapter mock/确认身份/未配置门禁、Chromium 新首页导航及邮箱表单测试；真实邮件、真实 provider 和 D1 全链路尚未验收。旧 ui_release 标记暂保留；正式 V2 预览前更新标记及相应测试。保留原版 WebP 资产供历史检验，当前主要页面不再展示原静物图。
## P0 继续工作（必须完成才可发布 V2）
1. 查阅最新 CI，修复真实问题；实际截图逐页检查桌面、390px、320px，独立离线工具及动态详情页面也需审阅。不要把样式提交当作全部页面重构验收。
2. 核验真实认证 provider、SMTP 与免费额度/合规成本，在合法配置后完成真实邮件注册、验证、登录、重发、密码找回及旧会话撤销；通过账号旧凭证+新邮箱验证做稳定 UID 迁移，保留领取、收藏、订单、工具记录。增加账号注销、邮箱变更、密码更新、会话管理及相关安全/并发测试；当前 email 账号注销未开放，不能作为正式产品上线。
3. 核验普通用户全流程：浏览→搜索/分类→商品详情和内容预览→注册/登录→免费领取/实际下载→个人资料库→反馈；购买前合法支付资格、退款/售后/订单查询、真实到账另验，未配置时不显示虚假付款。新增明确隐私及服务规则、产品帮助、支持入口及真实空状态。
4. 核验经营后台两条 Loop、研究同步、授权网盘交付与真实渠道增长。功能与数据均保留，视觉重构不改变真实性口径。
5. 完成后再合并 main、原 Cloudflare 公网独立验收、核验真实发布标记；不购买资源、不迁移平台、不暴露密码/Token、不重复此前被阻断操作。参考：https://developer.apple.com/design/human-interface-guidelines/  https://gumroad.com/help/article/198-your-gumroad-library  https://supabase.com/docs/guides/auth/passwords  https://supabase.com/docs/guides/auth/auth-smtp  https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html


## 2026-12-07 第二轮：账号管理与用户帮助
- e261761 新增 GET account-security、POST update-profile、POST logout-other-sessions。服务端仅使用当前认证 uid，更新昵称时校验有效会话，退出其他会话须明确确认，不返回 token/hash，不影响其他账号；现有 legacy/email 账号统一使用。仅统计拾用有效会话，不是第三方登录或物理设备清单。
- 5344437 / b1f9cbf / 1902ec1 个人中心增加真实昵称编辑、会话查询、退出其他会话及对应灰白蓝响应式布局；切换账号时清理会话显示。
- 81e9d48 实际本地 SQLite 两项专项测试，覆盖昵称持久化、跨用户隔离、无效昵称、匿名/跨源拦截、其他会话撤销和当前会话保留。Cloudflare 47780430980 日志明确 31 tests / 31 pass / 0 fail；完整工作流仍因既有 smoke.mjs 旧首页文案断言失败，之前修正该断言的提交受工具限制，不重试该操作。MVP 47780430973、China 47780431060 实际成功。
- 7c4a65d / 5eff1a4 / 63cba14 增加 /#help、/#privacy 两个用户帮助与数据使用说明视图及页脚导航，连接现有资料、订单、账号和需求建议入口；没有虚构客服、退款、邮件或正式法律合规承诺。最新帮助增量容器 47780594263 success；Cloudflare 47780594250、MVP 47780594130 查询时尚在运行。尚未取得新版 Chromium 全页截图验收。
- V2 仍为独立开发分支，未合并 main、未部署生产。未开通认证服务或发送真实邮件、未改生产数据、未增加费用。后续优先完成真实邮箱认证、旧账号安全迁移、邮箱账号注销、真实客服/支付/交付与完整公网验证。继续保留经营闭环，不虚报收入。


## 2026-12-07 第三轮：个人资料库与订单交付
- b789444 订单 GET 查询保留当前账号最近 50 条订单，补充商品摘要、购买条款和当前商品状态，与公开目录独立；订单暂停销售后仍可查询历史，不返回支付链接、支付 intent 或其他用户信息。
- 1288dfe 已领取资料的直接筛选链接，区分已领取/已获取版本，未获取当前版本禁用反馈，下载返回时检查账号 epoch。
- 9f7df67 / a500b29 / cd8c538 / 2389aa6 订单中心默认独立“我的订单”，另设“付费资料”页签；真实编号、创建/付款时间、状态筛选、空状态、读取失败及精确订单链接。个人空间链接到已领取工具和资料，历史记录定位具体商品/订单。保留原有正式付款门禁、原订单回调与退款下载限制；没有创建真实订单、配置支付或修改生产数据。
- 44fecb3 新增隔离 SQLite 合成订单/资料交付专项测试，覆盖暂停销售仍可查看已购订单、其他账号订单不可见、未付款/退款/跨账号禁止下载、免费领取→获取版本→反馈与历史记录。CI 47783748268 / 47783748197 / 47783748228；查询时容器已 success，其他等待最终结果。旧版 smoke 文案断言已知阻塞，不重复此前受限操作；V2 仍未合并或生产部署。
- 上轮帮助增量 63cba14 最终 MVP 47780594130 success、China 47780594263 success、Cloudflare 47780594250 failure。


## 2026-12-07 第四轮：在线阅读与实际收款状态
- 上轮 44fecb3 CI 最终：47783748268 Worker 33/33（新增两项 SQLite 订单及资料历史专项通过），完整工作流仍卡旧首页文案断言；MVP 47783748197、China 47783748228 success。
- 6b2088a / 3305624 / 5d3edf0 / 4456b0e / 3297c04 新增共享原生 dialog 在线阅读器，免费资料及已付款资料沿用既有授权下载接口，正文/行动表格/使用说明均通过 textContent 构建，不存浏览器持久化数据。支持当前版与历史版阅读、TXT 文件导出，保留 MD/CSV；切换账号/路由/离开页面清除阅读内容。未获得资料权限不能打开阅读器。浏览器实际视觉、可访问性和下载行为仍待真实 Chromium/移动端验收。
- c83ee1d / 0f8c50f / fd6712a / c96eaf4 统一已有收款配置检查并只返回布尔值 checkout_configured；未配置时订单/商城提示不可付款，不展示购买按钮，已付订单下载不受影响。该标志仅代表配置存在，不证明商家资格、渠道或真实到账；既有正式支付门禁没有放宽。
- 05fd5b0 新增模拟 DOM 的阅读器生命周期/TXT 导出测试和脚本语法/页面元素测试，补充未配置收款断言；不是浏览器端到端测试。CI 47785724622 / 47785724606 / 47785724663，当前容器 success、其余尚未结束。未重复此前受阻的 smoke.mjs 修改，未部署、未创建真实订单或邮件服务、未增加费用。
- 已发现 Supabase 插件可用于用户授权后管理认证项目；未连接，无法操作实际认证资源。需实际 SMTP 配置及邮件收发验收，连接不等于邮件功能已上线。仍保留 Cloudflare 业务后端，V2 暂不合并 main。


## 2026-12-07 第五轮：旧账号向正式邮箱账号迁移
用户进一步授权：无需本人参与的开发、测试、提交与安全配置直接执行；仅必须由本人授权外部账号、提供不可替代的访问权限或确认实际费用时暂停。不得把此授权理解为可以擅自购买资源、索取密钥或绕开安全检查。
- 上轮 05fd5b0：47785724622 Worker 35/35（在线阅读与 TXT 导出测试通过），MVP 47785724606、China 47785724663 success；完整 Cloudflare 仍卡旧首页断言。
- d48f961 新增已登录旧账号的 email-link-start / email-link API，先验证当前账号原密钥、配置门禁和限流，再通过正式 provider 验证邮件验证码或已经确认邮箱的密码。稳定 provider UUID 不得已经关联其他拾用账号。事务内关联到原 UID、随机替换旧凭据散列、撤销旧会话、生成新 HttpOnly 会话。既有资料/收藏/订单/工具记录不改 owner；禁止自动合并既有账号。旧密钥登录明确拒绝已绑定邮箱的用户。
- 1150394 / f5cdb7d / 94ba1d8：个人空间旧账号迁移两步表单，密码二次确认、验证码/已验证邮箱密码两种验证方式、状态提示、失败保护、敏感输入清理；未配置邮箱时不可提交。
- 939cb37：真实本地 SQLite + 模拟 provider 响应的迁移回归测试，覆盖未配置/匿名/错误旧凭证/错误验证码、保留 UID、工具数据与领取、旧密钥与旧会话作废、重复 provider identity 冲突、重新邮箱登录同一 UID。另验页面元素及 JS 语法。未向真实 provider 发请求。CI 47786589227 / 47786589363 已启动，待最终日志。
- 正式邮箱认证仍需用户在 ChatGPT 连接 Supabase 插件，并授权正确的项目/免费资源；默认邮件服务不能满足公开注册，须配置合法 SMTP 并验证真实邮件后才开启 SHOP_AUTH_SMTP_READY。连接本身不代表授权花费或真实邮件可用。当前没有生产环境写入，无真实邮件、无付费开通。
- 仍待：邮箱注销及密码重置并发/安全专项、真实邮箱与中国网络可用性、完整浏览器验收及公网部署、正式支付与售后；此前受限的 smoke 断言修改不重试。继续保留主分支既有版本及两个真实经营闭环。

- 第五轮最终 CI 已核验：Cloudflare 47786589227 的 Worker 单元测试 37/37、0 failure（迁移流程与前端静态检查通过），完整流程仍因旧首页标题断言失败，未进入新版浏览器验收；MVP 47786589363、国内容器 47786589234 均 success。此轮认证测试为真实本地 SQLite + 模拟 provider，不等于真实邮箱联调。继续保留主分支与公网版本。


## 2026-12-07 第六轮：真实认证基础设施已创建
- 用户已连接 Supabase，明确允许在 yanshifengcodex-crypto's Org 下创建免费独立项目。实际 get_cost 返回 0 USD/month；创建 ai-shop-factory-auth，东京 ap-northeast-1，项目 ref aedntklzkqaltjgbysxz。get_project 复核 ACTIVE_HEALTHY（Postgres 17），get_project_url 返回 https://aedntklzkqaltjgbysxz.supabase.co；可获取 publishable keys，未写入仓库或聊天。public schema 无业务表，security advisors 返回空告警列表。业务数据继续使用原 Cloudflare D1，不迁移现有数据库。
- 现有 Supabase connector 不提供 Auth configuration/SMTP/templates 修改工具；未修改真实 Auth 设置、未开通 SMTP、未发送邮件。官方默认 SMTP 仅组织团队预授权地址，2 封/小时，不能用于公开注册。Brevo 免费事务邮件为候选，官方每日 300 封免费额度，实际账号与发件人/域名验证、事务发送资格尚未确认；不擅自购买域名或套餐。参考 https://supabase.com/docs/guides/auth/auth-smtp 、 https://supabase.com/docs/guides/auth/auth-email-templates 、 https://www.brevo.com/products/transactional-email/ 。
- 手工配置入口：https://supabase.com/dashboard/project/aedntklzkqaltjgbysxz/auth 。需要启用 email provider、Confirm email、设置最少12字符密码、配置6位 email OTP、限制 OTP 时效及发送频率；注册确认与找回密码邮件模板使用 {{ .Token }}；配置合法 custom SMTP、发件人验证。保持邮箱确认，不使用数据库直写 auth.users 冒充邮箱验证。
- Cloudflare 原 Worker 无已连接的生产配置能力。最终验收后在原 Worker Settings / Variables and Secrets 配置 SHOP_AUTH_URL=https://aedntklzkqaltjgbysxz.supabase.co、SHOP_AUTH_PUBLIC_KEY（仅 publishable key），正式 mail 流程验证后再切换 SHOP_AUTH_MODE=email、SHOP_AUTH_SMTP_READY=1。不要在前期误设 ready；不用 service_role key。保留原 D1 与原 SHOP_PASSWORD。未合并 main 或部署 V2。


## 2026-12-07 第七轮：接入真实 Supabase 项目配置
- 用户反馈已完成网易 163 SMTP 自定义配置。认证日志 18:40（北京时间）显示配置重新加载，邮件发送限额变更为 30/小时；18:46 首次手机本地 HTML 测试未收到邮件，数据库 0 auth.users / 0 confirmed / 0 confirmation_sent，所查 auth 日志未见该次 signup 请求。尚不能判断网易 SMTP 是否正常。不得把已填写 SMTP 等同于已完成真实投递。
- 17aa452 在 V2 的 cloudflare/wrangler.jsonc 增加已核实项目 URL 与 Supabase 官方标记为可公开的 sb_publishable_ key，仅用于公共 Auth API；不是 service_role 或 SMTP 密钥。保留原 Worker 名、D1 绑定、cron 与 AI 绑定。未设 SHOP_AUTH_MODE 或 SHOP_AUTH_SMTP_READY，未开放正式注册。此前计划由 Dashboard 设置这两个公共参数，现改为版本化配置以减少用户手工复制。
- 真实公网仍使用现有 main 部署。V2 单元测试前次 37/37，完整 smoke 仍受旧标题断言阻塞；此前受限制操作不重试或绕过。原 Cloudflare 生产配置与部署权限尚未接通。需要在合法部署路径完成 V2 完整验收，使用真实 HTTPS 页面验证网易注册邮件、六位验证码和密码恢复，才允许启用正式邮箱注册。当前无费用增加、无真实邮件投递证明、不改生产数据。


## 2026-12-07 第八轮：密码重置并发安全
- 用户确认 Cloudflare 绑定 main 自动部署，不再要求额外控制台授权。V2 发布候选 PR #1 已创建为 draft；未合并 main。17aa452 的 Worker 单元测试 37/37，MVP 47804374267、国内容器 47804374264 成功；Cloudflare 47804374212 仍因旧首页文案断言失败，未执行完整浏览器验收。
- 47f4597 增加 sf_email_epochs（仅存邮箱的既有加盐散列标识、随机代际、120 秒有界锁；不存密码/邮箱明文/验证码/token）。经过 provider 验证的恢复流程才能推进代际。登录与旧账号绑定在外部认证之前读取代际，最终 D1 写会话或关联时原子检查，拒绝重置前已经发出的延迟请求。密码更新期间拒绝新登录，重置前后撤销对应 provider subject 的拾用会话，失败保留有界锁。旧密钥账户不受代际限制。未修改已有业务数据，不放开邮件或注册门禁。
- 6ae904e 新增 SQLite + 模拟 provider 并发回归测试：错误恢复码不撤销旧会话，正确恢复码触发锁，重置期间拒绝新登录，重置后延迟旧登录不得获得会话、旧密码拒绝、新密码登录原 UID，数据库仅保留新会话。Cloudflare CI 47811071196、国内容器 47811071206 查询时 queued。未验证真实 provider 并发及网络异常。仍需正式邮件、浏览器及公网验收；不重复或绕过此前受限的 smoke 修改。


## 2026-12-07 第九轮：免费福利中心与跨端回归
用户明确旧版账号不需要兼容，并要求更充分端到端验收；免费福利为核心获客板块，应发现各平台与副业相关的免费服务器、算力、模型、开发、存储、学习等真实资源，不是普通资讯分类。
- main PR #1 已合并 bd1784a，完整 Cloudflare CI 47838048926、MVP 47838048802、China 47838048927 成功；分支 v2-email-only 的 2ef09cb：Cloudflare 47839258246 Worker 39/39、D1 本地集成与 Chromium 通过，MVP 47839258251、China 47839258295 成功。纯邮箱模式拒绝旧密钥注册、登录、迁移、旧会话；不删旧数据，生产尚未激活，真实 SMTP 未验收。
- 4b17556 新增 cloudflare/benefits.mjs 官方福利目录，初始 9 项：Cloudflare Workers、Oracle Always Free、腾讯云免费试用、阿里云百炼新人额度、Gemini 免费层、魔搭资源、Supabase Free、GitHub Actions、GitHub Education。2026-12-07 检查官方公开文档；每项有类别、免费类型、用途、额度说明、领取条件、费用/地区/库存风险、官方链接、人工资料核对日期。百炼有效期近期有变更，不能固定承诺旧 90 天。未实际申请、领取或确认用户资格。
- 71035b9 接入公开 /api/benefits、/benefits 与静态资源；复用已有每日 Cron，在经营周期末固定官方 HTTPS 来源轮换每天最多两项 HEAD 检查，无重定向跟随、无申请/登录/付费调用。D1 持久记录链接检测状态和日期、当日去重；网络检测不能刷新编辑核对日期或证明权益有效。超过 30 天标记待复核；目前没有自动发现新平台、优惠语义变更识别、后台审核发布、收藏/提醒和实际 Cron 验收。保留原经营逻辑，不新增付费资源。
- 110c422 / c6a4370 / 3d2e21a：响应式福利页，匿名浏览、搜索、类别和类型交集筛选、空态、重试、来源链接与费用风险提示。c613924 / d6a6b53 / 3d71ab0 / 3f259dc：福利进入各消费者页面主导航与首页首要 CTA，手机导航 3 列 2 行。59b0c8b 浏览器新增福利入口、筛选、链接、安全属性、320/390/1440 宽度和截图；保留旧功能测试。dd486cc 新增后端公开访问与过期、轮换、幂等、重定向与网络失败测试。CI 47841537626 / 47841537458 / 47841537417 查询时尚未完成。
- 计划下一步：官方活动页/公开 feed 和独立线索源的候选发现、快照差异、额度/到期变化识别、重复去重和证据审查，运营端可核对后发布/下架；不能仅凭 HTTP 200 或模型推断自动标记免费。长期目标是福利 -> 免费领取教程/工具 -> 可选收藏、回访和需求反馈 -> 有证据的经营转化；免费福利本身不强制登录，不伪造限时活动，不自动替用户领取、不诱导多账号/违规申请。仍需真实邮件、原域名发布验证；当前公网读取工具未能访问原站，不能判断是否已成功部署。福利分支尚未合并或部署。
