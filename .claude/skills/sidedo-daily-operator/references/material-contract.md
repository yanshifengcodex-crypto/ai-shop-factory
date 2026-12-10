# V1.5 资料经营合同

最新要求：站内展示优先，只有具有保存、编辑、运行价值的文件才选择网盘。按 knowledge-plan-contract.md 记录每日选题和 page/hybrid/drive 决策。不得要求所有资料走网盘。

优先遵循 [副业资料与网盘交付合同](drive-first-contract.md)，本文件仅定义数据库兼容协议。格式不限定 PDF；collections 目前只是私有 PDF 专用技术接口，不是全部资料的收集合同。

## 独立资料任务（每天执行，不用情报凑数）
先执行 [实战知识内容合同](actionable-content-contract.md) 的编辑门。每份应以具体用户任务为单位，包含真实入口、输入/配置、预期结果、失败处理、至少一个完整例子和可验收交付；资源索引或仓库简介不可单独作为成品。

先检查用户反馈、现有资料标题、历史入库包和运营记录。选择一个有真实使用场景的专题，搜集候选 20–50 项是建议目标，实际发现数以读回为准；深读 5–10 项、登记 3–5 项优质来源、生产 1–2 份原创资料是建议而非强制数量。没有合格内容时提交空数组并说明原因，不制造来源、需求、下载量或收益。

优先寻找与真实副业任务直接相关的授权实战教程、项目源码、模板、工作流、视频、素材、案例和实用数据；不以教材为主。打开原始材料，检查作者、版本、文件级权利、更新日期、使用价值、商业用途、地区和隐私。公开可访问不是授权；资料来源默认 link-only。对于授权不明、付费课程、泄露文件或未经授权网盘资源，仅保留合法公开入口或放弃。不得将第三方原文改写冒充原创。

## 投递协议

在目标 GitHub main 创建 docs/ops-agent/material-inbox/YYYY-MM-DD.json（北京时间）。它独立于情报福利 inbox，已成功投递的同日包不得覆盖；每日记录仍写 docs/ops-agent/daily/。先核对 cloudflare/material-inbox.mjs、cloudflare/goods.mjs、cloudflare/library.mjs 的实际合同。只允许公开内容。最大64KiB，JSON 无围栏；schema_version=2；所有内容均待审。

结构示例（不可原样提交）：

```json
{
  "schema_version": 2,
  "day": "YYYY-MM-DD",
  "state": "review-required",
  "published": false,
  "sources": [
    {
      "title": "真实公开材料名称",
      "url": "https://example.org/original",
      "kind": "tutorial",
      "rights": "link-only",
      "state": "review-required",
      "evidence": "已读原文的事实、时间与许可限制，12至300字"
    }
  ],
  "materials": [],
  "collections": []
}
```

sources 0–10 项；title≤120，url≤500，kind 为 ai/tutorial/template/tool/business/other；evidence 12–300，描述核验事实及限制。不得把 rights 改成 permission-recorded，已有运营授权不覆盖。

materials 0–3 项；每项 {id: UUIDv4,kind:"original-kit",state:"review-required",published:false,sources:[本包 sources 中已登记的原始 URL],kit:{title,summary,sections:[{heading,body}],rows:[[阶段,行动,状态,备注]],limitations}}。长度与 V1.1 kit 一致（4–10节，4–30行）。每份有明确使用场景、可复制步骤或模板、可测验收及限制；建议至少一份独立案例，不写虚构已测试。原创内容经审核后可下载在线指南、MD、CSV、ZIP（guide.md、actions.csv、manifest.json）；ZIP 由服务器从已审核版本生成，不上传任意 ZIP。旧 inbox 的 material 设为 null，避免同一资料重复提交。

collections 0–3 项，仅实际合法下载并检查 PDF 后提交元数据：{published:false,state:"downloaded-review-required",commercial_clearance:false,sha256:真实64位小写哈希,title,authors,source:本包 sources 的 URL,license,license_url,category,bytes:真实整数,pages:真实整数}。1KiB–40MiB，页数1–20000。未知哈希、页数或未下载，不能提交该项，只登记来源。绝不把 PDF 二进制、私密文件、凭据或有权利限制的内容提交公开 GitHub。此清单只登记 awaiting-file，不代表已存储。若有已授权私有文件上传能力，使用既有 scoped research API（PUT /api/research/file/<sha256>，application/pdf）或已登录后台文件上传；核对真实存储回执后才能称已入库文件，文件级许可、质量、署名审核仍必需。网盘必须使用有权客户端，实际上传并下载核验 SHA-256 与分享范围、撤回，不存在授权就记录 blocked。

