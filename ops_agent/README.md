# 多鱼 Claude Code Skills

在 SideDo 仓库根目录打开 Claude Code，通过斜杠命令调用 `.claude/skills/` 下的项目 Skill。采集、更新和分析由当前对话发起。GitHub Actions 保留手动采集验收入口。

| 命令 | 产物 |
| --- | --- |
| `/github-collection` | 副业案例、免费基础设施、自托管文件服务的公开来源快照 |
| `/x-free-offers` | X 上的副业案例、独立开发复盘及免费域名、服务器、存储线索，分开记录原帖和外链 |
| `/resource-update` | 对比两次快照，列出新增、变更、本轮未采到的记录 |
| `/opportunity-analysis` | 按需求关键词筛选来源，整理官方核验事项及可试的小动作 |
| `/collection-builder` | 深读原始证据，整理成原创副业集合、行动表和可复用的学习记录 |
| `/content-submit` | 使用独立于 Agent 的命令行提交原创资料和福利待审草稿 |
| `/drive-handoff` | 已审批文件的许可依据、SHA-256 和私有云盘交接清单 |
| `/growth-draft` | 活动来源、官方入口或核验过的自有邀请链接，以及公开披露草稿 |

GitHub 可以用公开搜索 API，有只读 `GH_TOKEN` 时可使用该令牌。X 搜索需要 `SIDEDO_ENABLE_X=1` 和 `X_BEARER_TOKEN`。输出保存在运营指定的本地文件中。配置现有的 `SHOP_RESEARCH_TOKEN` 和 `SHOP_SYNC_ORIGIN` 后，采集工具可以把公开来源送入运营材料库待审。

每次做集合先运行 `/collection-builder`。方法与复盘模板随 Skill 版本管理，脱敏实战记录放在 [集合学习记录](../docs/collection-learning/)。

## 零 X API 成本工作流

在 Claude Code 里调用 `/github-collection` 后，把自己找到的公开 X 帖子链接交给 `/x-free-offers`。手动录入统一帖子 ID，去掉 URL 跟踪参数，可附简短原创备注；只有链接的线索会保留待核验状态。合并两个快照后，再用 `/resource-update` 和 `/opportunity-analysis`。整个手动录入、合并和分析过程不请求 X。

运行示例：

```sh
python3 -m ops_agent.run --source github --no-sync --output research-agent-output/github.json
python3 -m ops_agent.intake x --post 'https://x.com/i/web/status/POST_ID' --output research-agent-output/x.json
python3 -m ops_agent.intake merge --input research-agent-output/github.json --input research-agent-output/x.json --output research-agent-output/mixed.json
python3 -m ops_agent.review analyze --input research-agent-output/mixed.json --focus 副业 --focus 免费基础设施 --output research-agent-output/analysis.json
```

把示例中的 `POST_ID` 换成实际帖子的数字编号。合并命令按时间从旧到新传入快照，重复帖子使用统一 ID。直接录入的备注与来自 API 的帖子字段分开保存。

## X 首次授权验收

1. 在 [X Developer Console](https://developer.x.com/en/portal/dashboard) 打开或创建应用，在 **Keys and tokens** 获取 **App-Only Bearer Token**。
2. 在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 将令牌存为 Secret `X_BEARER_TOKEN`。同页面的 **Variables** 新建 `SIDEDO_ENABLE_X=1`，启用前确认开发者账户已有可用额度。
3. 在 GitHub Actions 手动运行 **SideDo research agent**，选择 `source=x`，主题选 `all`、`side-projects` 或 `free-resources`。成功返回即验证 App-Only Recent Search 权限，零条结果仍表示请求成功。验收只保存结果文件，单次请求最多十条帖子。

运行记录会区分缺凭据、令牌无效、搜索权限、用量额度和限频。使用 [X 官方认证说明](https://docs.x.com/fundamentals/authentication/oauth-2-0/application-only) 和 [Recent Search 文档](https://docs.x.com/x-api/posts/search-recent-posts) 核实应用权限。不要在聊天中粘贴令牌。

## 邀请链接和增长

推广草稿输入需要 `offer_id`、`title`、`provider`、`source`、`official_claim_url`、`conditions`、`reviewed` 和 `campaign`。自有邀请记录需要匹配 `offer_id`，并提供 `url`、`ownership_verified`、`terms_verified`、`evidence`、`official_referral_hosts`。在渠道后台取得自己的邀请链接后填写记录，保留 X 帖子或 GitHub 仓库作为独立的原始证据。没有匹配的已核验自有邀请记录时，使用人工核实的官方直达地址。

草稿中的多鱼落地页使用现有渠道归因参数。先在运营后台创建渠道编号，再用于例如 X 资源帖、社群教程、GitHub 项目案例等来源。依次观察页面访问、注册、首次领取，有实际供应商凭证后再登记结算。仅统计目前有证据支持的环节。

### 邀请链接自动匹配（不依赖后台前端）

GitHub 深度索引和 X 采集现在保留疑似邀请参数、路径或文字信号；该信号不代表一定有佣金。原始出处独立保留。用 `python3 -m ops_agent.referrals --offer offer.json --registry /private/path/referral-registry.json --site https://ai-shop-factory.yanshifengcodex.workers.dev --output research-agent-output/growth-review.json` 匹配已核验的自有邀请链接。匹配必须同时满足具体服务商与福利 ID、所有权、条款、有效期、推广渠道和用户利益不劣于官方入口；缺一项则回退到人工核实的官方直达入口。未知项目进入申请/核验待办。不把真实链接、私密凭据或账户证据提交仓库。当前输出为待审推广草稿，不能直接通过仅限非推广候选的研究接口发布。完整字段见 growth-draft Skill。

## 网盘交付

先用 `drive` 子命令为已审核的 PDF 或 ZIP 生成文件摘要。在获得账号授权以后，由 [夸克官方网盘 Skill](https://www.quark.cn/documents/help/quark-drive-skill) 或其他官方网盘客户端执行私有上传和完整性读回。可撤回的分享链接由运营批准后记录。仅供研究的第三方网盘链接和资料保留原始出处，不自动转存。

## 内容提交（不依赖 Agent 管理前端）

Claude Code、Codex 或 Hermes 可以在仓库根目录读取同一个 content-submit Skill 并调用标准库 CLI。Hermes 的原生技能安装与真实联调仍需验收；不要求建设其操作页面。

```sh
python3 -m ops_agent.submit_drafts --input docs/collection-learning/2026-12-09-public-experience-content-drafts.json
# Only after authorization and configuration of SHOP_SYNC_ORIGIN and SHOP_RESEARCH_TOKEN:
python3 -m ops_agent.submit_drafts --input docs/collection-learning/2026-12-09-public-experience-content-drafts.json --sync
```

不加 --sync 时仅预览；不会请求网络。CLI 预检不等于服务器校验，返回 201 表示新增待审草稿，200 表示不变重试，409 表示冲突。多条提交不是原子事务，按每条回执核对，未修改的草稿可以安全重试。

原创资料进入现有运营草稿库。福利候选单独保存，可由已认证的运营身份读取 GET /api/admin/benefits/drafts?offset=0；研究令牌不可读此队列，也不可发布。运营需补齐 missing 中的条件、检查证据和已有公开目录，再通过现有福利录入流程发布核验后的数据。队列尚无自动结案或转发布功能。不要把待审入库、运营确认、公开发布和用户实际领取混为一谈。
