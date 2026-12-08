# SideDo 真实邮箱接入验收（2026-12-08）
基线 main 0339a5bfcde96a8702cdcf2ae677a65d3f687749，公网 r6 已通过 30/30 路由及旧密钥账号实际验收。
## 证据和当前阻塞
Supabase ai-shop-factory-auth 项目 ACTIVE_HEALTHY；只读统计 auth.users 共0、确认账号0、confirmation_sent_at 非空0、recovery_sent_at 非空0。此前用户报告 163 SMTP 已配置，但无真实收件/验证证据。wrangler 已配置 Supabase URL/公开 key，未开启 SHOP_AUTH_MODE=email 或 SHOP_AUTH_SMTP_READY=1。不得把服务健康、HTTP 202 或合成邮件测试当作真实投递。官方文档要求 custom SMTP、确认邮件与合理 OTP 时效。需核对 Confirm signup 和 Reset password 模板均显示 {{ .Token }} 六位验证码，确认邮件未关闭，SMTP 发件地址与授权正确。默认 SMTP 不是面向公众的生产服务。
## 本批实施
管理员保护的 /admin/email-check 及 /api/admin/email-check/{email-register,email-verify,email-login,email-resend,email-recover,email-reset}，复用真实 customer 认证流与速率限制，仅管理员请求使用临时 email gate，不改公开账号模式或认证秘密。页面与脚本由管理员保护；同源 POST，固定操作白名单；不记录密码、OTP、provider token。用户须以独立浏览器/隐私窗口登录后台，并仅使用可控制的专用测试邮箱。实际确认会创建测试账号并设平台会话（不是模拟），现有会话可能被替换；注销门禁未开，账号需后续清理，不用常用账号测试。正常用户仍使用 r6 旧密钥兼容流程。
## 门禁
1. 真实接收注册邮件，六位 OTP 验证成功，确认 Supabase 邮箱已确认且平台身份对应。
2. 错误密码拒绝，正确密码登录，找回邮件实际送达；用恢复 OTP 更新密码，旧密码/旧会话拒绝、新密码成功。
3. 补真实邮件异常（限频、垃圾箱、超时、错误验证码）和安全注销配置，旧账号迁移后保留记录；不暴露服务角色密钥。
4. 只有真实邮件验收后才设置 SHOP_AUTH_MODE=email / SHOP_AUTH_SMTP_READY=1 并独立回归公网。管理员验收入口不等于面向全体用户开放。生产数据与SMTP配置未改动。
代码测试提交 2926d1d95469ff6f64edfac1d4bf2d92d6948d97，待确认完整 CI。

## 后续注销验收

管理员验收页新增专用测试账号注销。先用重置后的新密码登录，在同一浏览器会话输入当前邮箱与密码，并输入 `DELETE`。注销依赖 Worker 中的 `SHOP_AUTH_DELETE_READY=1` 和服务端密钥 `SHOP_AUTH_SERVICE_ROLE_KEY`。这两项就绪后，可在开放公众邮箱注册前验收注销及定时重试。注销端点同时验证运营登录、同源请求、当前邮箱账号会话和密码。HTTP 200 表示清理完成，HTTP 202 表示已停用、清理仍在处理。

真实验收应分别确认注册与找回邮件送达、错误密码与验证码被拒绝、重置后旧密码和旧会话失效、新密码可用、注销后账号和会话无法再用。公网 `/health` 的 `email_acceptance_revision` 可确认验收代码部署版本。该字段仅表示版本。

## 公网注册实测结果

2026-12-08 08:36:38 UTC，公网验收版本 5 的管理员注册请求到达 Supabase Auth。生产日志记录 `POST /signup`、`user_confirmation_requested`，SMTP 返回 `535 Authentication failed`，Supabase 返回 HTTP 500 / `unexpected_failure`，SideDo 验收页显示 HTTP 503。首次请求遇到的 Worker 出站兼容问题已在版本 5 修复。SMTP 发件凭据仍需在 Supabase 控制台更新，随后重新发起实测并确认实际收件。未验收邮件投递、验证码、邮件密码登录、找回或邮箱账号注销。

## 真实收件与模板修正

SMTP 认证恢复后，测试用户确认收到注册邮件，邮件仍使用 Supabase 默认英文确认链接，无法在六位验证码表单中完成验收。已在生产 Supabase 控制台将发件人显示名称设为「多鱼」，将 Confirm sign up 和 Reset password 改为中文主题和正文，使用 `{{ .Token }}` 显示六位验证码。已通过公网管理页请求重发。待确认新邮件在 QQ 邮箱的显示效果、六位码验证及找回邮件的实际投递。

## 生产回跳与批量验收

生产控制台原有 Site URL 为 `http://localhost:3000`，已改为 `https://ai-shop-factory.yanshifengcodex.workers.dev/account` 并重新打开控制台核对持久化。既有确认链接不作为新版验证码模板的验收结果。Supabase 记录了测试邮箱确认及找回请求时间，仍待实际收件和重置。

独立公网 HTTPS 批量检查通过：10 个用户页面、5 个公开 JSON 接口、11 个带运营身份的 JSON 接口和 18 个匿名拒绝检查。另用两个一次性旧版账号验证资料更新、工具记录持久化、跨账号隔离、撤销其他会话、订单与资料历史等私有读取。两个临时账号均已注销，旧会话和密钥均被拒绝。尚未覆盖真实支付、运营写入全流程和邮箱账号注销。

## 真实找回与密码登录

公网版本 6 将注册、找回和旧账号迁移的验证码校验统一为 Supabase 支持的 6 至 10 位数字，保留前导零。生产注册与找回邮件使用通用验证码措辞。测试用户实际收到 8 位找回码；通过公网验收 API 用该码完成改密，错误密码拒绝，新密码创建邮箱账号会话。六个登录态接口实测可读，退出后原会话返回 401。邮箱注销预检返回 503，仍需配置 Worker 的服务端注销凭据并实测。公众邮箱注册尚未开启。

## 真实邮箱注销验收

配置 Worker 的注销凭据后，用独立验收邮箱的真实找回码重置密码，两次密码登录得到同一用户的两个独立会话。经密码复核提交注销，公网返回 HTTP 200、`completed: true`；两个旧会话及用新密码再次登录均返回 HTTP 401。Supabase 只读统计确认账号已清除。当前公众邮箱注册仍待新版注册验证码的完整实测。
