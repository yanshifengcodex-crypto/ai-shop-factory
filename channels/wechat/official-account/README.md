# 公众号草稿离线验收与操作

从 `/api/experience/public` 读取当前公开原创研究。给出版本号时，当前公开版本必须完全匹配。下面的示例需要替换为实际文章编号、版本和输出路径。

```sh
node channels/wechat/official-account/export-draft.cjs opp-example preview.json 4 --html preview.html
node channels/wechat/official-account/submit-draft.cjs approved.json --check-only
```

`preview.html` 可直接用浏览器打开。正文图片保留待审占位，JSON 包含封面、正文图片的公开地址及署名、权属和来源。正文图片标记须单独成行，无法匹配的素材或标记会明确报错。JSON 的 `review_manifest` 可复制为审核清单。审核人确认文章、平台权限及所有素材后，才将 `decision` 改为 `draft-only`，并将 `rights_confirmed` 和 `platform_rules_confirmed` 设为 `true`。V2 的 `review_sha256` 同时绑定标题、摘要、原文页、正文哈希和素材元数据。旧版审核清单须重新导出和审核。

`--check-only` 使用公开 API 再核对当前版本，验证同版本图片地址、实际 SHA-256、PNG/JPEG 类型和 1 MB 上限。此模式无需公众号凭据或回执目录，只读取外快公开接口和媒体。离线回归将这些读请求和所有微信请求替换为合成响应。

授权传输沿用 `--confirm-draft-only` 和现有私有环境开关。请在核对公众号最新官方规则与真实账号权限后使用带备份的单一私有回执目录。当前脚本按账号、文章和版本独占写入并保留已有旧版回执。操作前后版本发生变化时停止，传输中断后保留原回执文件。同一套回执不可同时使用旧版传输脚本。回执按阶段记录素材和草稿请求，`draft-created-not-published` 表示微信新增草稿接口曾返回草稿 ID。

有本地回执编号后，可显式执行一次只读草稿核验。授权条件沿用现有私有公众号环境，使用提交时同一个公众号和回执目录。

```sh
node channels/wechat/official-account/submit-draft.cjs --verify-receipt private-receipts-dir receipt-key
```

命令只获取令牌并按回执中已有的草稿 ID 查询一篇图文。它将核验结果追加到原回执，不输出草稿正文或临时链接。核验新回执时比对提交后的 HTML 哈希、封面素材 ID，以及标题、作者、摘要、来源链接和评论配置的指纹。旧回执可核对 HTML 与封面，标为 `draft-readback-legacy-matched`。回读与提交发生差异时返回 `draft-readback-differed` 和差异类别，并以非零状态退出；微信可能调整 HTML 或自动填充摘要，需人工查看差异。回执缺草稿 ID、账号不匹配或请求失败时先人工核对，不删除防重复记录。

接口字段按[微信官方获取草稿详情文档](https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_getdraft.md)核对。本轮使用合成响应测试，真实账号权限、内容转换及草稿箱读回仍待联调。

```sh
node --test channels/wechat/channel.test.cjs channels/wechat/official-account/draft.test.cjs
```
