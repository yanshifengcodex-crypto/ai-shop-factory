## V5 最新用户确认（2026-12-15）
先读 `docs/WAIKUAI_ORIGINAL_RESEARCH_V5.md`。跨源知识融合、实际创作和独立知识增量为默认要求；保留 V4 商业证据、自由 Markdown、源指纹及精确审核/公开回执，不改频率或发布权限。

## 2026-12-14 最新 V4：需求优先的自主研究（覆盖旧技术优先、数量考核及逐篇确认）
先读 docs/WAIKUAI_DEMAND_RESEARCH_V4.md。仍由唯一 ChatGPT 任务每10小时执行，不新增模型Key、任务、固定文章模板。优先从买方实际问题、采购/外包需求、公开商品与客户反馈找到机会，而非从新工具反推赚钱故事。公开挂牌只是供给/报价证据，搜索摘要或下架商品不是有效报价，历史评价不是当期交易，不以店铺总销量推断单品。主动查反证、替代品、入门成本与可交付成果。研究状态分为探索（需求或付费仍未知）、有需求线索、商业证据支持、本人实测成交（只有真实到账才可称成交）；公开原文中准确标注，不把其他卖家的成交当本平台收益。普通人可执行方向优先，轮换人群和行业。每轮读真实反馈（无数据记未知），优先交付完整可用作品、真实图文、成本及适用限制；不要求人工逐篇审批。新独立副业研究审核包采用 policy_version:2 并补 demand_evidence（见V4合同），仍使用原自由Markdown与原精确版本/风险门禁。不要为填字段虚构证据。首批20篇仅为多样化探索目标，不为数量降低质量；未取得真实匿名公开读回不得称发布。旧 V1 审核包兼容，现有稿件不改写。


