# 历史代码退役第一批
基线 1515b580492fce25d0ef42a30f195e5318f12d10。用户批准架构瘦身。删除未集成草稿三文件、隐藏旧 Awesome 前端两文件、过期 V1 公网验收。Learn 所需布局迁移并改名，保留只读索引与真实教程，保留旧资源404断言。下一批审计重复主动调度及根 Python 依赖。版本 v8-independent-r9。未修改生产数据、账户、经营归档或任务，未完成新CI及公网回执。

## 第二批：主动经营单一化
基线 5ad4833d2fdc90090e20e055a57238aa0db343ef。移除外部模型自主 Agent 工作流，旧每日材料和 Drive-first 工作流仅保留显式人工恢复，不再 schedule 或 push 自动执行。Worker 不再定时生成/自动发布旧情报，不再定时商品生产、调用 AI、市场扫描、冷启动或自动准备报价；保留历史情报回执只读、原 cron 作为 ChatGPT 指令轮询、素材/情报归档同步、独立审核、发布执行及邮箱删除重试。现有授权管理操作保留；不删除生产数据库、不改任务/密钥。版本 v8-independent-r10。新增旧 cron 无生产行为及历史回执读回测试；新CI和公网待核。独立旧 Python 运行时及外部模型旧实现依赖继续审计，不视为已删除。

## 第三批：独立旧应用退役与回归修复
完整 Git archive 来自 49430638019 artifact 16827454877，ZIP comment 精确匹配 1515b58。AST 扫描显示根 Python Web/产品导出簇仅被其专属测试、构建和 CLI 使用；reportlab、python-pptx、pypdf 仅为旧簇依赖，当前运营工具不依赖它们。根旧 Dockerfile/静态前端/旧应用及专属测试、旧外部模型 Agent 运行器与测试共 35 文件退役；根 CI 仅保留现行经营 Python 回归，Cloudflare/国内独立 CI 保留。增加架构防复活测试，README、部署及交接更新。历史旧外部部署实际存在情况未知；不触碰外部服务、旧本地SQLite或生产D1。第二批 Cloudflare 49436306820 真实失败：CI 通过旧 scheduled next-day 期待商品反馈修订；修复为 CI-only 显式 synthetic rememberVersions/runAI，不恢复生产主动经营。保留旧循环中已过期 session、限频行的必要清理及邮箱删除重试，保留历史业务数据。版本 v8-independent-r11，最新回归及公网尚未确认。

## 第四批：现行代码层收敛
上一批 a606963 已实际通过 Cloudflare、MVP、China、内容直传，公网最终验收待回执。完整旧源码引用扫描及最新模块核对：旧 Awesome 主动写入/归档解析器和 Handbook 逐篇/GitHub/CDN 旧传输仅被已过期测试引用；现行六源使用完整 Handbook archive。移除旧写入实现，保留数据库表、历史索引/摘录/许可/状态和现行 archive 安全核验。替换旧写入测试为存量数据兼容测试，并保留现有 archive 集成、拒绝和保留上次有效库存测试。Worker 定时执行逻辑无行为变化拆为 scheduled-maintenance.mjs，国内 Docker 同步包含；明确指令轮询、受控入库与账户维护三个职责。保留所有现行 API、数据结构、slot、鉴权、任务配置及历史归档。版本 v8-independent-r12；最新CI、公网待核。
