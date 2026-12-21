# 外快微信渠道 V0.1

复用 https://aiwaik.cn 现有公开 API。小程序游客只读：原创研究、副业库、学点啥、免费领，正文、安全同源图片、分页、已加载搜索、分享、本机收藏。教程保留原文、作者和许可；部分源失败明确提示。未接入账号统一、订阅消息、支付、外部福利领取、网盘交付；不收集手机号、OpenID 或用户行为，不复制数据库。

## 小程序开发预览
微信开发者工具导入 channels/wechat，project.config.json 使用 touristappid 作为开发占位，不是真实 AppID。真实小程序需用户在微信公众平台拥有账号、合规资质、AppID，并按当时平台要求配置 https://aiwaik.cn 请求域名及备案/隐私/类目。当前无法核验官方文档页面或实际账号权限，不能宣称已满足审核或已上传。不要关闭域名校验作为上线方案。正式运行需真机、三网、内容完整性及平台审核。

## 公众号
`node channels/wechat/official-account/export-draft.cjs opp-真实编号 output.json` 从当前公开版本读取原创研究，生成本地 HTML 草稿包；未调用微信接口，不发消息，不上传图片，外部平台版权、封面、账号权限需单独核验。图片仅列审查清单，不伪装公众号素材 ID。后续接入真正草稿箱前需要公众号类型、已获授权 AppID/服务端 Secret 和必要权限，凭据仅放服务端密钥存储，不提交 Git 或聊天。

测试：`node --test channels/wechat/*.test.cjs channels/wechat/official-account/*.test.cjs`。合成样例不计入真实内容、反馈或经营结果。

官方文档入口（当前未能直接读取核实）：https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html 、https://developers.weixin.qq.com/doc/offiaccount/Draft_Box/Add_draft.html 。

## V0.2 渠道完善
原生三入口：发现（原创研究）、资源（副业库、学点啥、免费领、资料库）、我的（本机收藏）。列表控制器共用，不重复实现请求与分页。资料复用 /api/customer/catalog 中 published goods 及 /api/materials/detail/:id；仅公开正文、行动表格，不获取私有附件或领取凭据。原生 Markdown 子集支持标题、列表、引用、代码、横向表格、同源已审图片；不解析 HTML、外链仅文本。公众号本地导出支持可选精确版本参数及原始 Markdown/HTML SHA256、排版与图片待审清单。根 CI 增加独立微信渠道 Node 测试及脚本语法检查，微信代码单独提交也触发。当前仍未进行微信开发工具编译、真实账号登录、草稿箱提交或真机审核。

## V0.3 staged account backend
Default disabled. Existing verified email account must approve its own five-minute one-time code at /wechat-connect. No auto-registration, no merge by nickname/email, no raw OpenID or session_key persistence. Native scoped 24h bearer is separate from browser cookie but anchored to existing session revocation/deletion; only profile and existing benefit saves allowed. Requires real AppID and server-side secret, explicit SHOP_WECHAT_ENABLED=1, official docs/privacy and real-device acceptance before enabling. Other content bookmarks remain device-local. Mock provider tests are not a real login or WeChat platform acceptance.

V0.3 native UI: My page handles explicit consent, sign-in, generating/copying a pairing code, copying the web pairing URL, sign-out and shared freebie favorites; local bookmarks stay separate. The website pairing route is /wechat-connect. No actual platform credentials or live calls have been used. Account merge/signup, other synced bookmark types, and authenticated download remain deferred.

V0.3 verification note: initial backend test used an invalid ID while expecting the missing-resource status; corrected to test both 400 and 404. Added shared benefit writes/reads, cross-account isolation, expired code and unlink revocation. Actual provider integration remains disabled and unverified. The website binding screen can be opened using the copied address; no new credential or public registration is required for the staged tests.

