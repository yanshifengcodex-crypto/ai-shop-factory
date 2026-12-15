# 外快 AI 插件 V2：摘要配对（非标准 OAuth）

目的：普通 ChatGPT 对话发起连接，管理员在 aiwaik.cn 确认授权，密钥不进入聊天、剪贴板、URL 或 GitHub。沿用 V1 独立凭据表及四个投稿接口，不改变旧研究 Token、审核凭据或 OIDC。

## 协议
1. 现有私有 Site 服务端在确认调用者为站点所有者后，用 CSPRNG 生成 32 随机字节，编码为 wk_agent_v1_ 加 64 位十六进制。保存在该所有者专属的私有持久存储；不得写浏览器存储、日志或工具输出。计算整个 token 的 SHA256。返回指纹及 https://aiwaik.cn/admin/agent-credentials#pair=<sha256>。URL fragment 不包含明文凭据。
2. 管理员先登录运营后台（未登录时需登录后重新打开配对链接），对比发起方与授权页完整指纹、输入名称/有效期，勾选同意。POST /api/admin/agent-credentials/pair {name,days,challenge,confirm:true} 经既有身份和同源验证，原子插入摘要；不会返回 token。已存在摘要即使撤销或过期也不允许重新激活。
3. Site 服务端 POST /api/research/agent-status，Bearer 使用自己保存的 token；仅新独立凭据可成功。401 表示未批准、撤销或过期，其他错误应报告，不伪称连接成功。其后复用现有投稿/图片/回执代码。撤销与有效期仍在后台管理。
4. 配对链接只代表公开摘要，不能单独登录或调用写入接口。不得批准陌生来源的链接；配对请求必须由用户自己的可信私有插件发起并核对指纹。客户端建议10分钟内完成，后端未把链接时限作为安全边界；摘要一经授权不可重放。未配置时不允许匿名投稿，不开放审核或发布。

## Site 接入
现有插件 ID 和 App 绑定不变；不要重建插件。真实 Site 代码尚未在此聊天工具中开放。参考 `site_connector/agent-pairing.mjs`（服务器专用），将 begin/check 封装成 begin_authorization、check_authorization 两个工具，要求宿主验证的所有者身份；所有工具共用同一持久、访问隔离的私有存储，并串行化 begin 修改，不能信任模型传来的 owner id。实现安全存储与授权检查后，调用 tokenForServer 作为现有请求的 bearer 来源。老 Site Secret 可以继续作为显式兼容模式，不要覆盖原值或默默切换身份。tokenForServer 绝不能注册成工具；不返回 token、存储对象或 Authorization 头，不写日志。不支持安全持久存储/所有者验证时停止，不部署不安全版本。

## 验收
后端测试覆盖审批前拒绝、未登录/跨站拒绝、显式确认、摘要不能当凭据、批准后状态、旧研究凭据不能假冒配对、撤销与重放拒绝。公网验收要求两域名 agent_pairing_revision=1。仍需在原 Site 中实现私有存储、所有者验证与工具，再验证普通聊天发起连接 -> 用户批准 -> 状态 -> 真实稿件入库及独立读回。当前不声称完成 Site 部署，V1 手动授权仍可用。