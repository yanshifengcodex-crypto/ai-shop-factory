# V1.0-RC1 部署与真实验收

这是候选版，不是已上线、已盈利版本。无需模型 Key 可以离线试用。

## 本地或自己的服务器
1. 安装 Docker，复制 .env.example 到 .env，填写自己生成的长随机 SHOP_PASSWORD（不提交 .env）。
2. docker build -t ai-shop-factory .
3. docker run --rm -p 127.0.0.1:8000:8000 --env-file .env -v shop-data:/app/data ai-shop-factory
4. 打开 http://127.0.0.1:8000，用户名 shop，密码为自己设置的值。公网必须通过 HTTPS 反代，且需限制认证尝试频率。不要直接开放 Python 服务端口。
5. 持久卷挂载 /app/data，备份 SQLite 前应停止服务或使用 SQLite 在线备份 API；不在运行时直接复制数据库。

## Railway
独立项目 → GitHub 仓库 main → Dockerfile → 服务变量 SHOP_REQUIRE_AUTH=1、SHOP_PASSWORD → /app/data 持久卷 → /health 健康检查 → HTTPS 域名。
先确认账户资源及价格；不建议删除其他服务来换取额度。当前独立项目创建被套餐额度拒绝。

## 真正联调（需用户持有的合规 API 与账单）
- 服务端配置 SHOP_AI_BASE（OpenAI 兼容 HTTPS /v1 根地址）、SHOP_AI_KEY、SHOP_AI_MODEL。
- 搜索配置 SHOP_SEARCH_KEY（Tavily）。
- 网页连通性检查发送固定测试文本或查询；不发送项目内容，可能消耗额度。
- 分别执行一次真实生成与搜索，核查返回内容、实际账单及成本；成功连通不等于商品质量通过。
- 确认允许的推广渠道和真实结算账单；标准 CSV 不是官方同步 API。
- 真实用户试用、人工审核后在授权平台小额试销，保留订单、退款、结算证据。不得将 CI 测试数据计入真实收入。