## 验收与复盘

从 https://ai-shop-factory.yanshifengcodex.workers.dev/api/editorial/material-status 读取真实回执。sources 是来源登记匹配数；materials 是原创待审草稿匹配数；awaiting_files 是接受的文件元数据数，不是实际存储数。后台 /admin/evolution#view-materials 查看材料来源、文件库及同步记录；#production 独立审核原创商品。GitHub 投递与 D1 入库、审核上架、真实下载和网盘分享分开汇报。没有权限时等待审核，不虚构发布。重复来源保留历史，冲突不覆盖，复用稳定 ID 避免重复商品。

## V1.3 保留的可选 PDF 技术能力（非经营主线）

- 已暂停的固定出版社收集试点：Business/Technical Mathematics（BCcampus；英文大学基础商业数学；920页；此前实际下载的 SHA-256 为 43e842a707630d769dac73e60f566cafbe23c9b9978c169b469f4ad0f4dc96f7）。出版社 CC BY 4.0 且注明例外，先私有待审，不自动取得商业再分发权。服务端只接受代码内固定下载源、同一原站重定向、精确哈希与字节数；每日本试点最多一次，总计最多三次，不因失败擅自扩大范围。不得提交任意下载 URL 让服务端访问。未来候选须经来源及文件级授权复核再登记允许下载的版本。
- 私有文件实际存储后可由运营者核对完整内容、许可例外、恶意内容/嵌入附件及原作者署名。通过后使用后台 /api/admin/library/attach 将该文件绑定至相应原创导读的待审商品具体版本，填公开署名及具体核验依据。之后独立完成商品四项审核才能上线。已发布版本的 PDF 仅已领取的登录账号可以下载；不使用公开存储地址或长期分享凭据。撤回文件授权会阻止所有绑定版本的新下载（不能收回用户此前下载的本地副本）。不要将第三方文件描述为原创或已获许可的其他版本。
- 原始文件收集回执：/api/editorial/pdf-status；必须看到 stored:true 且实际状态与 private library 读回匹配才称已入库。商品目录出现 pdf 元数据并真实测试领取后下载原件才算完成第三方文件交付。若未获得后台发布权限，报告待审；若网盘未授权，站内交付与网盘分享分别报告。当前不自动操作外部网盘，不伪造链接或收益。

## V2.1 直接待审入库
原样 POST /api/research/material-inbox（64KiB、Bearer研究专用凭据），最近7日、原字节幂等。回执区分来源、原创草稿、待存储文件，不视作已发布。归档、直接同步、旧Cron可互补；统一批量审批仅站内无附件原创，授权文件另走原流程。详见 docs/SIDEDO_CONTENT_PIPELINE_V21.md。

## V3.5 同日补充资料与福利
在当天主清单已成功归档后，允许额外原创资料 material-1..3（每批1–3个原创包、1–10来源、collections为空，schema_version:2，track:material）和福利 benefit-1..3（每批1–5项福利、editorial空、material:null，schema_version:1，track:editorial），手记 extra-1..3 不变。按北京时间当天或昨日，在 docs/ops-agent/supplemental/YYYY-MM-DD/{batch_id}/ 保存 manifest.json 与 review.json，均含 batch_id，原字节哈希及逐项审核；合法推广和第三方文件仍走专项流程。归档触发既有补充发布流水线，分别确认真实数据库回执、首次发布、完整公开正文/行动表或福利条件读回。不可覆盖成功包或重复发布。不要将站内原创建议等同于已上传网盘或实际领取。新质量评审按V3.4。

## V3.7 单 Agent 夸克交付（2026-12-10）
资料发现、原创生产、独立审核、公网发布、夸克网盘交付及经营复盘由现有多鱼每日任务统一编排。审核后读取 .claude/skills/sidedo-quark-delivery/SKILL.md 并按其执行条件推进；无需新增 Agent 或任务。仓库 Skill 不是 ChatGPT 已安装插件，ChatGPT 当前无夸克连接器，长期 OAuth 及 CLI 执行须依赖实际授权的持久执行环境；未就绪记录 blocked 并继续研究及站内交付。不声称已安装或已授权，不重复上传，不向公开仓库写私有授权及分享凭据。真实归因、绑定及收益独立验收。
