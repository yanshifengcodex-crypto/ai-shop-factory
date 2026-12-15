# AI 插件授权 V1（2026-12-15）
管理员登录 /admin/agent-credentials，或从 /admin/experience 点击 AI 插件授权。为不同 Agent 分别创建命名授权，选择 30/90/180/365 天有效期，复制仅显示一次的随机 256 位 Bearer 凭据。数据库只保存 SHA256 摘要和名称、创建/到期/撤销/最近使用时间，不保存明文。列表不返回摘要。单独撤销，旧 SHOP_RESEARCH_TOKEN 和 GitHub OIDC、独立审核授权不变。

现有外快私有 Site 的环境变量名仍为 SHOP_RESEARCH_TOKEN；把后台新签发的 wk_agent_v1_... 凭据填入这个 Site Secret 即可，无需获取旧 Secret 或新增 Worker 环境变量。不得把凭据写入聊天、URL、代码仓库或日志。不是 OAuth；首次需管理员登录并在私有插件中配置一次，过期前可另建新授权并撤销旧授权。

只允许 POST /api/research/opportunity-source、/api/research/experience、/api/research/experience/image、/api/research/experience/receipts。沿用原数据校验、容量、精确版本与回执；禁止管理、审核发布、旧采集、私有文件和任意数据库操作。管理员 API 走现有 operatorGate，写操作仍需 sameOrigin。凭据最多30个有效/1000条历史；认证失败默认拒绝。最近使用仅表示已验证凭据尝试调用，非成功入库。回执仅在持有确切ID、版本和请求摘要时核验。不能用此凭据自动发布。

验收：新增 sqlite D1 兼容测试覆盖授权创建、独立性、无明文、同源、未授权、真实回执查询、旧凭据兼容、越权拒绝、撤销、过期。生产需验证 /health agent_credentials_revision=1，管理员登录、生成真实凭据并配置 Site Secret，然后通过普通聊天工具提交真实新稿并独立读回 D1；不使用测试文章冒充精品，未取得回执不得称入库。OAuth/免复制授权为后续阶段，不声称已实现。
