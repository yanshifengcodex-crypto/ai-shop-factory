# 当前架构（2026-12-15）

唯一 ChatGPT 经营任务负责发现与研究 → 固定采集指令、合格稿归档 → 既有授权后端入库/独立审核/受控出版 → D1 → V8 前端。国内 Node.js 22/SQLite 复用同一应用；不是另一套产品。旧 Python Web 应用、根 Dockerfile 和外部模型 Agent 已退役。下方为历史决策记录，不代表当前可运行架构。

# 系统架构与技术决策
## 两个发行形态（不可混称）
### Python 完整候选版 V1.0-RC1
浏览器静态前端 static/ → app.py HTTP/JSON → SQLite projects JSON payload。
- factory.py / pilot.py：原创模板、首款试销样品、推广链接及鉴权。
- radar.py / opportunities.py / selection.py：证据去重、人工核验、商机和试销规则、组合排序、有限批量搜索。
- workflow.py / review_cli.py：有限经营任务、结构检查、只读复盘；不是后台自治 Agent。
- providers.py：模型地址校验、明确授权的连通性探测、模型重定向保护。OpenAI 兼容 API 与 Tavily 可选；无 Key 时离线。
- product_files.py / document_export.py：HTML、Markdown、CSV、XLSX、PDF、PPTX、SVG、ZIP。未审核只能导出预览；原生 PDF 字体和 Office 客户端兼容仍需人工检查。
- ledger.py / commission.py：订单快照及佣金账单去重；待结算不入收入；试销独立于总账。
- Dockerfile：非 root 运行，/app/data 持久卷；公网反代必须 HTTPS。
### Cloudflare 轻量预览
cloudflare/public/ → cloudflare/worker.mjs → D1 projects、evidence、trials 三表。Wrangler 配置 assets.run_worker_first=true，所有静态资源及 API 经 Basic 鉴权；/health 公开。SHOP_PASSWORD Secret 至少16字符，缺失时拒绝访问。写请求要求同源 JSON；D1 参数绑定、试销唯一键约束。离线整改工具的记录留在浏览器 localStorage，不同步 D1。
当前只含商机、证据、试销与整改工具；未迁移 AI 生产、PDF/PPTX、订单和网盘对账。两个数据库独立，未实现同步或迁移。不要把轻量版称为完整 Python 版上线。
## 决策记录
- ADR-01：先用 Python 标准库和 SQLite 做可运行 MVP，避免复杂平台与 Agent SDK。
- ADR-02：人工录入/合法 API 优先，不抓取受限数据；外部 API 明确授权，失败停止，不造数据。
- ADR-03：结构检查与事实、版权、专业质量、真实成交分开验收。
- ADR-04：Railway 免费资源创建被拒；Render 授权成功但创建请求被拦截，用户页面提示绑卡。不删除既有项目、不购买套餐。
- ADR-05：为免绑卡、免费域名与持久化探索 Workers+D1；保持完整 Python 实现不变，分阶段迁移且以远程验收为准。
## 安全边界与遗留
单人内部候选版，不是多租户或公开销售服务。禁止提交真实密钥；公开健康检查仅为状态信号。尚缺正式生产的限流、备份恢复、审计和隐私流程；部署后先以合成数据验证，不能记录客户敏感信息。D1 初始化在请求中执行，后续应采用迁移脚本与容量治理。

登录更新：浏览器使用 login-v2 原生 POST 表单及 8 小时 HMAC 签名 HttpOnly Cookie，密码轮换使旧令牌无效。保留 API Basic 兼容，移除浏览器挑战头。未认证仅公开登录页、登录 CSS 和 /health；私有资源/API 继续鉴权。正式经营前补充登录限流及服务端即时会话撤销。

login-v3：Referrer-Policy 改为 same-origin，写请求对明确跨源 Origin 或 cross-site/same-site Fetch Metadata 拒绝；Origin 不可用时须有同源 Referer 或 Sec-Fetch-Site。增加 CSP form-action self，保留密码与会话保护。
