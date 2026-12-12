---
name: sidedo-catalog-collection
description: Trigger the existing fixed-source Radar collection and use the already parsed GitHub repositories for SideDo research, via the existing backend rather than direct database access.
---

# 多鱼固定来源采集
先读 docs/SIDEDO_CHATGPT_COLLECTION_V49.md、docs/SIDEDO_FREEBIE_RADAR.md、docs/SIDEDO_AWESOME_LEARN.md、ops_agent/github_sources.json、知识库存合同及最新每日 Skill。严格区分公开栏目与研究库存。
每10小时真实执行一次：核对公开 /api/benefits/sync-status（及最新实际生产验收日志）；如果新版本已部署，使用已授权 GitHub 连接读取 main 的 docs/ops-agent/collection-control/latest.json，创建或按现有 blob SHA 更新固定文件。唯一 JSON 字段为 schema_version:1, target:"radar", requested_at:当前真实 Unix 秒整数, slot:Math.floor(requested_at/36000)。使用当前时间，禁止猜测、回填旧 slot、额外字段、外部 URL、密钥或原始数据。已存在同一 slot 不覆盖；先核对 main 读回。仅在已有研究身份可用时也可用 POST /api/research/radar-refresh，不索取凭据、不同时两路重复触发。若未上线或无法确认，保留旧采集，记 blocked。此桥仅触发后端固定上游采集，ChatGPT 不再重复请求 Radar 原始页。
按实际最新 status 核对 slot 与 activated，核对实际公开目录；若尚未消费指令只写 requested，若未同步则记 blocked/failed，不计成功。首次成功后旧 Radar 自动上游采集由后端自动停用；旧 cron 仍供其他模块与轮询使用。
副业库、学点啥按固定映射及最新授权版本继续处理，不重新分析已批准原文，不将索引当教程；使用现有待审入库和审核流程。只用明确许可，禁止额外模型 Token、直接数据库写入、未授权外部账号、虚构回执。
