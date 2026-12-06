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
