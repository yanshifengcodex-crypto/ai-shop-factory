# 多鱼运营 Agent

入口是运营对话。每个对话分别记录 SideDo 对话 ID、消息记录和 Claude 会话 ID，打开旧对话时继续原来的上下文。运营可以在 Claude Code 项目中直接使用 `.claude/skills/` 下的四份 Skill；网页后台可复用同一套 Skill 和 Claude Agent SDK 会话。GitHub 采集工作流保留手动验收入口。

## 私有聊天服务

Python 3.11 以上环境安装 `ops_agent/requirements.txt`，在服务端安全配置 `ANTHROPIC_API_KEY`、`SIDEDO_CLAUDE_MODEL`、`SIDEDO_CLAUDE_TURN_BUDGET` 和独立的 `SIDEDO_AGENT_TOKEN`。用 `python -m ops_agent.chat_service --data-dir /path/to/private-data` 启动单进程服务，默认只监听 `127.0.0.1:8791`。模型预算由运营设置，每次回复设有时间、轮数和额度限制。

API 统一使用服务间 Bearer 凭据。 `POST /chats` 新建、`GET /chats` 列出、`GET /chats/{id}` 读取历史、`POST /chats/{id}/messages` 继续对话。SQLite 保存侧边栏和聊天记录，Claude 自身保存会话上下文。部署时将数据目录和独立的 `CLAUDE_CONFIG_DIR` 一起挂在持久卷上，两个对话可独立运行，同一对话同一时刻只允许一轮。

公网接线使用运营后台已有登录会话。Worker 校验运营身份后，经服务间鉴权代理到私有 Agent 服务；页面显示对话列表、新建入口、历史和技能执行结果。服务令牌与模型密钥留在后端。网页工作台入口为 `/admin/agent`，Worker 使用 `SIDEDO_AGENT_URL` 和 `SIDEDO_AGENT_TOKEN` 连接 HTTPS 服务。首版返回完整回复，增量输出和真实 Claude 联调待运行环境接通后验收。测试需要确认 A、B 对话没有串上下文，重启后能分别恢复，以及运营账号以外无法读取会话。

## 四个项目 Skill

- `/github-collection` 搜索公开副业案例、免费基础设施及自托管文件服务。返回链接、许可证线索与更新时间。
- `/x-free-offers` 用官方 API 查免费域名、服务器和网盘。服务端需配置 `SIDEDO_ENABLE_X=1` 和 `X_BEARER_TOKEN`。原帖与外链线索分别保留。
- `/drive-handoff` 核对批准文件、许可记录和 SHA-256，准备私有上传交接。把文件和同名 `.rights.json` 放在数据目录的 `approved/`。
- `/growth-draft` 读取运营预先核验的 `approved/<记录编号>.offer.json`，其中包含 `offer` 和可选的 `referral`。验证自有邀请链接后生成带披露的拉新草稿。

会话只开放 Skill 和这四个业务工具。入库发布、网盘分享、投放和结算继续走各自的运营审核入口。准备好 X、云盘授权和真实活动之前，聊天中应明确显示各能力的可用状态。

## 邀请链接和增长

推广草稿输入需要 `offer_id`、`title`、`provider`、`source`、`official_claim_url`、`conditions`、`reviewed` 和 `campaign`。自有邀请记录需要匹配 `offer_id`，并提供 `url`、`ownership_verified`、`terms_verified`、`evidence`、`official_referral_hosts`。在渠道后台取得自己的邀请链接后填写记录，保留 X 帖子或 GitHub 仓库作为独立的原始证据。没有匹配的已核验自有邀请记录时，使用人工核实的官方直达地址。

草稿中的多鱼落地页使用现有渠道归因参数。先在运营后台创建渠道编号，再用于例如 X 资源帖、社群教程、GitHub 项目案例等来源。依次观察页面访问、注册、首次领取，有实际供应商凭证后再登记结算。仅统计目前有证据支持的环节。

## 网盘交付

先用 `drive` 子命令为已审核的 PDF 或 ZIP 生成文件摘要。在获得账号授权以后，由 [夸克官方网盘 Skill](https://www.quark.cn/documents/help/quark-drive-skill) 或其他官方网盘客户端执行私有上传和完整性读回。可撤回的分享链接由运营批准后记录。仅供研究的第三方网盘链接和资料保留原始出处，不自动转存。
