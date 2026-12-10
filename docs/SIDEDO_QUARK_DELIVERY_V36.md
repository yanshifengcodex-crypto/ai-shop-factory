# 夸克网盘首条真实交付路径
官方说明：https://www.quark.cn/documents/help/quark-drive-skill；官方仓库：https://github.com/quark-clouddrive/quarkclouddrive_offical 。当前 Chat 临时容器无法解析 pdds.quark.cn，无直接夸克连接器；不在临时容器、公开仓库或一次性 GitHub hosted runner 保存长期授权。需要用户在有网络、持久化的个人电脑或已有运行器中安装官方 Skill，按官方浏览器 OAuth 登录，限定授权目录。先以专用目录 FID 及真实原创包验收，不访问无关私人文件；不要把密码、验证码、Cookie、授权码或配置发到聊天或 GitHub。
程序 drive_loop/quark_kit.py 支持任意已归档批准并精确公开读回的 v1 原创包，生成和站内一致的ZIP；workflow 仅预备首包和运行隔离回归，不上传。独立持久环境执行 upload / verify / share / check-share 分阶段；设置 SHOP_QUARK_UPLOAD=1 与 SHOP_QUARK_SHARE=1 代表该环境已获得对应授权，实际下载回读需要独立下载文件，目前不声称自动下载已联通。真实分享URL保留于私有SQLite；已验证后由运营后台现有网盘审核绑定接口登记，暂未自动绑定，不增加新Token或开放审核权限。正式使用前验证官方CLI版本、命令、授权范围、分享明细、下载和活动归因。公网分享7天，保守记录6天有效期。没有活动后台真实凭证时，不统计有效拉新或收入。当前不支持自动重试不确定上传/分享、自动转存、外部文件或非v1版本，不申请付费会员。

## V3.7 单 Agent 夸克交付（2026-12-10）
资料发现、原创生产、独立审核、公网发布、夸克网盘交付及经营复盘由现有多鱼每日任务统一编排。审核后读取 .claude/skills/sidedo-quark-delivery/SKILL.md 并按其执行条件推进；无需新增 Agent 或任务。仓库 Skill 不是 ChatGPT 已安装插件，ChatGPT 当前无夸克连接器，长期 OAuth 及 CLI 执行须依赖实际授权的持久执行环境；未就绪记录 blocked 并继续研究及站内交付。不声称已安装或已授权，不重复上传，不向公开仓库写私有授权及分享凭据。真实归因、绑定及收益独立验收。

## 2026-12-10 实际 OAuth 阻塞验证
GitHub Actions 48525294978 实际安装官方 Skill 1.0.26，三个官方域名 DNS 成功、CLI help 成功。48530689689 与 48530951358 两次隔离 OAuth 初始化测试均未返回官方授权 URL；后一轮通过独立 headless 浏览器捕获排除单纯输出问题，返回 code -104，"无法识别当前 Agent 环境，禁止继续使用"。无账号、授权码、实际上传或外部副作用。当前 Chat 临时容器 DNS 不通；不能认为传入 agent_auth_code 会解决平台环境限制。官方帮助 https://www.quark.cn/documents/help/quark-drive-skill 明确支持千问办公助理、WorkBuddy、Codex、OpenClaw、Hermes、豆包工作等；公开 issue https://github.com/quark-clouddrive/quarkclouddrive_offical/issues/4 同样有 Docker 独立后台及授权码登录 -104。不得伪造 Agent 身份、修改官方 CLI 或绕开环境限制。当前 blocked-provider-runtime；恢复条件为官方认可的真实持久 Agent 运行环境，或提供商正式开放平台接入。先验证该环境官方登录请求成功及授权可持久复用，才让用户授权一次。现有 Railway 服务属其他项目，Render 无现成服务；本次未新增任何付费资源、未向公开日志写授权 URL 或凭据。现有经营任务继续其它轨道。
