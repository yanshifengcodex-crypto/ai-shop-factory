# dual-v7 商业试验与自动付费交付
## 定位与已实现
- dual-v6 Cloudflare、Python、Docker、Chromium 流水线均通过（47630044174、47630044166）。dual-v7 新增独立付费升级商品：冷启动免费样品发布后，每日循环自动生成执行复盘版待审草稿，增加完成证据、阻塞管理和周期复盘。默认试验标价9.90元，仅为假设，必须人工确认付费内容实际价值。已有免费权益不转为收费。
- 初版仅接 Stripe 正式 Payment Links；链接严格限制 buy.stripe.com HTTPS，不调用外部收款 API、不创建账户、不自动购买或退款。管理员必须拥有合法商户资格并配置真实链接及对应 plink ID、固定一次性人民币价格、退款/客服条款；审核原创、付费差异、价格、条款与授权后开放。大陆商户是否具备 Stripe 开户资格须另行核实，不能把支持中国消费者付款等同于支持大陆商户开户。没有合法账户时保持禁用。Stripe 可能收取交易费，Cloudflare 免费运行与支付费不同。
- Workers Secret STRIPE_WEBHOOK_SECRET（whsec_...）默认不存在。配置方法：合法商户在 Stripe 创建单价固定、禁止改数量、折扣、动态税额等会导致金额不一致的一次性 CNY Payment Link；在 Stripe Dashboard 配置 HTTPS webhook /api/payments/stripe，订阅 checkout.session.completed、checkout.session.async_payment_succeeded、charge.refunded、charge.dispute.created。将正式 endpoint secret 存为 Cloudflare Secret，不进入源码或聊天。检查支付页实际金额、商品和商户名称，配置售后与返回页面。正式开通前应先在独立测试环境进行真实 Stripe sandbox 联调，本版生产明确拒绝 livemode=false。
- 用户先登录创建订单，订单号作为 client_reference_id 附加给 Stripe；同一用户/商品仅一个订单。只读公开目录不含完整版付费内容，账户只能读取自己的已付款订单。回调验原始请求体 HMAC-SHA256、时间窗口300秒、正式事件、付款状态、一次性模式、订单号、payment_link、金额、币种、会话及付款唯一性，再确认付款并自动解锁交付。重复同一事件幂等；不匹配/重复实际付款进入人工异常列表，不自动退款。支付链接可重复使用，不能在本站保证不会发生重复扣款；提醒用户不要重复支付，商户须处理异常。支付链接暂停仅停止本站新订单，商户须同时在 Stripe 停用外部链接。
- 全额退款的签名事件匹配原付款后关闭后续下载，已下载文件无法撤回；部分退款、争议和账单须人工核对。保存退款最大累计金额以处理通知乱序。删除账户使订单与用户解绑，匿名核对记录仍保留，用户失去访问权益。
- 支付确认不等于实际到账。订单原始金额不是收入净额（部分退款未扣、费用未扣）；不自动写入已结算账本。实际结算/退款/手续费须核对平台账单后录入。每日经营循环读取付款订单统计并提示核对结算，无订单不虚构收益。
- 新增 sf_offers、sf_orders、sf_pay_refunds、sf_pay_alerts，保留全部现有数据。无需新付费云资源。/health revision=dual-v7。
## 验收与边界
CI 使用独立 D1 库、仅 CI 假签名密钥及合成正式格式事件，验证免费升级草稿、授权开关、链接校验、订单幂等、无签名/测试模式拒绝、金额不符、跨账户下载拒绝、正式格式签名确认、重复付款提示、退款撤销和零虚构已结算收入。未真实调用 Stripe 或发生资金交易；尚待CI、公网部署、真实商户资格、沙箱联调及第一笔实际收入验收。
下一步：支持适合目标地区的合规收款/网盘推广渠道，正式渠道外部发布，真实曝光与失败实验停止/替换机制，订单结算对账自动化。当前没有真实外部传播或盈利证据，冷启动上限规则仍保留，不把没有流量视为商品无价值。
参考：https://docs.stripe.com/payment-links/url-parameters 、https://docs.stripe.com/webhooks/signature 、https://docs.stripe.com/checkout/fulfillment 、https://stripe.com/global
