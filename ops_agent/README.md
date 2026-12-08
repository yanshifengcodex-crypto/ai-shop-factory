# 多鱼运营 Agent

GitHub Actions 每天北京时间 09:20 运行，也支持手动执行。GitHub 查询覆盖副业案例、免费基础设施和自托管云盘。X 通过官方最近帖子搜索采集免费域名、服务器和网盘线索，需配置 GitHub Secret `X_BEARER_TOKEN` 及变量 `SIDEDO_ENABLE_X=1`。启动前确认团队的 X API 额度。先看工作流产出的 `candidates.json`；若配置了线上 Worker 对应的 `SHOP_RESEARCH_TOKEN` 和 `SHOP_SYNC_ORIGIN`，公开来源会进入运营后台的材料来源库。

`skills/` 提供四份可供 Hermes 或 Claude Code 加载的操作说明。Github Actions 负责运行确定性任务，Hermes 或 Claude Code 可在已有授权的运行环境执行各 Skill。云盘上传和对外发布需要已有权限和人工确认。

## 邀请链接和增长

推广草稿输入需要 `offer_id`、`title`、`provider`、`source`、`official_claim_url`、`conditions`、`reviewed` 和 `campaign`。自有邀请记录需要匹配 `offer_id`，并提供 `url`、`ownership_verified`、`terms_verified`、`evidence`、`official_referral_hosts`。在渠道后台取得自己的邀请链接后填写记录，保留 X 帖子或 GitHub 仓库作为独立的原始证据。没有匹配的已核验自有邀请记录时，使用人工核实的官方直达地址。

草稿中的多鱼落地页使用现有渠道归因参数。先在运营后台创建渠道编号，再用于例如 X 资源帖、社群教程、GitHub 项目案例等来源。依次观察页面访问、注册、首次领取，有实际供应商凭证后再登记结算。仅统计目前有证据支持的环节。

## 网盘交付

先用 `drive` 子命令为已审核的 PDF 或 ZIP 生成文件摘要。在获得账号授权以后，由 [夸克官方网盘 Skill](https://www.quark.cn/documents/help/quark-drive-skill) 或其他官方网盘客户端执行私有上传和完整性读回。可撤回的分享链接由运营批准后记录。仅供研究的第三方网盘链接和资料保留原始出处，不自动转存。
