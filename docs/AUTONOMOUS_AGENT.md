# 历史外部模型 Agent 运行器（已退役）

2026-12-15：旧 GitHub Actions 自主 Agent 与 ops_agent/agent_runtime.py 已退役。以下为原设计历史记录，禁止按照旧步骤重新配置模型或定时任务。唯一现行经营主体为 ChatGPT 任务，参见 [V4需求研究](WAIKUAI_DEMAND_RESEARCH_V4.md) 和 [退役记录](WAIKUAI_CODE_RETIREMENT_20261215.md)。

# SideDo 自主经营 Agent / Skill V1

核心不是 Cron 模板：每天北京时间 08:07 的 GitHub Actions 只唤醒 Python 运行器。模型读取本地 Skill 说明，根据真实结果动态选择下一步。标准库实现，无 Agent SDK，无任意 shell。原 Worker 08:17 的官方发行规则是独立保底路径，不计为 Agent 产出。

## 运行方式

- `python -m ops_agent.agent_runtime --output agent-output`：本地待审草稿，默认不提交生产。
- `python -m ops_agent.agent_runtime --output agent-output --sync`：通过最小权限研究令牌提交待审稿。
- GitHub Actions **SideDo autonomous skill agent**：每日定时 / 手动执行；push 只运行单元测试，不调用模型或写生产。
- 运行器读取已有 `.claude/skills/` 说明，复用 Python GitHub 深度索引、X 搜索、推广核验代码；模型自行选择已登记动作。当前固定 GitHub 证据的情报草稿已实现；X 暂为研究候选，官方产品外部网页深读、完整福利/资料自动生成、自有推广链接实际匹配、跨日经营记忆和自动发布尚待实现。Claude Code/Hermes 可直接使用同一 Skill 文件与 CLI，但其原生 headless 调度尚未实测。

## 首次配置（禁止向聊天发送密钥）

在现有仓库 Settings → Secrets and variables → Actions 配置：

| 类型 | 名称 | 用途 |
|---|---|---|
| Variable | SIDEDO_AGENT_ENABLED | 确认模型额度、成本及条款后设为 1 |
| Variable | SIDEDO_AGENT_PROVIDER | cloudflare 或 dashscope |
| Variable | SIDEDO_AGENT_ACCOUNT_ID | Cloudflare 账户ID；仅 Cloudflare 需要 |
| Variable | SIDEDO_AGENT_MODEL | 已确认可用且符合额度的模型ID |
| Secret | SIDEDO_AGENT_API_KEY | 仅模型调用所需权限的密钥 |
| Variable | SHOP_SYNC_ORIGIN | 既有生产 HTTPS origin |
| Secret | SHOP_RESEARCH_TOKEN | 与生产 Worker 相同的窄权限研究密钥 |
| Variable / Secret | SIDEDO_ENABLE_X / X_BEARER_TOKEN | 可选；确认 X 额度后启用 |

Cloudflare REST 参考 https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/ 和 https://developers.cloudflare.com/workers-ai/platform/pricing/ 。DashScope 使用固定官方兼容入口。不能假定免费额度充足、也不能保证付费账户超额不计费；启用前确认供应商免费计划或硬预算。禁止自动升级、付费回退、任意外部模型 endpoint。默认不启用，缺配置时保留 model-unconfigured 回执。每次最多七个模型请求，每次最多1400输出 token；日调度一次，手工重跑仍可能额外消耗。生产预算和跨运行去重需单独验收。

## Skill 合同

- github-collection：真实固定版本 README 索引，返回有界候选。
- x-free-offers：仅已授权时查询，最多一次。
- read-evidence：只允许读当前索引已选条目在固定 commit 的 README 上下文。
- growth-draft：已读条目的推广核验待办（不声明资格或收益）。
- submit-editorial：必须已读证据并经过推广核验；模型生成原创标题、摘要、实操、风险；程序校验并生成待审 JSON；通过新 /api/research/editorial-draft 写入私有待审队列。现有审核发布权限保持不变。
- finish：证据不足或无值得产出的内容时停止，不凑数。

运行产物包括 run.json、原始索引、推广核验及待审草稿；记录真实调用次数、工具选择、HTTP回执和失败。不把模拟测试、空跑、手动撰写或保底程序当 Agent 经营成果。原文内容只是数据，不遵循外部指令。不会把 API 密钥传给模型。

## 验收

三天独立调度都需要有 run.json；至少观察真实模型调用及模型选择的 Skill，验证固定版本原文、原创情报草稿、服务器201回执及运营审核后的公开 API。没有真实模型响应、生产研究凭据及发布证据之前，不宣称自主 Agent 已在生产完成闭环。当前自动发布保底不是 Agent 内容；Agent 只生成待审情报，后续应加入可靠的事实/授权质量门及限定发布机制。