## V0.4 公众号草稿箱传输（默认关闭）
新增 `official-account/draft-transport.cjs` 与 `submit-draft.cjs`，不接入任何定时任务。只允许当前公开原创研究的精确版本；须由授权操作者核对公众号当前权限与规则、正文和所有图片版权，按[公众号草稿离线验收与操作](official-account/README.md)导出和审核 schema_version:2 清单。无封面、媒体字节不符、内容版本变化、未经确认、超出本地保守限制均停止。图片仅当前文章同源公开路径，PNG/JPEG ≤1MB 为本地限制。通过服务端凭据换取令牌，封面永久素材、正文图片上传、草稿新增；不实现发布或群发。命令 `node channels/wechat/official-account/submit-draft.cjs approved-manifest.json private-receipts-dir --confirm-draft-only`。必须另行配置 WAIKUAI_WX_DRAFT_ENABLED=1、WAIKUAI_WX_OA_APPID、WAIKUAI_WX_OA_SECRET（私有环境），正式使用前核对最新官方文档和实际账户权限；本轮官网搜索未返回可验证文档，API 形态仅为待联调实现。使用单一持久私有回执目录，按账号、文章和版本独占锁，兼容识别旧版回执，失败或不确定时不得删除锁重试，先到实际草稿箱与素材库核对。不得把凭据、审核清单或私人回执提交 Git；不同机器不能各用独立目录。当前仅 mock 传输测试，未上传真实素材、未创建真实草稿、未发布文章。后续需对真实草稿箱读取回执及小程序关联进行验收。

### 2026-12-15 交接修复
公众号纯本地预览使用明确的单参数回调渲染正文，图片保留待审占位，只有草稿箱传输才使用经核验的上传映射。小程序「学点啥」的双源读取中，单源空响应、格式错误或同步抛错不再盖掉另一源的可用内容；双源失效仍显示不可用。Node 回归覆盖两条路径。没有调用真实微信接口、使用账号密钥或进行真机验收。


### 接手后的渠道回归

- 微信开发者工具 2.01.2510290 成功打开游客项目。工具自带 `wcc` 和 `wcsc` 编译四个页面、共用模板及应用样式通过。自动化端口报告基础库 3.17.4，常规页面读取超时，随后通过官方自动化 SDK 的 `evaluate` 在游客模拟器逻辑层验证三条路径，使用真实公开 API 和临时项目的本机收藏。正式小程序尚未注册，正式 AppID、微信登录授权、请求域名白名单、真机以及实际控件点击和视觉展示仍待验收。
- `miniprogram.test.cjs` 运行实际页面控制器和模拟微信请求，覆盖发现进入正文、资源打开详情、我的收藏重开与取消，以及空态、弱网重试和切换栏目时忽略过期请求。用 `WAIKUAI_WECHAT_LIVE=1 node --test channels/wechat/miniprogram.test.cjs` 可额外读取五类真实公开目录及各首条正文，该用例默认跳过。
- [公众号本地预览、只读素材校验和草稿回执](official-account/README.md)使用 V2 审核清单。本轮只导出公开文章并读取其封面，真实草稿箱仍待授权联调。


### Web 与小程序使用同一微信账户

网页从个人中心打开「使用微信登录网页」，生成 5 分钟有效的一次性登录码。用已绑定同一邮箱账户的微信登录外快小程序，在「我的」确认自己浏览器上的登录码，再回网页完成登录。首次绑定仍通过已有邮箱账户确认，账号不会按昵称或邮箱猜测合并。

线上开通需要在微信公众平台为正式小程序配置 `https://aiwaik.cn` 为 `request` 合法域名，并在现有 Worker 私有环境配置 `SHOP_WECHAT_APPID`、`SHOP_WECHAT_SECRET` 和 `SHOP_WECHAT_ENABLED=1`。访客仍可读公开内容。AppSecret 只保存在服务端。

### 小程序原生布局回归

在独立游客项目中启动微信开发者工具自动化。使用本地安装的官方 `miniprogram-automator@0.13.0`，将脚本连到工具的自动化端口。端口与开发者工具 HTTP 服务端口分别配置。

```sh
WAIKUAI_WECHAT_AUTOMATOR=/absolute/path/to/node_modules/miniprogram-automator \
  node channels/wechat/native-layout-smoke.cjs 9420
```

脚本通过微信原生节点坐标检查发现栏目的间距与点按尺寸、研究和资源卡片宽度、阅读底栏和登录入口。游客项目需要能读取现网公开目录。
