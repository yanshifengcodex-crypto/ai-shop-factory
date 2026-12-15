# 历史代码退役第一批
基线 1515b580492fce25d0ef42a30f195e5318f12d10。用户批准架构瘦身。删除未集成草稿三文件、隐藏旧 Awesome 前端两文件、过期 V1 公网验收。Learn 所需布局迁移并改名，保留只读索引与真实教程，保留旧资源404断言。下一批审计重复主动调度及根 Python 依赖。版本 v8-independent-r9。未修改生产数据、账户、经营归档或任务，未完成新CI及公网回执。

## 第二批：主动经营单一化
基线 5ad4833d2fdc90090e20e055a57238aa0db343ef。移除外部模型自主 Agent 工作流，旧每日材料和 Drive-first 工作流仅保留显式人工恢复，不再 schedule 或 push 自动执行。Worker 不再定时生成/自动发布旧情报，不再定时商品生产、调用 AI、市场扫描、冷启动或自动准备报价；保留历史情报回执只读、原 cron 作为 ChatGPT 指令轮询、素材/情报归档同步、独立审核、发布执行及邮箱删除重试。现有授权管理操作保留；不删除生产数据库、不改任务/密钥。版本 v8-independent-r10。新增旧 cron 无生产行为及历史回执读回测试；新CI和公网待核。独立旧 Python 运行时及外部模型旧实现依赖继续审计，不视为已删除。

## 第三批：独立旧应用退役与回归修复
完整 Git archive 来自 49430638019 artifact 16827454877，ZIP comment 精确匹配 1515b58。AST 扫描显示根 Python Web/产品导出簇仅被其专属测试、构建和 CLI 使用；reportlab、python-pptx、pypdf 仅为旧簇依赖，当前运营工具不依赖它们。根旧 Dockerfile/静态前端/旧应用及专属测试、旧外部模型 Agent 运行器与测试共 35 文件退役；根 CI 仅保留现行经营 Python 回归，Cloudflare/国内独立 CI 保留。增加架构防复活测试，README、部署及交接更新。历史旧外部部署实际存在情况未知；不触碰外部服务、旧本地SQLite或生产D1。第二批 Cloudflare 49436306820 真实失败：CI 通过旧 scheduled next-day 期待商品反馈修订；修复为 CI-only 显式 synthetic rememberVersions/runAI，不恢复生产主动经营。保留旧循环中已过期 session、限频行的必要清理及邮箱删除重试，保留历史业务数据。版本 v8-independent-r11，最新回归及公网尚未确认。

## 第四批：现行代码层收敛
上一批 a606963 已实际通过 Cloudflare、MVP、China、内容直传，公网最终验收待回执。完整旧源码引用扫描及最新模块核对：旧 Awesome 主动写入/归档解析器和 Handbook 逐篇/GitHub/CDN 旧传输仅被已过期测试引用；现行六源使用完整 Handbook archive。移除旧写入实现，保留数据库表、历史索引/摘录/许可/状态和现行 archive 安全核验。替换旧写入测试为存量数据兼容测试，并保留现有 archive 集成、拒绝和保留上次有效库存测试。Worker 定时执行逻辑无行为变化拆为 scheduled-maintenance.mjs，国内 Docker 同步包含；明确指令轮询、受控入库与账户维护三个职责。保留所有现行 API、数据结构、slot、鉴权、任务配置及历史归档。版本 v8-independent-r12；最新CI、公网待核。

## 第五批：HTTP、管理员鉴权、公开路由解耦
上一批 71d4b05 的 Cloudflare 49437636453、MVP 49437636356、China 49437636432、直传 49437636544 实际成功；公网完整验收尚无最终回执。此次按原代码边界提取 http.mjs（统一响应安全头、同源校验、JSON/字段/静态资源处理）、operator-auth.mjs（管理员 Basic/HMAC 会话、吊销、登录/退出及门禁）、public-routes.mjs（公开目录、正文、公开反馈、静态页面和已存在 Stripe 回调）。保留 Worker 的同源与 auth 命名导出供国内适配及现有测试；原公开/独立研究审核/客户/管理员顺序不变，未匹配返回 null 继续原分发。不改变状态码、请求体限制、Cookie、权限、数据库和 API。国内镜像同步包含三个模块；新增防公开模块混入私有路由的结构测试。版本 v8-independent-r13，最新全量回归和公网待核验。

