# AI Shop Factory｜项目完整交接
最后核对：2026-12-06 北京时间。本文是新对话、新开发 Agent 的第一入口；如旧文档与本文冲突，以最新用户决定和实际代码/测试为准。交接前业务代码基线：b77abb1565be536bdc371cb66f47221d58f086bb，分支 main。
## 一、产品使命与用户约束
做可持续自我进化的 AI 商业系统，而不是单纯的素材生成器、管理工作台或网盘搬运工具。零用户起步，系统自主发现需求、尝试商业方向、生产有用原创商品、推广、记录真实经营结果、迭代并尝试获得第一笔真实收益。经营者是监督者，尽量无需每天手工干活；涉及商户资格、第三方授权、付费或必须人工审核的事项仍需要合法授权，不把自动化等同于无条件授权。
两套系统并行：
1. 自主经营 Agent：市场研究→商业假设→生产→质量验证→授权渠道试验→归因/结算→复盘与经营记忆→下一轮选择。
2. 用户增长平台：公开商城、注册/登录、独立用户数据、免费体验、付费购买、自动交付、反馈，沉淀真实用户信号。
每日保底经营：每天生产一份真正有使用价值的原创材料（指南、表格、独立工具等），形成网盘待交付 ZIP、小红书与 X 宣传文案、封面和审核记录；在获得平台允许的授权后，按规则推广、拉新及获得合法佣金。不是每天保证赚到钱，不做虚假互动、重复垃圾营销或侵权资源转卖。不局限于卖资料，同时探索定制工具交付、独立工具、其他合法收入模式。
用户最终要求中国大陆可访问、运行、推广及收人民币。最新决策：探索阶段先在现有环境跑通商业验证，国内模型/部署/支付/渠道适配资料先存档、暂缓实施。尽量复用免费资源；不购买新服务器、不升级套餐、不绑卡，不修改其他项目。优先清理实际阻塞，不重复要求用户决定已明确的事项，不以大量新增页面替代真实商业验收。
## 二、当前入口与代码地图
- GitHub：https://github.com/yanshifengcodex-crypto/ai-shop-factory ，main；公开仓库，严禁提交任何密钥、客户个人数据、真实付款凭证原文。
- Cloudflare 体验入口：https://ai-shop-factory.yanshifengcodex.workers.dev/ ，后台 /admin 与 /admin/evolution，健康检查 /health。用户曾确认早期首页可打开；当前活动版本、远程 D1、Cron、生产登录没有独立验收。不能将本地 CI 当作线上部署成功。
- Cloudflare Workers：cloudflare/worker.mjs；配置 cloudflare/wrangler.jsonc（D1 DB、ASSETS、AI、Cron UTC 01:00）；构建根目录 cloudflare，npm install，npx wrangler deploy --config wrangler.jsonc；服务端 Secret SHOP_PASSWORD 至少16位，登录账号 shop。不要在聊天/仓库索要或保存密码。
- cloudflare/customer.mjs：用户注册、随机密钥登录、会话、数据隔离、工具记录、删除账户、需求与反馈；goods.mjs：原创商品、领取、审核、下载；versions.mjs：版本归档、反馈、修订。
- cloudflare/evolution.mjs：每日经营循环；market.mjs：GitHub 公开替代品扫描；cold.mjs：独立零用户冷启动、固定模板、HN研究、推广链接、商品页和 sitemap；ai.mjs：可选模型生产/修订；growth.mjs：注册归因、人工凭证账本；commerce.mjs：Stripe 正式链接、签名通知及付费交付（默认关闭）。
- cloudflare/public/：用户商城及经营后台页面，脚本无第三方前端依赖。
- cloudflare/domestic/：Node.js + SQLite 兼容适配、国内 DashScope 模型入口、容器；当前国内模式经营循环测试失败，适配暂缓。
- 原 Python V1.0-RC1：app.py、factory.py、radar.py、product_files.py、ledger.py、document_export.py、workflow.py、pilot.py、opportunities.py、commission.py、selection.py、providers.py、review_cli.py、static/、tests/；离线可运行，有 PDF/PPTX/XLSX、互动清单、ZIP、账单、手工审核与经营复盘。不要直接公网暴露该旧单机版；不是最新双平台生产服务。
- research/：离线商机评估（3个候选，8条公开链接，按问题/商业报价/替代品等区分），优先验证定制工具交付，不把线索当成交。
- daily_materials/：topics.json 与 next_topics.json（14个原创模板，2026-12-06至19日按北京时间产出）；build.py 打包；prepare.py 独立交付包与结构质检；discover.py 每日一次固定公共搜索、8个候选方向；candidate.py 结构/相似度预检；test_build.py、test_discover.py；.github/workflows/daily-materials.yml 每天北京时间10:00计划运行（UTC02:00），同时支持手动、变更触发。此流水线与 Workers 经营循环尚独立。
- pending/：归档两个已编写但未集成的经营模块；不要部署或直接调用。后续经正常安全审查、开发验收后再决定是否采用。
## 三、已完成及测试证据
| 版本 | 主要能力 | 可核验状态 |
|---|---|---|
| Python V1.0-RC1 483f4c9 | 离线完整生产、质量审核、XLSX/PDF/PPTX、交互 HTML、账本、样品 | Actions 47602457889 的 test/docker-smoke/browser-acceptance 成功，非真实成交 |
| dual-v1 1830257 | 双平台，用户登录、数据隔离、目录、需求、反馈及日循环 | 47626677920 成功 |
| dual-v2 9e6e4c3 | 自动生产待审原创工具包、发布下载 | 47627410367 成功 |
| dual-v3 df2900c | 渠道注册归因、人工账单及结算区分 | 47627848710 成功 |
| dual-v4 5a09591 | 可选 Workers AI、每日限一次、人工审核 | 当时浏览器测试竞态失败，v5修复 |
| dual-v5 ae6890b | 商品版本进化、按版本反馈、历史下载及修订审核 | 47629177941 / 47629177932 成功 |
| dual-v6 7d29590 | 零用户市场研究、固定冷启动试验、自有公开商品页 | 47630044174 / 47630044166 成功 |
| dual-v7 ad28326 | 付费升级草稿、Stripe 签名订单、隔离交付、退款及异常 | 47631153375 / 47631153330 成功；合成事件、非真实支付 |
| dual-v8 37709cf | 可迁移国内容器与国内模型适配 | Cloudflare 47635137787 / MVP 47635137742 成功；国内47635137760失败 |
| d2e75a3 | 探索优先、国内适配暂缓 | 文档决策 |
| 6f988ba | 独立商机线索评估原型 | 源码已提交；当轮报告7项本地测试通过，非云端集成 |
| fa7f300 | 首批7个每日资料主题，定时打包 | 47640357440 / 47640357499 成功 |
| f631cf5 | 14个主题、独立用户交付包、质量报告 | 47642466417 / 47642466399 成功 |
| b77abb1 | 每日公共研究与候选预检 | 47644814906 / 47644814891 成功；日志确认14项测试通过、实际公共研究返回public-leads |
工作流链接形式：https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions/runs/<run_id>。
最新可下载产物：https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions/runs/47644814906/artifacts/15985338431 ，有效期至2027-01-05（可能因平台保留策略变化），SHA256: 832699e63b44e37e2985f4d770fbaa559148e1248b38707b41075adb0b563e1a。包含2026-12-06收房整改材料、独立交付候选ZIP、宣传草稿及质量报告、研究候选。质量报告 review-required、automated_checks=passed、external_posts=0、cloud_uploads=0、verified_revenue=null。真实公开搜索不是已核验需求；计划调度首日是否按时触发仍未验证（此 run 是 push 触发）。
## 四、重要边界和缺陷
- 目前没有可核验的实际订单、网盘佣金、实际结算或真实收入。生产资料不等于销售；模拟用户、合成支付和真实公开研究都不得计入商业验收。
- 现有冷启动只允许最多3个探索商品，4个固定主题，没有完整替换机制。每日材料只有14个已编写主题，8个研究候选方向仍有限；主题耗尽返回待选题，不能说无限自主生产。
- 研究来源 HN/GitHub 以英文/技术用户为主，不能代表大陆用户购买意愿；来源有效性、相关性、价格和许可仍需要核实。
- 既有 Workers AI 默认不开启，真实账户免费额度、模型可用性及推理成本未核验；不能擅自增加付费。
- 现有宣传文案及SVG封面是草稿，缺少真实渲染质量和PNG/JPEG等平台实际格式验收；小红书不能违规站外导流，X 禁止垃圾营销。没有平台发布或网盘上传授权接口；不得自行冒充官方API或绕过限制。
- Stripe 仅有正式模式签名回调合成测试，合法商户资质、真实支付沙箱及收款、退款和结算未验收；国内正式优先微信支付等合规渠道，但适配暂停。已付款金额不等于已结算或利润。
- 生产 Worker 多次建表及单次全量循环可能超出免费 D1 单次查询配额；需按官方最新限制和实际线上诊断核实，减少重复初始化、阶段分离并做预算验收。局部失败不能显示全链成功。
- 已知国内CI：47635137760，domestic/smoke.mjs:30 经营循环返回503，Docker步骤跳过，根因未定位；不应标为成功，不阻塞当前探索。
- 试验淘汰及任务调度的此前集成操作被安全检查阻断，未合并生产。归档 pending/experiments.mjs、pending/operations.mjs 保留原始代码，不是可部署功能。禁止反复尝试被阻断操作。
## 五、新对话接手顺序
1. 先读本文、BACKLOG.md、EXPLORATION_FIRST.md，核对 main 最新 SHA、Actions 真实结果；不要重复制造已存在的功能。
2. 按 BACKLOG P0 优先级，一次推进最有价值的实际任务：公网验收、每日材料质量和持续选题、授权交付与推广闭环、经营阶段可靠性。先验证运行/权限/预算，再实现对接。
3. 代码实际变更后提交 main（或明确分支/PR），运行真实测试、记录 SHA、CI编号、真实/模拟边界及阻塞。仅完成设计、上传 blob、未合并代码不能当作交付。
4. 尽可能复用免费资源；用户不希望每步重复确认，但涉及资金、实际公开发布、商户/账户授权仍须核实。不能凭空申请或创建真实收款账户，不能保证收益。
5. 每次同步本文和 BACKLOG，真实商业数据须脱敏保存于受保护的经营数据库而非公开 GitHub。国内适配待实际商业验证后再启动。

