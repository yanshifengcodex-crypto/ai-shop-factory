# dual-v8 中国大陆运行方案
## 产品约束
中国大陆用户正常网络访问、人民币合规交易、国内模型及国内数据部署属于正式验收要求，而非仅海外公网展示。海外 Cloudflare Worker 仍作体验版；Cloudflare China Network 是 Enterprise 附加订阅并要求 ICP，不走该付费路径。
## 本次实现：共享业务底座的国内容器
复用 cloudflare/worker.mjs 全部业务路由、页面、经营循环、用户隔离、商品版本、订单数据结构。新增 Node.js 22 + node:sqlite D1 兼容适配器（prepare/bind/first/all/run/原子 batch），WAL/foreign_keys 开启；单机单进程使用持久卷。保留原 Python 版本。生产不包含测试入口。无 Cloudflare、D1、海外模型运行依赖。国内模式强制关闭 GitHub/HN 外部研究及 Stripe 密钥；没有海外请求时冷启动仅生成待验证原创假设。注册默认关闭，合规核验后才开启。国内模式数据库新建，现有 D1 数据不会自动迁移；迁移需另行导出、校验和备份，不能称已迁移。
本地测试：
```sh
cd cloudflare
export SHOP_PASSWORD='replace-with-a-strong-private-password'
export SHOP_CUSTOMER_REGISTRATION=on
node domestic/server.mjs
```
访问 http://127.0.0.1:8000/ 与 /admin/evolution。生产使用已合规备案的 HTTPS 域名、境内 ECS/轻量服务器等，费用需用户核实批准，不自动创建资源。容器：
```sh
docker build -f cloudflare/domestic/Dockerfile -t shop-cn .
docker volume create shop-cn-data
docker run -d --name shop-cn --restart unless-stopped -p 127.0.0.1:8000:8000 --env-file /secure/shop-cn.env -v shop-cn-data:/app/data shop-cn
```
env 示例 cloudflare/domestic/.env.example。SHOP_PUBLIC_ORIGIN 必须为真实 HTTPS 域名；Nginx/Caddy 负责 TLS，后端仅监听或发布到本机。可信本地反向代理必须覆盖 X-Real-IP，禁用公网直连后端；Docker 网桥不一定被识别为 loopback，若未确认代理来源，限流按网桥来源保守执行。每日 UTC 01:00（北京时间09:00）后单进程检查，每日一次；原持久化锁用于任务幂等。重启后可能补跑，失败需人工核查。生产备份用 SQLite 一致性备份或停服务后备份数据库及 WAL，不复制运行中单个 db 文件。
## 国内模型
阿里云百炼 OpenAI 兼容接口（北京地域），配置 SHOP_CN_AI_ALLOW=1、SHOP_CN_AI_KEY、SHOP_CN_AI_MODEL 及可选 SHOP_CN_AI_BASE；仅接受官方大陆域名。默认不开启，仍需管理端明确启用，原每日一次调用、输出限制及质量审核保留。没有免费额度保证，需确认模型实际价格、免费额度/到期停用及费用上限；无法保证费用上限时保持禁用。实际模型联调未完成。模型仅用于已审核后台生成，不直接提供开放式聊天。
## 国内商业化待完成
微信支付普通商户 Native API v3（PC扫码）、JSAPI/合规移动支付（手机场景），校验商户资质和数字商品类目、签名验签、订单查询、AES-GCM 解密通知、金额与商户号/APPID校验、真实订单、退款、结算及幂等；不使用个人收款码伪装商户接口。后续接入支付宝或经授权的合规数字商品销售渠道。需要国内实际可用的官方市场数据来源及推广授权；不使用违规爬虫或虚假拉新。
## 国内上线门槛
在境内提供互联网服务，核查 ICP 备案/许可、主体经营范围及自营数字商品具体资质；按属地主管部门和平台规则核查公安备案、生成式AI服务登记/备案适用性、生成内容标识、隐私告知、个人信息保护、消费者权益、售后与发票。不是仅备案即可商业化。国内部署、商户、域名均未开通，正式试用前完成真实国内网络多运营商访问及付款联调、数据库备份恢复、安全和风控验收。当前没有真实收入，不声称已经可在大陆公网正常运行。
## 验收
dual-v7 Cloudflare及MVP CI全部成功（47631153375、47631153330，合成支付事件，非真实交易）。dual-v8 新增真实SQLite HTTP持久化、用户隔离、无海外依赖的冷启动、发布、重启、事务回滚、国内模型模拟接口和Docker启动CI；尚待测试结果。海外预览保留。
官方参考：
https://developers.cloudflare.com/china-network/get-started/
https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope
https://pay.wechatpay.cn/doc/v3/merchant/4012791877
https://pay.wechatpay.cn/doc/v3/merchant/4012365342
https://www.cac.gov.cn/2023-07/13/c_1690898327029107.htm
https://xzfg.moj.gov.cn/mobile/law/detail?LawID=1756

## 优先级更新（2026-12-06）
国内适配暂缓，先完成现有环境真实经营验证，详见 [EXPLORATION_FIRST.md](EXPLORATION_FIRST.md)。国内容器 CI 47635137760 失败：经营循环 HTTP 503，Docker 测试未执行，根因待定位。保留现有代码与资料，不将国内运行视为已通过。
