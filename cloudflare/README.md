# Cloudflare Workers + D1 轻量预览

独立于 Python V1.0-RC1，不修改现有完整版。提供商机创建、公开证据记录、独立试销实验、D1 持久存储以及原有离线整改台账；不含模型生产、PDF/PPTX、真实佣金 API 或自动销售。单人内部试用，非商业生产环境。

## 免费部署
1. 注册 Cloudflare，启用 Workers Free，不添加自定义域名，不升级付费计划。
2. Workers & Pages 创建 Worker，选择连接 GitHub 仓库 yanshifengcodex-crypto/ai-shop-factory，分支 main，Worker 名 ai-shop-factory，根目录 cloudflare，构建命令可留空（安装 npm 依赖），部署命令 npx wrangler deploy。
3. 配置使用 Wrangler 4.45.0 自动创建 D1 DB（无数据库 ID）；如果账户权限不允许自动创建，需要在 D1 页面手动创建并在 Wrangler 配置中绑定实际 ID。确认数据库仍使用 Free。
4. Worker Settings → Variables and Secrets 添加 Secret SHOP_PASSWORD，自己设置至少16字符的强密码；不要放进仓库或聊天。未配置时除 /health 外拒绝访问。
5. 使用 Dashboard 实际显示的 workers.dev URL，登录用户名 shop。/health 返回 cloud-preview 与密码配置状态，不代表数据库或业务已验收。
6. 创建测试项目、记录线索和试销，刷新检查持久化；删除试销测试数据应在专用测试数据库中完成。不要在此候选版记录个人敏感信息。D1 表首次访问自动初始化。

本地开发：进入 cloudflare，npm install，创建未提交的 .dev.vars（SHOP_PASSWORD=自己生成的强密码），npm run dev。D1 本地模拟数据库。npm test 执行基础认证和请求校验测试。
未连接 Cloudflare 账户、未实际部署云端、未完成真实 D1 远程验收。免费套餐配额以官方为准。

## 2026-12-07：原站发布与新版验收（优先）
用户要求沿用已有 Cloudflare 服务，不切换 Render 或新增付费资源。既有 Worker ai-shop-factory，D1 shop-factory-preview，GitHub main，根目录 cloudflare。公网入口 https://ai-shop-factory.yanshifengcodex.workers.dev/ ，后台 /admin/evolution。登录 shop，使用原有 SHOP_PASSWORD Secret。
- GitHub Cloudflare preview CI 通过只说明本地运行与测试通过，不代表生产部署。原站使用已有 Cloudflare Git 集成或 Dashboard 中既有 Worker 的 Builds/Deployments 发布 main 最新版本；保持当前 D1 数据库绑定与 Secret，核对 D1 ID 后再部署，不自动创建替代数据库、不覆盖数据。新版文件库 R2 绑定 MATERIAL_FILES 尚未配置，先保留真实未配置状态；不升级付费方案。真实生产发布权限目前未连接 ChatGPT。
- GitHub Actions Public preview smoke 新增 V1 首页、资讯、CSS、SVG 和动态资讯 API 的原域名检查。仅在实际成功后告知新版可访问；它不验证精确 SHA、管理员登录、支付、网盘或 Cron。Render 未创建服务，domestic/ui-preview.mjs 是未启用的独立只读备用方案，不是部署目标。

## V2 正式账号发布门禁
正式 `wrangler.jsonc` 固定 `SHOP_AUTH_MODE=email-only`，不提供旧密钥注册、登录或迁移。既有 D1 数据保留。CI 和 `npm run dev:fixture` 是明确的本地测试环境，不用于公网。国内容器 HTTPS 部署固定纯邮箱模式，传入 SHOP_AUTH_URL、SHOP_AUTH_PUBLIC_KEY、SHOP_AUTH_SMTP_READY；仅本机 HTTP 可显式选择 legacy 合成测试。

先在既有 Supabase 项目检查自定义 SMTP、邮箱确认和重设密码模板使用六位 Token（不是跳转链接），完成真实邮箱收信与验证。未验证前保持 SHOP_AUTH_SMTP_READY 未设置；不能以模拟测试替代真实邮件。正式环境验证通过后配置该就绪标记，再核对 /health 的 auth_mode、email_auth_configured、registration_enabled、D1/ASSETS 和发布标记。health 只报告配置，不代表邮件已送达。使用本人控制的邮箱在真实 HTTPS 页面验证注册、登录、找回密码、退出、收藏和交付，严禁将密码、验证码或服务端密钥写入日志或聊天。未确认邮件与生产发布时不得宣布正式可交付。