## 六、2026-12-06 后续开发记录
- 基于交接提交 263c8e4，main 新增 566d7ae（首次循环先初始化商品表，7 次统计查询合并为 1 次 D1 batch）及 b77c0d3（首次运行、批处理及重复执行回归测试）。
- 本地独立 SQLite 专项验证 4 项通过：复现旧顺序缺失商品表、修复后空库查询、七条统计 SQL 返回预期、winner 有/无结果。非完整 Worker 或 D1 集成测试。
- CI 已触发：Cloudflare preview 47646112646、MVP 47646112574、国内 47646112573；最后查询均 queued，结论待核验。未确认部署。
- Cloudflare 官方限制：https://developers.cloudflare.com/d1/platform/limits/ （Free 每次 Worker 调用 50 次 D1 查询，batch 计一次）；https://developers.cloudflare.com/workers/platform/limits/ （Free Cron CPU 10ms）。本次减少快照 6 次查询，不代表全循环达标；仍需查询预算和阶段隔离。
- 公网 /health 从本轮执行环境 DNS 解析失败，网页访问工具亦无法读取；不能据此判断线上故障。真实权限、Cron、发布、结算均未新增验证。国内适配保持暂停，原 503 不能宣称已修复。

## 七、2026-12-06 第二轮可靠性开发
- 上一轮 b77c0d3 的三条 GitHub Actions 已完成并全部 success：Cloudflare preview 47646112646、MVP 47646112574、China container runtime 47646112573。旧国内 smoke 503 不再复现于该 CI；生产环境及国内部署仍未验收，国内适配保持暂停。
- 新代码：4c0480d（冷启动库存/历史及状态批处理）、21e9952（账本读取批处理，保持结算口径）、55bf2d5（3项回归及既有测试适配）、b21ea35（后台准确区分基础快照与后续阶段）。
- 独立 Node SQLite 专项测试使用合成数据，5组通过：账本与归因、库存、历史选题、冷启动状态与默认设置、空账本。因执行环境无法解析 github.com，未直接克隆全仓执行完整测试；专项测试并非 D1 或生产环境验收。
- 最新代码 CI：Cloudflare 47648567728、China 47648567696、MVP 47648567764；最后查询前两条 queued，MVP in_progress，结论待核验。
- 常规冷启动路径减少2次 D1 调用、账本减少2次、冷启动状态接口减少3次；不代表整个每日循环符合预算。阶段持久化、预算、真实 Cron、渠道授权及收入验证仍未完成。本轮未改变付费、发布、研究来源或库存限制。

