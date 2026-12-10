---
name: sidedo-quark-delivery
description: 多鱼同一经营 Agent 在资料发现、原创生产、独立审核及公网读回后执行的夸克网盘交付技能；仅操作授权专用目录。
---
# 多鱼夸克网盘交付 Skill（V3.7）
本技能是同一 Agent 的经营阶段，不创建第二 Agent、第二定时任务或新增多鱼 API Token。逻辑共用经营上下文，实际 CLI 执行须有能访问夸克且持久保存 OAuth 授权及私有交付账本的运行环境。仓库和 ChatGPT 任务读取 Skill 不等于 CLI 安装、授权或执行成功。
## 执行前
读取 ../sidedo-daily-operator/references/material-contract.md、drive-first-contract.md（均在 daily-operator/references 下）、docs/SIDEDO_QUARK_DELIVERY_V36.md、drive_loop/quark_kit.py 及最新官方 Skill 文档 https://github.com/quark-clouddrive/quarkclouddrive_offical 。只使用官方授权流程；不收集或显示密码、验证码、Cookie、授权码、配置及私有 FID。安装和 OAuth 仅在经用户确认的持久执行器上完成；限制授权范围至多鱼专用目录。不启用付费服务、不擅自申请推广计划、不读取无关私人目录。当前 Chat 临时容器或 GitHub hosted runner 不作为长期授权存储。
## 同一经营循环
1. 从实际公网目录与独立审核归档选择适合下载的原创资料，或有明确商业分发许可的文件（后者仍走专项权利审核，目前此适配器仅支持 v1 原创 kit）。不因网盘收益要求所有正文强制转存。
2. 使用 drive_loop.quark_kit prepare 对比公开完整 kit 和原始审核包，生成真实 ZIP 与 SHA256；首批可用既有 Git 分支交付包，后续按实际已审核 ID 和版本执行，不固定选题。
3. 持久执行器存在且已授权时，用 quark_kit upload 上传专用目录；核对真实返回并独立下载实际文件，再执行 verify。不得用本地原件冒充回读。未授权或无法访问就记录 blocked，继续其它经营阶段。
4. 文件哈希通过、明确有分享权限后，share 与 check-share 校验分享清单；不自动重复未确认的上传或分享。当前验证阶段独立下载仍需真实下载文件，自动下载与自动后台绑定尚待联调。
5. 经实际运营审核接口绑定资料 ID、版本、真实链接及有效期；用户端公开正文不受阻。链接过期或撤回时停止发放；重验才恢复。不要将分享 URL、提取码、账户标识或 OAuth 凭据提交 GitHub；仅归档公开安全的状态、资料 ID、哈希、字节数与核验时间。
6. 按实际活动条款分别记录上传、下载校验、分享、绑定、有效转存、拉新、待结算、到账；没有后台证据则 unknown，不自动自邀或刷量。将阻塞/下一步写入原每日复盘，而非结束全部工作。
## 状态
prepared / uploaded / readback-verified / share-created / share-verified / production-bound / attribution-verified / settled 分开。任何未完成阶段不得升级为成功。用户授权前不运行真实写入动作。

## 2026-12-10 实际 OAuth 阻塞验证
GitHub Actions 48525294978 实际安装官方 Skill 1.0.26，三个官方域名 DNS 成功、CLI help 成功。48530689689 与 48530951358 两次隔离 OAuth 初始化测试均未返回官方授权 URL；后一轮通过独立 headless 浏览器捕获排除单纯输出问题，返回 code -104，"无法识别当前 Agent 环境，禁止继续使用"。无账号、授权码、实际上传或外部副作用。当前 Chat 临时容器 DNS 不通；不能认为传入 agent_auth_code 会解决平台环境限制。官方帮助 https://www.quark.cn/documents/help/quark-drive-skill 明确支持千问办公助理、WorkBuddy、Codex、OpenClaw、Hermes、豆包工作等；公开 issue https://github.com/quark-clouddrive/quarkclouddrive_offical/issues/4 同样有 Docker 独立后台及授权码登录 -104。不得伪造 Agent 身份、修改官方 CLI 或绕开环境限制。当前 blocked-provider-runtime；恢复条件为官方认可的真实持久 Agent 运行环境，或提供商正式开放平台接入。先验证该环境官方登录请求成功及授权可持久复用，才让用户授权一次。现有 Railway 服务属其他项目，Render 无现成服务；本次未新增任何付费资源、未向公开日志写授权 URL 或凭据。现有经营任务继续其它轨道。
