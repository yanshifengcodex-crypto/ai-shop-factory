---
name: sidedo-catalog-collection
description: Trigger the existing fixed-source Radar collection and use the already parsed GitHub repositories for SideDo research, via the existing backend rather than direct database access.
---

# 多鱼固定来源采集
先读 docs/SIDEDO_CHATGPT_COLLECTION_V49.md、docs/SIDEDO_FREEBIE_RADAR.md、docs/SIDEDO_AWESOME_LEARN.md、ops_agent/github_sources.json、知识库存合同及最新每日 Skill。严格区分公开栏目与研究库存。
每10小时真实执行一次：核对公开 /api/benefits/sync-status（及最新实际生产验收日志）；如果新版本已部署，使用已授权 GitHub 连接读取 main 的 docs/ops-agent/collection-control/latest.json，创建或按现有 blob SHA 更新固定文件。唯一 JSON 字段为 schema_version:1, target:"radar", requested_at:当前真实 Unix 秒整数, slot:Math.floor(requested_at/36000)。使用当前时间，禁止猜测、回填旧 slot、额外字段、外部 URL、密钥或原始数据。已存在同一 slot 不覆盖；先核对 main 读回。仅在已有研究身份可用时也可用 POST /api/research/radar-refresh，不索取凭据、不同时两路重复触发。若未上线或无法确认，保留旧采集，记 blocked。此桥仅触发后端固定上游采集，ChatGPT 不再重复请求 Radar 原始页。
按实际最新 status 核对 slot 与 activated，核对实际公开目录；若尚未消费指令只写 requested，若未同步则记 blocked/failed，不计成功。首次成功后旧 Radar 自动上游采集由后端自动停用；旧 cron 仍供其他模块与轮询使用。
副业库、学点啥按固定映射及最新授权版本继续处理，不重新分析已批准原文，不将索引当教程；使用现有待审入库和审核流程。只用明确许可，禁止额外模型 Token、直接数据库写入、未授权外部账号、虚构回执。

## V5（覆盖旧 V1 指令）
先查 /health 的 chatgpt_collection_revision>=2 及 /api/collection/status。确认生产版本后以同一任务每10小时提交唯一指令 schema_version:2,target:"catalogs",requested_at:真实Unix秒,slot:floor(requested_at/36000)，不覆写同slot。既有GitHub直传工作流与Worker固定路径轮询会依次消费6个目标；不直接抓Radar、不重复调用旧V1。记录各目标slot、state、activated、detail，特别区分Learn pending版本待审核。只有全部启用目标本轮synced及公开目录读回才算完成。未部署或无回执如实blocked；不要改前端/应用/工作流日常采集。原始目录、教程来源及授权规则不变。

## V5.1 最新调度决策（覆盖先成功后切换及回退旧机制）
只允许 V2 统一指令，三个公开栏目旧自主采集及访客触发全部停止，不因任务失败重启旧采集。保留现有合法后端执行与限频，按同一slot继续失败/等待来源；无新指令只展示上次数据。以 /health legacy_catalog_autonomous_enabled=false 与 /api/collection/status collection_mode=chatgpt-only 确认真实部署，activated 仅代表实际成功。旧Awesome目录为只读研究库存，ChatGPT按已有知识合同处理，不重复自动扫目录。

## V7.2 全面修复（2026-12-13）
唯一 ChatGPT 任务仍每10小时运行。若当前环境直接公网探测失败，使用已授权 GitHub 连接读取最近24小时与当前生产部署世代匹配的真实 job 日志/回执，确认 revision>=2、chatgpt-only、legacy_catalog_autonomous_enabled=false；不得以绿色图标、代码存在或旧版本回执替代。证据满足后以真实当前时间生成新 slot，严格四字段；证据不足仍 blocked，但必须独立继续候选研究与合法内容归档。新清单完整性看实际 Learn manifest_current、count、templates、pending；旧 slot synced 不是新清单完整性证明。人工恢复 slot 49921 实际六目标成功，首单11/17、全部原文15篇及模板20份，不能计入连续自动成功轮。
