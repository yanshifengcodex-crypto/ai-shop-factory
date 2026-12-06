# 部署与排障手册
## 当前优先级：Cloudflare 免费轻量体验
保持用户原有 Railway 项目；不升级付费套餐、不购买域名、不绕过平台绑卡要求。当前用户报告域名：https://ai-shop-factory.yanshifengcodex.workers.dev/ ，未独立验证活动版本。
### Workers Builds 设置
Cloudflare Dashboard → Workers & Pages → ai-shop-factory → Settings → Build → Build configuration。
仓库 yanshifengcodex-crypto/ai-shop-factory；生产分支 main；Root directory = cloudflare；Build command = npm install；Deploy command = npx wrangler deploy --config wrangler.jsonc。禁止根目录 cloudflare/public：该目录只有静态资源。
确认 Worker 名与 cloudflare/wrangler.jsonc 的 name 一致；main 指向 worker.mjs。
### 重新构建（不是回滚静态版本）
保存设置 → Deployments → View Build History → 最新构建右侧 … → Retry build；或 Build Details → Retry build。重试使用当前构建配置。没有 Build History 时检查 GitHub 是否实际连接 Workers Builds；接好后 push 新提交触发。检查日志是否识别 Wrangler 配置、上传 Worker 脚本与 assets、创建/绑定 D1；查看活动部署而非仅构建成功。
官方文档：https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
https://developers.cloudflare.com/workers/ci-cd/builds/troubleshoot/
### 修复静态 Worker 无法添加变量
报错 Variables cannot be added to a Worker that only has static assets：说明活动版本为静态资源部署。先正确部署 worker.mjs，确认 /health 返回 JSON edition=cloud-preview；之后 Settings → Variables and Secrets 添加 Secret SHOP_PASSWORD（至少16位随机密码，不提交仓库、不发聊天）。登录用户名 shop。
### D1 与验证
DB 绑定名 DB，数据库 shop-factory-preview；Wrangler 当前配置无 database_id，允许的账号可自动创建，若失败按日志在 D1 控制台创建并绑定实际 ID。不要误创建付费资源或多个数据库。确认 deployed Worker 的 Bindings 含 DB，并以合成测试项目验证读写。将测试与经营数据隔离；/health 不能代替 D1 验收。
检查：GET /health 无认证应返回200 JSON；未设置 Secret 时 / 应503；设置后无认证 / 应显示登录表单，/api/projects 和私有静态资源应401；登录后创建项目、记录证据和试销，刷新再查数据；重复同日同渠道同版本应409。真实环境验收记录日期、活动版本、状态及脱敏日志。
### 回滚与变更
不要回滚到无后端的静态版本；若代码回归，恢复已知正常且兼容数据库的 Worker 版本。数据迁移需先备份，避免删除 D1。若构建失败，保留日志，优先修正具体错误。禁止用测试数据冒充真实收入。
## Python 完整版
参考 ../DEPLOYMENT.md；本地或独立 Docker 环境使用 /app/data 持久卷、SHOP_REQUIRE_AUTH=1、SHOP_PASSWORD。Railway 当前资源不足，Render 免费体验可能要求银行卡且磁盘不持久。不要把这些平台的未创建服务视为已上线。

### 首页登录异常（2026-12-06）
用户报告 /health 正常但首页异常，确切 HTTP 状态未能独立获取。login-v2（6a501c7）使用原 Secret、普通登录表单、8小时 HMAC 签名 HttpOnly Cookie，HTTPS 下 Secure。退出清除浏览器 Cookie，密码轮换使旧会话失效。API 保留 Basic Auth 兼容但不再弹窗。/health 增加 revision、db_bound、assets_bound（仅表示绑定存在）。正式经营前仍需登录限流与服务端会话撤销。

### 登录来源异常（login-v3）
2026-12-06 用户报告内置浏览器提交 /login 返回「请求来源异常」。login-v2 的 Referrer-Policy: no-referrer 可能导致浏览器表单 Origin 为 null，与强制 Origin 完全匹配冲突。7b7b936 改为 same-origin，并仅在 Origin 缺失或 null 时接受同源 Referer / Sec-Fetch-Site；明确跨源或缺乏证明仍拒绝。新增真实 Chromium 表单登录、D1 写入、刷新与退出测试。公网复验未完成。通过 /health revision=login-v3 确认活动代码。