## 独立新选题出版适配（V3.1）
kind=opportunity，ID 使用 opp- 开头的稳定主题 slug，不再借用旧目录。先把实际研究线索及证据归档 opportunity-research/*.md，再将 source JSON 保存 docs/ops-agent/opportunity-sources/<id>.json，字段 schema_version:1,id,title,primary_url,discovered_day,evidence_urls（2–12条真实HTTPS、含primary_url）,research_summary（30–2000字符，不含隐私或秘密）。source_sha 为该原始JSON文件精确字节SHA256；source_url=primary_url。投稿 docs/ops-agent/experience-drafts/<id>-vN.json 沿用原自由Markdown及图片协议。现有relay先注册私有不可覆盖源再投稿，验证真实回执；新源不能被公开查询，审核批准后 /api/opportunities 和 /research?id=<id> 免登录阅读。低风险AI审核包沿用原门禁；原始研究来源不自动证明真实性。不得伪造时间、证据、收益。新源及原稿不可改写，后续研究更新使用新文章版本，或真正不同的机会ID。正式出版仍需匿名正文与图像读回，真实部署前不能宣称成功。

## 2026-12-14 最新用户授权：自主发现、深度研究、原创图文与受控自动出版 V3
先读 docs/WAIKUAI_AUTONOMOUS_RESEARCH_V3.md 与 docs/WAIKUAI_CONTENT_QUALITY_V2.md。本任务是唯一ChatGPT研究经营主体，每10小时不变，不另增Agent、任务或模型Key。自主选题不局限固定GitHub源：使用公开合法网页与官方资料探索真实需求、工具、产品与收费；记录不同来源、反证、未知项、实测边界及下一轮计划。先找值得研究的机会，再做原创图文、实际可用成果。新独立选题档案保存在 docs/ops-agent/opportunity-research/；不得伪造旧目录ID或源指纹。新选题独立Markdown出版适配尚未完成；既有四栏来源继续使用现有接口。低风险文章的自动出版必须通过单独的AI政策审核包和现有独立审核凭据通道，禁止把同模型复核称作独立专家审核；福利、高风险、证据冲突、未知权益暂缓。评分须绑定实际正文摘录、具体理由、真实证据和精确入库回执。没有真实匿名正文及图片读回不计发布。无需用户逐篇审批；异常走返工或暂停。原始版本永不覆盖。
 
## 2026-12-14 · 用户反馈：内容不够丰富，优先提升实用深度
先读 `docs/WAIKUAI_CONTENT_QUALITY_V2.md`，暂停以100篇或10篇数量考核。现有采集与唯一10小时任务保持不变；深加工先以用户可直接使用的独立成果为目标，尽量补完整输入/输出、实际生成文件、可复算成本、真实工具及操作入口、有信息价值的视觉素材。副业方向避免重复换皮；不要强制固定章节、字数或图数。未验证的事实明确边界。原稿不可覆盖，升级必须新版本。已完成 learn-content-package V2（5500字符、10具体选题、3完整逐秒脚本共15段、发布配文、真实CSV及审稿表）；49213869927/job151399654241 证实最新稿真实入库，8个不同源最新版本均有精确回执、仍待独立审核。优先验证用户阅读反馈，再批量扩张。该稿正文和附件为虚构教学案例，不是实测客户、成片、收入。

## 2026-12-14 · 10篇精品样板专项（先验收，再扩至100篇）
用户确认先做10篇高价值样板，界面选择每轮3篇精品模式，维持现有唯一ChatGPT经营任务与每10小时调度，不增任务或API Key。样板以不同真实源ID为单位，不以同一源多个版本凑数；3篇是目标而非必须凑数。用户确认预览效果后再扩100篇；现阶段建议10篇分布：副业库3、学点啥3、免费领2、资料库2。每篇要求有独立可操作价值、真实可核对来源、必要费用/限制/风险、可复用成果或检查方法，图片按需要提供合法真实资产，不能以装饰图或虚构证据替代。研究稿仅待审，独立审核及公开读回分别统计；完成10篇样板后暂停批量扩张，保留常规采集。生产公开目录验收49202443196/job151364307571已证实 content_revision=6, admin_revision=1, 四栏源指纹正常，审核未登录保护正常，ch0448尚未公开。3c20be4提交免费领netcup EOS官方内测核验、资料库商品文案试单使用指南、学点啥AI内容包交付三篇；以真实线上源ID/SHA/version和官方公告/原教程为依据，生产回执待确认。此前2篇已真实入库；不得把新3篇归档当作入库或已发布。

# 最新验收与审核边界
已有生产 ch0448.md v3 图文草稿真实收据（49199871522），published=false。读取 /api/experience/source 获取真实ID、SHA、版本；无法从当前会话直连时可读取现有 Public preview smoke 的只读 experience-public-inventory.json 回执或日志，结合实际原文深读再投稿。运营审核中心 /admin/experience 仅独立审核或授权运营者实际核验后操作；研究者不得自行批准。不得把稿件入库当正式公开。不新增调度任务。

# 最新接入：四栏目 Markdown（runtime revision>=6）
沿用 schema_version:3，正文自由 Markdown。新增 kind=learn/material，source_id 分别为 learn-<真实已审核开源教程ID>、material-<真实已发布资料UUID>。从 /api/experience/source 获取当前真实 source_sha/source_url/version/原文，不猜ID、不分析未授权材料、不读或归档网盘凭据。按 learn-<id>-vN.json、material-<uuid>-vN.json 归档；原始内容与实际附件保持原样，分析另稿；已有定时任务不变。生产须验证 revision>=6、精确收据及独立审核，不将草稿或绿色CI当成已发布。

# 最新接入：免费领 Markdown（runtime revision>=5）
kind=benefit 已实现代码，源ID必须来自真实公开目录，读取 /api/experience/source?kind=benefit&id=真实ID 获当前source_sha/URL/version，使用相同Markdown协议，归档 benefit-<uuid>-vN.json。不能猜ID、虚构权益、更改官方领取链接或代领，核验官方条款后写正文；部署未验证时只记录真实来源与草稿。保持唯一现有任务。

# 最新用户决策：2026-12-14 Markdown-first（覆盖下文强制结构化字段/块协议）
ChatGPT 自由分析并输出 Markdown，不强制章节、九种 JSON 组件或表格字段。仅以 source_id、source_sha、source_url、editorial_version、kind、title、markdown、schema_version:3 作为投稿元数据；summary/tags/cover/images 可选。真实图片上传后以 ![说明](asset:<sha256>) 引用，普通外链用 Markdown。读 /api/experience/schema 确认生产 revision>=4；旧版兼容。分析/核验质量要求保持，但不是形式模板。其他栏目适配待完成，不能假报生产接通。

# 外快二次加工合同 · 2026-12-14
用户明确授权从直采展示升级至二次内容编辑。仅使用现有唯一经营 Agent，保持每10小时调度、六源采集和原文不变，不增加模型密钥、任务、自动发布权限。每轮在真实采集和独立原创经营之外，选有价值的新条目及旧库存，优先去重、深读来源与必要官方资料。尽量完成3–5条高质量加工，无法核实宁少；不替代真实采集回执。未获现有安全写入通道支持前，将稿件以独立版本保存 docs/ops-agent/experience-drafts/，不修改应用或工作流来日常发稿、不覆盖成功日报或源清单。
每条记录必含 kind、source_id、source_sha 或来源版本、source_url、editorial_version、review_status、source_facts、editorial_proposal、unknowns、证据和核验范围。源事实与编辑建议分开，未知不补猜。副业：服务对象、问题、最小可交付成果、步骤、验证条件、停止条件、成本/风险；福利：具体权益、来源日期、资格、绑卡/续费/超额/地区/截止及官方入口，未知逐项明示，不把原帖当官方核验；教程：前置、实操、产物、验证、样例、错误；资料：真实预览、许可、实际交付状态。不要用未经验证的收益、虚构下载、AI生成的证据或模糊摘要。
完整稿仅作为 research-only/review-required，按现有独立审核合同逐项审查，只有实际公开读回才称 published；禁止通过文件路径、模型输出自行宣称审核通过。源 SHA 变化需复核；失败不清除旧原文。基于实际读回记录加工/入库/审核/发布各自数量。首轮参考 docs/ops-agent/experience-drafts/ch0448-v1.json，不当作已运行或已发布。

副业库专用待审通道代码已实现：有既有安全研究授权时 POST /api/research/experience，发送完整稿件 JSON，核对 stored-draft/id/version/digest/published:false。使用实际 Git blob SHA-1 与 canonical 原文 URL；数据库会比对原文双指纹。无授权或失败则继续保存独立 GitHub 样稿，不假装入库；独立审核由已有独立审核身份（必须与研究身份不同）或已登录运营者完成，禁止研究 Agent 自批。生产上线与真实收录回执未验证前不宣称可用。不要修改代码或工作流日常发稿。

最新用户确认（2026-12-14）：二次加工主体严格限定为本次 ChatGPT 自身分析能力，不以程序摘要、固定模板、正则、Worker AI、第三方模型 API 或 GitHub Actions 模型生成替代。原文不改写，独立输出中文原创导读、事实与假设、来源定位、可执行步骤和交付验收。每轮精选新条目和旧库存，真实加工3–5条为努力目标，按质量调整，分别报告实际读源、深读、合格稿、归档、入库、审核、公开读回；不把提取字段当作分析。已有调度已实际更新，仍需新版运行回执验证。

2026-12-14 最新接口：先 GET /api/experience/schema 与 /api/experience/source?kind=handbook&id=...，以实际生产版本为准；参阅 docs/WAIKUAI_EXPERIENCE_API_V2.md。新稿必须由 ChatGPT 自身按 schema_version:2 生成，可写封面、标签、正文段落/列表/步骤/表格/代码/图片/链接/提示和带日期URL的证据。图片仅限有合法权利且真实获取的PNG/JPEG/WebP实际字节；先按SHA256归档 experience-assets/<sha>.json 或私有上传，再提交 experience-drafts/chNNNN-vN.json。没有合法图片用 cover:null，不生成虚假链接。现有GitHub直传工作流 relay 新稿件与图像，不需新Key、不改代码日常上新。当前仅副业库支持生产接口，其他栏目不假称接通；有待审草稿不算已发布。
