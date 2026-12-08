# 多鱼 Claude Code Skills

在 SideDo 仓库根目录打开 Claude Code，通过斜杠命令调用 `.claude/skills/` 下的项目 Skill。采集、更新和分析由当前对话发起。GitHub Actions 保留手动采集验收入口。

| 命令 | 产物 |
| --- | --- |
| `/github-collection` | 副业案例、免费基础设施、自托管文件服务的公开来源快照 |
| `/x-free-offers` | X 上的免费域名、服务器、存储待核验线索，分开记录原帖和外链 |
| `/resource-update` | 对比两次快照，列出新增、变更、本轮未采到的记录 |
| `/opportunity-analysis` | 按需求关键词筛选来源，整理官方核验事项及可试的小动作 |
| `/drive-handoff` | 已审批文件的许可依据、SHA-256 和私有云盘交接清单 |
| `/growth-draft` | 活动来源、官方入口或核验过的自有邀请链接，以及公开披露草稿 |

GitHub 可以用公开搜索 API，有只读 `GH_TOKEN` 时可使用该令牌。X 搜索需要 `SIDEDO_ENABLE_X=1` 和 `X_BEARER_TOKEN`。输出保存在运营指定的本地文件中。配置现有的 `SHOP_RESEARCH_TOKEN` 和 `SHOP_SYNC_ORIGIN` 后，采集工具可以把公开来源送入运营材料库待审。

## 邀请链接和增长

推广草稿输入需要 `offer_id`、`title`、`provider`、`source`、`official_claim_url`、`conditions`、`reviewed` 和 `campaign`。自有邀请记录需要匹配 `offer_id`，并提供 `url`、`ownership_verified`、`terms_verified`、`evidence`、`official_referral_hosts`。在渠道后台取得自己的邀请链接后填写记录，保留 X 帖子或 GitHub 仓库作为独立的原始证据。没有匹配的已核验自有邀请记录时，使用人工核实的官方直达地址。

草稿中的多鱼落地页使用现有渠道归因参数。先在运营后台创建渠道编号，再用于例如 X 资源帖、社群教程、GitHub 项目案例等来源。依次观察页面访问、注册、首次领取，有实际供应商凭证后再登记结算。仅统计目前有证据支持的环节。

## 网盘交付

先用 `drive` 子命令为已审核的 PDF 或 ZIP 生成文件摘要。在获得账号授权以后，由 [夸克官方网盘 Skill](https://www.quark.cn/documents/help/quark-drive-skill) 或其他官方网盘客户端执行私有上传和完整性读回。可撤回的分享链接由运营批准后记录。仅供研究的第三方网盘链接和资料保留原始出处，不自动转存。
