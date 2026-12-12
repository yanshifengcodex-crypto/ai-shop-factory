# SIDEDO ChatGPT 采集接管 V4.9（2026-12-12）
用户明确：同一 ChatGPT 定时任务每10小时运行，读取现有已解析 GitHub 源及对应 Skill，承担智能选题、采集、加工、审核、归档；不配置额外模型 Key，不直连生产数据库。
## 固定来源与职责
- 免费领：ZiChuanLan/freebie-radar 作者公开实例 https://radar.zichuanlan.top/，唯一允许源；现有 V10 分类及 V13 界面保留；不把 free-for-dev 或 X 直接混入公开免费领。
- 副业库：XiaomingX/ai-money-maker-handbook 是现有公开副业库的固定直接来源；mezod/awesome-indie、shixingya/awesome-oss-monetization-cn、happysnaker/chinese-independent-developer、thinkgin/money-hub、xukeek/hackernews-side-projects 是已归档的研究与项目解读来源，不冒充已接入公开目录。
- 学点啥：现有中文实战固定源 AIPMAndy/one-person-ai-income-guide、chenjin-cmd/xhs-virtual-product、EasonTangYH/short-video-workflow、AIPMAndy/xiaohongshu-income-handbook。遵循 docs/SIDEDO_AWESOME_LEARN.md 最新逐文件批准 SHA、许可及第三方声明。sindresorhus/awesome 及其已许可子目录用于选题；n8n-io/n8n 用于实操；lukasz-madon/awesome-remote-job、ripienaar/free-for-dev 用于研究证据。原始目录可按合同映射，不重复模型分析；教程正文须保持中文实用性及合法授权。其他来源遵循 ops_agent/github_sources.json 与知识库存实际版本，新增源不默认加入公开栏目。
## 触发与后端接口
- 新增 .claude/skills/sidedo-catalog-collection/SKILL.md，ChatGPT 先读取状态，按北京时间真实任务时刻生成固定 request 文件。该文件仅含 schema_version=1,target=radar,requested_at（Unix秒）,slot=floor(requested_at/36000)。不得填写 URL、任意 SQL、内容或凭据。
- 现有 Worker 定时入口只读取固定 main 文件 docs/ops-agent/collection-control/latest.json；请求新 slot 才调用既有 syncRadar，由后端从唯一固定公开上游取数据、原字段校验、去重、事务入库并给回执。无 ChatGPT 直接数据库权限，不需要新 Token。现有研究授权还可 POST /api/research/radar-refresh，同样的严格请求；ChatGPT 若无直接授权则只走 GitHub 指令桥。未经授权请求 401。
- 过期、未来、非法目标及重复 slot 拒绝或幂等；首次请求失败保持旧小时采集，首次成功后持久标记 activated，关闭 Radar 原 Cron 采集及访客补采，Cron 仅检查有无新指令，不再自行访问 Radar 上游。失败保留旧库存；后续失败记录状态，下一10小时请求重新处理。Worker 检查指令仍有既有 Cron 延迟，不是精确时刻直接写入。首次真实成功前不称接管；生产激活后不得在无回执情况下关闭或重置其他来源。
- 核对 /api/benefits/sync-status 的 chatgpt_collection.slot、state、activated、synced、reported、fetched、imported、new_today 与公开 /api/benefits。slot 成功不等于全量，不虚构新增。部署、真实指令、跨两轮回执及旧入口不重复采集均待真实验收。不能以测试通过冒充生产接管。
- 其他 GitHub 栏目保留现有确定性同步/许可白名单，ChatGPT 按已有 inbox、material-inbox、独立审核接口负责新增深度内容；后续迁移其确定性同步触发需单独验收，不宣称本次已完全关闭。原有 cron 服务其他功能，不直接删除。

## V4.9.1 用户确认：数据库更新即前端数据更新（2026-12-12）
唯一经营任务每10小时执行；ChatGPT 负责采集触发、固定源增量和必要的内容审核，后端负责固定源读取、字段映射、版本及权利校验、幂等事务和公开状态，前端只通过查询 API 动态渲染。不得为日常内容变更修改前端代码、单独定时上新或重新部署前端。免费领原字段校验后可公开，副业库及学点啥已许可、已审核且未变化的来源不重复 AI 改写；新原创、版本变化与权利不明仍走现有审核/许可门，不把 draft 直接公开。副业库及学点啥确定性同步的 ChatGPT 接管尚未实现，保留现有可用路径；不将新增资料入库证明当作三个栏目接管成功。各源应记录真实尝试、成功、变化、入库、失败和最后成功时间，连续三轮真实定时触发及对应公网数据回执后才认定稳定闭环。

## V5 三公开栏目统一采集接管（2026-12-12）
新增固定 schema_version:2,target:"catalogs",requested_at:真实Unix秒,slot:floor(requested_at/36000)，沿用唯一指令文件。后端 /api/research/catalog-refresh 仅现有研究身份可调用，/api/collection/status 公开非敏感分目标回执，/health chatgpt_collection_revision=2。一次调用只处理一个固定目标（Radar、Handbook、四个已批准 Learn 来源）；相同slot可继续其他目标，成功/失败独立记录、成功不重跑、忙碌限频重试。每源首次真实成功后激活；副业库停旧触发，学点啥四源都成功才停旧栏目触发；已审内容继续展示，SHA变化保持pending专项审核。Awesome后台索引仍保留现有同步，不算公开栏目。已有 content-sync 工作流接力指令，使用现有 scoped secret，不新增模型/凭据；Worker既有Cron仅为已激活栏目检查指令，作为备用。部署确认前不提交V2指令；首次和连续三轮必须匹配slot和真实状态，不以代码/CI证明生产成功。无需前端改动。

生产状态探测：既有直传脚本无指令时也只读 /health 与 /api/collection/status，归档 preflight 区分 deployment-verified / deployment-unverified / transport-failed；no-request 表示没有采集指令，不证明任何目标已采集。同步状态与真实读回不一致时报告 readback-mismatch，禁止误报 synced。

## V5.1 用户确认：立即停止旧自主采集（2026-12-12）
覆盖此前“首个成功后逐步停旧”的过渡策略。三个公开栏目 Radar、Handbook、四个 Learn 源，旧 Worker 自主 Cron 拉取与游客查询触发全部移除；旧 V1 Radar 单独触发授权后返回410，统一只接收V2六目标指令。保留原有Cron仅消费真实未过期指令，不自行决定采集；保留上游锁、限频、成功幂等、现有数据和查询接口，不清库、不绕过授权。失败或没有新指令时显示上次有效库存，不回退旧自主采集。旧 Awesome 后台目录停止自主同步并保留历史只读索引，ChatGPT 研究使用既有 GitHub 知识库存；不把它伪算成第七个公开目标。其他账号、审核发布、合法资料同步和维护任务不动。/health 与 /api/collection/status 新增明确只由ChatGPT调度标志；activated 仍表示真实首次成功而非是否允许旧任务。部署后继续同一49917指令验收余下三源，避免重采已成功源；没有回执不声称生产切换已完成。
