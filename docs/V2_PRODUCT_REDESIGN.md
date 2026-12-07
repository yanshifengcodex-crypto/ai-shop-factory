# V2.0 产品重构（2026-12-07）
用户在 16:07 北京时间明确解除 V1.6 设计冻结，要求 Apple Design Skill 重构所有页面、使用常见邮箱/账号密码体系、参考成熟产品而非密钥原型。V2 在独立分支开发，未合并 main 或部署生产；两条经营 Loop 及真实收益验收仍为核心任务。
## 本轮实际实现
- 阅读仓库 .agents/skills/apple-design/SKILL.md 和 animation-performance/SKILL.md，参考 Apple HIG（color、typography、layout）、Gumroad 用户资料库及 Supabase Auth/OWASP。六份共享样式调整灰白、黑灰、蓝色主操作，去掉暖绿风格；首页由装饰图改为实际可点击的情报、资料、工具三入口，用户主导航增加订单、后台入口移到页脚；情报、个人空间、经营工作台、管理员登录和旧商机页面移除旧静物图。保留现有路由与业务数据。
- 新账号 UI：邮箱（作为登录账号）、昵称、用户自定密码和二次确认、密码显隐、验证码输入、重发、忘记密码和重置。旧版登录仅为兼容，正式 email 模式禁止旧版新注册；未配置 email 模式时仍为 legacy 测试兼容。
- customer.mjs 增加受配置门禁的 Supabase Auth REST 适配；固定 HTTPS Supabase 项目 origin、禁止重定向、服务端检查已验证 email 与 provider UUID，通过稳定 UUID 映射现有 D1 sf_users；密码/认证 token 不存 D1，不返回 provider token。保持 HttpOnly 同源 Cookie，独立管理员认证。新增按 IP 与邮箱（散列）限流。密码重置撤销旧 app 会话，但并发安全需专项验收。现有旧密钥账号不能自动按邮箱或昵称合并；真实迁移待开发。
- 配置：SHOP_AUTH_MODE=email、SHOP_AUTH_URL、SHOP_AUTH_PUBLIC_KEY（仅 publishable/anon，不使用 service_role）、SHOP_AUTH_SMTP_READY=1（必须实际完成邮件配置才设置）。Supabase 项目要求开启 Confirm Email，配置 signup/recovery 6位验证码模板、邮件发送与滥用防护。默认 SMTP 仅团队地址/2封每小时，不用于正式用户；未创建服务、未配置真实邮箱、未发送实际邮件。配置门禁不等于已验证生产服务。
## 真实验收
- 第一轮视觉样式 ffae96a 的 Cloudflare 47777909431、国内容器 47777909369、MVP 47777909388 全部 success；仅第一轮视觉基础，不是最终 V2。
- 后续 V2 页面及账号代码 b60e648/5cb0855 首轮 CI 暴露 customer.mjs SQL 字符串引号语法错误（47779182133、47779182022、47779235336），9588d4a 修正。最新 CI 47779345969 / 47779345762 / 47779345972 尚待最终日志。新增 provider adapter mock/确认身份/未配置门禁、Chromium 新首页导航及邮箱表单测试；真实邮件、真实 provider 和 D1 全链路尚未验收。旧 ui_release 标记暂保留；正式 V2 预览前更新标记及相应测试。保留原版 WebP 资产供历史检验，当前主要页面不再展示原静物图。
## P0 继续工作（必须完成才可发布 V2）
1. 查阅最新 CI，修复真实问题；实际截图逐页检查桌面、390px、320px，独立离线工具及动态详情页面也需审阅。不要把样式提交当作全部页面重构验收。
2. 核验真实认证 provider、SMTP 与免费额度/合规成本，在合法配置后完成真实邮件注册、验证、登录、重发、密码找回及旧会话撤销；通过账号旧凭证+新邮箱验证做稳定 UID 迁移，保留领取、收藏、订单、工具记录。增加账号注销、邮箱变更、密码更新、会话管理及相关安全/并发测试；当前 email 账号注销未开放，不能作为正式产品上线。
3. 核验普通用户全流程：浏览→搜索/分类→商品详情和内容预览→注册/登录→免费领取/实际下载→个人资料库→反馈；购买前合法支付资格、退款/售后/订单查询、真实到账另验，未配置时不显示虚假付款。新增明确隐私及服务规则、产品帮助、支持入口及真实空状态。
4. 核验经营后台两条 Loop、研究同步、授权网盘交付与真实渠道增长。功能与数据均保留，视觉重构不改变真实性口径。
5. 完成后再合并 main、原 Cloudflare 公网独立验收、核验真实发布标记；不购买资源、不迁移平台、不暴露密码/Token、不重复此前被阻断操作。参考：https://developer.apple.com/design/human-interface-guidelines/  https://gumroad.com/help/article/198-your-gumroad-library  https://supabase.com/docs/guides/auth/passwords  https://supabase.com/docs/guides/auth/auth-smtp  https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html


## 2026-12-07 第二轮：账号管理与用户帮助
- e261761 新增 GET account-security、POST update-profile、POST logout-other-sessions。服务端仅使用当前认证 uid，更新昵称时校验有效会话，退出其他会话须明确确认，不返回 token/hash，不影响其他账号；现有 legacy/email 账号统一使用。仅统计拾用有效会话，不是第三方登录或物理设备清单。
- 5344437 / b1f9cbf / 1902ec1 个人中心增加真实昵称编辑、会话查询、退出其他会话及对应灰白蓝响应式布局；切换账号时清理会话显示。
- 81e9d48 实际本地 SQLite 两项专项测试，覆盖昵称持久化、跨用户隔离、无效昵称、匿名/跨源拦截、其他会话撤销和当前会话保留。Cloudflare 47780430980 日志明确 31 tests / 31 pass / 0 fail；完整工作流仍因既有 smoke.mjs 旧首页文案断言失败，之前修正该断言的提交受工具限制，不重试该操作。MVP 47780430973、China 47780431060 实际成功。
- 7c4a65d / 5eff1a4 / 63cba14 增加 /#help、/#privacy 两个用户帮助与数据使用说明视图及页脚导航，连接现有资料、订单、账号和需求建议入口；没有虚构客服、退款、邮件或正式法律合规承诺。最新帮助增量容器 47780594263 success；Cloudflare 47780594250、MVP 47780594130 查询时尚在运行。尚未取得新版 Chromium 全页截图验收。
- V2 仍为独立开发分支，未合并 main、未部署生产。未开通认证服务或发送真实邮件、未改生产数据、未增加费用。后续优先完成真实邮箱认证、旧账号安全迁移、邮箱账号注销、真实客服/支付/交付与完整公网验证。继续保留经营闭环，不虚报收入。
