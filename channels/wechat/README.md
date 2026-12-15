# 外快微信渠道 V0.1

复用 https://aiwaik.cn 现有公开 API。小程序游客只读：原创研究、副业库、学点啥、免费领，正文、安全同源图片、分页、已加载搜索、分享、本机收藏。教程保留原文、作者和许可；部分源失败明确提示。未接入账号统一、订阅消息、支付、外部福利领取、网盘交付；不收集手机号、OpenID 或用户行为，不复制数据库。

## 小程序开发预览
微信开发者工具导入 channels/wechat，project.config.json 使用 touristappid 作为开发占位，不是真实 AppID。真实小程序需用户在微信公众平台拥有账号、合规资质、AppID，并按当时平台要求配置 https://aiwaik.cn 请求域名及备案/隐私/类目。当前无法核验官方文档页面或实际账号权限，不能宣称已满足审核或已上传。不要关闭域名校验作为上线方案。正式运行需真机、三网、内容完整性及平台审核。

## 公众号
`node channels/wechat/official-account/export-draft.cjs opp-真实编号 output.json` 从当前公开版本读取原创研究，生成本地 HTML 草稿包；未调用微信接口，不发消息，不上传图片，外部平台版权、封面、账号权限需单独核验。图片仅列审查清单，不伪装公众号素材 ID。后续接入真正草稿箱前需要公众号类型、已获授权 AppID/服务端 Secret 和必要权限，凭据仅放服务端密钥存储，不提交 Git 或聊天。

测试：`node --test channels/wechat/channel.test.cjs`。合成样例不计入真实内容、反馈或经营结果。

官方文档入口（当前未能直接读取核实）：https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html 、https://developers.weixin.qq.com/doc/offiaccount/Draft_Box/Add_draft.html 。
