# SideDo V2.1 内容经营与部署解耦
用户确认直接数据库入库与批量发布优化。保留现有 D1 表和业务页面，不迁移数据、不取消审批。
## 运行机制
- 独立 Skill 优先用安全注入的研究专用凭据，POST /api/research/inbox 或 /api/research/material-inbox，Content-Type application/json，原始 UTF-8 清单≤64KiB；Authorization Bearer SHOP_RESEARCH_TOKEN（仅由获授权安全环境注入，禁止写进仓库、提示、日志）。重用旧 schema、校验、每日幂等记录及数据库读回。直接通道与 GitHub 备份必须逐字节一致；同日同轨已接受的清单不可覆盖，冲突409。情报今天及昨天；资料最近7天；补充内容后续需独立批次版本机制。API回执含请求SHA256、数量、duplicate、database_verified、published:false。结构通过、D1待审、已发布、公开读回四阶段严格区分。
- GitHub归档触发 SideDo direct content sync（main的清单变更、每天北京时间09:20补偿或手动），仅向固定生产域名发送已有清单。无匹配的 GitHub Actions/Worker scoped secret 则报告blocked，保留原37/47分Worker拉取与部署内置恢复。没有权限读取或设置现有秘密；不声称真实直接通道已配置。内容正常同步本身不需要重新部署应用；Cloudflare外部Git集成是否仍对所有提交自动构建未核实。
- 管理工作台 /admin/evolution#editorial 新增统一批量审核，最多15项，每类返回最近50待审。仅现有管理员登录及同源保护；每条真实审核四项、10字以上依据、福利未知条件逐项解决。快照SHA256和数据库事务保护，修改、撤回、重复或附件状态变化阻止发布。审核凭证与具体内容的公开ID原子记录；逐条事务，不同项目允许部分成功。不允许研究token发布，未自动授权未来审核Agent；有附件资料、需更改福利条件仍使用既有专项入口。
- 后续独立审核Agent需要独立受限审阅授权及实际证据核验，不自动勾选四项；不绕过审核权限。普通内容不再通过固定部署发布清单上架。现有首批固定审核及撤回记录保留。
## 验收
合成回归：未授权/越权拒绝、原字节重试幂等、不同字节冲突、两轨待审不可见、逐项快照审核、未解决福利拒绝、重复发布拒绝、真实D1兼容回执和公开API读回。新脚本验证原字节、缺凭据不发请求、错误回执不当成功；实际生产CI和凭据配置待确认。首期32条公开内容维持，不伪造新条目、收入、领取或真实客户。
## V2.2 无长期密钥同步
实际直传首次运行48445793179显示blocked-unconfigured，Cloudflare单元测试48445793221定位日期正则被双重转义，已修复。新增指定GitHub主分支同步工作流OIDC短期RS256签名认证，固定issuer/JWKS/audience/仓库及所有者ID/工作流路径/main/github-hosted/事件白名单/期限；仅两条清单POST可用，原研究与管理员接口不接受。需部署SHOP_CONTENT_OIDC=1；未配置长期secret可用GitHub运行时短期令牌，错签/错身份拒绝。原Cron备用。实际OIDC生产调用仍待CI验证，不宣称已成功。
