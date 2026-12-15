# 外快 aiwaik.cn 直传投稿（不经 GitHub 内容提交）
2026-12-15。用户明确日常文章写入 D1 而非提交代码。当前 ChatGPT 容器无法解析包括 example.com 在内的公网域名；不将此问题归因于外快 DNS 或 Cloudflare。完整自定义 MCP 接入有账户/工作区限制，先复用现有生产研究传输客户端，面向可联网 Codex/本地执行环境。没有改变业务数据库或发布权限，不新建任务或服务。

## 一次性准备
拉最新 main，使用现有 Python/Playwright 环境（仅使用 HTTP request context，无需浏览器登录）。在 Codex 安全环境中注入已配置的 SHOP_RESEARCH_TOKEN；不要在聊天、命令行参数、仓库或日志提供明文。网络允许 HTTPS GET/POST aiwaik.cn；不可用则报告阻塞。现有 GitHub OIDC 只用于原 CI 固定授权路径，不挪用为 Codex 身份。

## 日常投稿
在仓库外创建临时或持久私有工作目录，例如 /tmp/waikuai-post，内含 experience-drafts/、opportunity-sources/、experience-assets/（按需）。按现有 Markdown schema v3 生成精确稿件 JSON；新 opportunity 先生成 source JSON，计算其原始字节 SHA256 填入 source_sha，图片按实际字节 SHA256。既有来源使用真实 source API 返回的 ID、指纹和版本，不猜测。文件只用于当前 API 传输/重试，不提交 GitHub，不触发部署。

```sh
python -m ops_agent.experience_sync --direct --root /tmp/waikuai-post --output /tmp/waikuai-post/receipts.json
```

该模式固定正式域名 aiwaik.cn，显式研究凭据、禁止重定向、健康版本检查、查询精确收据并复用原来源/图片/正文验证。不向其他主机发送凭据、不自动改为 GitHub 中转、不自动批准或发布。无稿件、过期收据或失败返回非零；修复后以相同原字节重试，不能覆盖不可变源。只把 database_verified=true 的精确稿件计为真实入库，published=false 是待审核；发布必须沿用独立授权及匿名全文读回。先从实际生产接口读回现有版本和权限，禁止以模拟数据填充公开目录。

## 验收
新增四项离线回归覆盖固定域名、缺身份、禁止重定向、原始字节、CLI 调用及输出。CI 与真实公网直传是不同阶段。当前 ChatGPT 未持有研究凭据且公网 DNS 不通，未完成正式域名直接 POST；实际连接需在联网且有既有授权的执行环境验证。现有暂停的 ChatGPT 定时任务保持暂停，不承诺其具备网络或连接器能力。GitHub 仅提交本次客户端实现，不提交任何新文章。