## 八、2026-12-06 公网体验优先
- 用户明确调整顺序：先跑通最小可用经营/用户闭环并交付公网体验，再逐步优化。暂停非必要架构扩展。
- 第二轮代码 b21ea35 三条 CI 均 success：Cloudflare 47648567728（17/17 单元测试及本地 D1/浏览器验收）、容器 47648567696、MVP 47648567764。日志确认经营循环、商品审核、领取、下载与隔离在 CI 成功，模拟支付不等于真实成交。
- b008bef 新增只读公网 smoke 工作流。真实公网检查 47649791450 success，日志：2026-12-06 12:31:59 UTC health ok=true, edition=cloud-preview, revision=dual-v8, configured=true, db_bound=true, assets_bound=true；首页及商品目录成功，products=2, goods=0, offers=0, registration_open=true。未确认精确部署 SHA，未执行真实生产管理员登录、经营循环、发布或用户注册写入。
- 当前执行环境无法直接解析公网域名，Cloudflare 管理授权未连接；通过正常 GitHub Actions 公网探测得到上述结果。现有体验入口可提供给用户，不宣称最新代码已上线或真实经营闭环已完成。下一步在现有后台授权登录后运行一次经营循环，检查原创草稿、审核发布、用户领取和下载，并记录结果。不新增付费资源。