## 第六批：后端路由进一步收敛
上一批 139b6bf 四项核心回归实际通过。原 research/review、operator admin、历史商机项目路由分别迁入 research-routes.mjs、admin-routes.mjs、project-routes.mjs。保持原匹配顺序、身份校验、请求限制、数据表和响应行为；管理员模块仅在 operatorGate 后调用，历史项目保留原认证及初始化。国内镜像同步，新增分层结构检查。版本 v8-independent-r14，新回归和生产待核验。微信渠道将复用已公开 API，不复制采集、数据库或发布权。

## 第七批：移除无调用的资料读取函数

以最新 `origin/main` 的 `f9e5151` 为基线。全仓符号搜索中，`pdfInfo` 与 `materialEvidence` 仅出现于各自定义，Worker、静态资源、国内适配、测试及构建入口均无引用。这次删除两个函数。现行资料版本 PDF 交付仍走 `deliverPdf`，公开资料同步状态仍走 `materialInboxStatus`，稿件审核继续使用原证据表。Worker 入口、国内 Dockerfile、数据库、资料归档和部署配置沿用现行版本。回滚可复用 Git 基线 `f9e5151`，无需数据迁移。

在基线加这两处删除的独立副本中，用 Node 22 重新生成待审资料包并运行 `npm test`，148/148 通过。Python 3.12 回归 71/71。国内 Node 22 适配测试通过 SQLite 持久化、事务回滚及账号隔离，Docker 构建和镜像 `/health` 的数据库与资源绑定均通过。

[基线的公网验收日志](https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions/runs/49445091717/job/152204080301) 中，游客路径通过，首批 Material V1.2 资料入库、公开读回和诊断通过。严格经营门禁仍有以下当日缺档，日期采用北京时间。

| 日期 | 缺失的归档 |
| --- | --- |
| 12 月 11、13、15 日 | 情报与资料入库清单、经营计划、结构化结果、日记录 |
| 12 月 12 日 | 情报入库清单。资料轨及经营档案结构通过。 |
| 12 月 14 日 | 情报与资料入库清单。经营档案结构通过，共 1 项标记完成、2 项标记部分完成，实际结果尚未验证。 |

12 月 9 日沿用既有首日兼容规则，12 月 10 日通过当日结构及发布检查。缺失情况以此轮回执和 Git 归档为准。

## 12 月 11–15 日缺档原件复查

从 `origin/main` 的 `f4d6ec3` 启动，搜索 18 个远端分支与 12 个 GitHub PR 头的可达历史。严格门禁读取的五类路径中，该日期范围只找到了 12 日资料清单，以及 12、14 日各三件结构化经营档案。其他日期和轨道的缺项沿用上表。

| 排查范围 | 读回结果 |
| --- | --- |
| 12 月 11–14 日旧每日资料包运行 `48706414033`、`48924547692`、`49062454605`、`49205801534` | 下载四份产物，分别含研究候选、质量检查、宣传草稿和交付物。无该日严格门禁所需的原始入库清单、计划、结果或日记录。 |
| 同期旧 Drive-first 运行 `48696298711`、`48917547798`、`49055268218`、`49197582678` | 下载四组产物，内容是候选、需求调研、实验、审核与循环状态。没有发现五类缺档的原件。 |
| [12 月 15 日现有内容直传回执](https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions/runs/49451688144/artifacts/16839310011) | 入库清单轨返回 `no-eligible-manifests`，目录指令为 `expired-or-invalid`。另有 13 条 `verified-private-drafts` 私有图文回执，`published=false`。 |
| [12 月 15 日现有审核发布回执](https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions/runs/49460712516/artifacts/16841668390) | 每日清单轨为 `no-manifest`，另有 3 条独立公开研究核验记录。公开研究另有自己的验收轨。 |

[修改前的公网产物](https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions/runs/49457615632/artifacts/16840911697) 有 30/30 项页面检查，严格门禁仍记录 12 月 11–15 日失败。四份旧资料包与四组 Drive-first 产物内共检查了 51 份 JSON（包含嵌套 ZIP 内的 JSON），未发现符合现行归档结构的原件。历史目录和现有调度均未修改。
