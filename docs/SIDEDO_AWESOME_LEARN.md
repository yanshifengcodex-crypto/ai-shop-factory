# 学点啥 V1｜Awesome 原始目录同步

2026-12-11 用户确认：与免费领、副业库采用相同的公开源→Worker→D1→前端自动更新思路，唯一发现根源 sindresorhus/awesome；副业库 V7.1 与免费领不改。Awesome 根 README 是目录的目录，不是完整教程。首期根目录+5个从根目录发现且明确许可的子仓：steven2358/awesome-generative-ai (CC0)、owainlewis/awesome-artificial-intelligence (MIT)、robinstickel/awesome-design-principles (Unlicense)、mmccaff/PlacesToPostYourStartup (CC0)、sindresorhus/awesome-chatgpt (CC0)。运行时再次核验每源许可，保存许可原文。其他子仓仅保留根目录原始入口，不假定继承根CC0。固定官方codeload整仓tar.gz，限制大小、校验tar、解析README链接及原描述，不跟随任意用户URL，不执行原文HTML或下载外部教程正文；保守规则排除显见高风险项，不等于每个链接已实测。仅目录元数据，不能宣称全部免费、可用或全为教程。D1 sf_awesome_items/state独立按源事务更新，SHA内容摘要+链接ID去重，同源异常缩水保留旧库存，独立失败与重试，403/429不提前重试。复用现有cron检查，根目录每小时到期，子源每轮最多一个轮转（无访客触发时完整轮转约5小时，不声称每个子源每小时更新）；无需新服务或模型，内容不经代码提交更新。/insights?category=guide 优先展示学习资源，分类、英文搜索及有限中文关键词映射、本机收藏、分页、来源筛选、实际外链和许可证原文；保留已有审核实操手记与深链接，暂不做账号跨设备收藏或全文转载。真实公网须验证根及至少一个子源实际入库、各源许可、分类、收藏、移动端截图、后续轮转和自动更新后才能正式封版。当前代码已提交，JavaScript语法已验证，真实数量及CI以最新流水线为准，不伪造入库。后续扩展优先普通人可操作的编程入门、设计、创业、AI实操教程类许可清晰的根目录子源。

## V1 真实生产验收（2026-12-11）
48745107299 16:30日志：root395、genai332、合计727；源目录/子资源/许可真实读取通过，320/390/1440px学点啥均通过，30/30全站观测通过。16:32实际手机截图 artifact 16500799286 awesome-mobile.png 显示1105条、6/6来源已同步（截图观察，不冒充逐源新回执）；Cloudflare 48745107401、国内48745107434、MVP48745107406均通过。全站最终失败为独立每日内容验收，不能说全站绿色。人工看截图发现旧手记hero过高，V1.2收紧并突出学点啥标题，保留旧手记深链接；未改变免费领和副业库。V1.2生产及连续更新需复验；不把1105条目录/链接称为完整教程，不保证免费或链接有效。

## V2 用户最高优先级（2026-12-11 17:49）
学点啥不是GitHub导航。用户明确要求写文档、教程，以中文为主且质量高。Awesome仅作后台选题与证据索引，隐藏原始资源导航，不将1105条链接计入教程数。首期独立站内阅读4篇多鱼原创中文教程，AI商品文案、Python订单CSV汇总、设计活动海报、创业需求验证，约860–1690字含样例；各6节，含适用对象、准备、具体操作、练习样例、输出验收与真实限制。官方证据：OpenAI提示词指南、Python csv/Decimal、W3C对比度、YC创业库。Python样例真实本地运行72.20，收纳盒59.70、数据线12.50，追加10.00后82.20；其余是文档核对/教学示范，不声称真实客户或平台实测。首期正文JSON属于一次性开发交付，后续每日原创教程复用既有D1 editorial guide/detail及审核流程，不靠日常修改前端文件。已有手记保留在页面下方。独立学习阅读支持分类、中文搜索、收藏、目录、代码复制、分享、直接URL，原始来源位于文末；正式生产验收仍待流水线。下一阶段将经审核的完整动态guide统一到首屏教程库，拒绝只有摘要或链接的条目。

## V3.1 AI副业实战（用户确认，2026-12-11）
用户明确：不要通用官方AI课程，真正指导AI副业制作、获客、交付与变现。四个固定来源已真实读取README、LICENSE和指定正文：AIPMAndy/one-person-ai-income-guide（内容CC BY4.0，代码MIT，保留LICENSE-CONTENT.md）、chenjin-cmd/xhs-virtual-product（MIT及THIRD_PARTY_NOTICES）、EasonTangYH/short-video-workflow（文档MIT）、AIPMAndy/xiaohongshu-income-handbook（原创文档MIT）。首批6篇指定原文及9份模板/提示词/CSV，明确作者、原始路径、内容许可，站内完整安全DOM排版，表格、目录、代码、可复制模板；不将模板计为教程。6篇正文的Git blob SHA1已独立按读取字节复算并匹配；不执行上游脚本，不复制第三方图片、视频或未经核实的外部资料。固定codeload归档，独立D1，四源轮转，每小时检查到期，访客读取触发补采；仅已审SHA正文自动入库，变化或缺失记pending并保留既有已审正文，需要复核后才更新白名单。无模型重写。保留4篇多鱼原创，分类改成AI接单、自动化与开发、AI设计、接单与经营、自媒体、虚拟资料、短视频。暂不采集有过时准入、绝对退款或营销误导风险的文档；选品经验及历史平台条件仍需读者核查，不保证收益。真实D1入库和公网交互测试新增，当前未完成实际验收；未对作者商业经营结果进行独立审计。免费领及副业库不改。后续补足每个实战方向的完整系列、配套材料以及动态原创guide合并。

## V3.2 扩充候选复核（2026-12-11 18:48 北京时间）
已逐篇读取 AIPMAndy/one-person-ai-income-guide 以下完整中文正文，文档 CC BY 4.0；尚未进入生产白名单，先完成 V3.1 真实验收，避免频繁取消验收任务和用旧采集锁推断新增已入库。下批建议优先：

| 原始路径 | Git blob SHA | 方向与用户交付 | 复核要求 |
|---|---|---|---|
| guides/13-first-client-funnel.md | 5eb1b461645e8995edad32edee935fae2364a5c0 | AI接单，15分钟需求访谈、书面试单、验收与复购 | 同步报价、SOW、验收及QA模板；拒绝批量骚扰 |
| guides/14-pricing-unit-economics.md | e8a781d039ca7971c7b544bad8e12d816ef337fe | 报价、现金贡献与工时成本 | 示例非实际收入；涉税规则以现行官方文件为准，避免未复核税务段落误导 |
| playbooks/05-workflow-automation.md | 297508fc91fe608e0a3d84e26f0a53411a16acbb | AI自动化接单，模拟售后工单分类及审核表 | 补齐离线演示文件并审核代码，不运行上游陌生脚本；明确人工审批和无真实账户操作 |
| playbooks/06-decks-and-training.md | ea18ee016c3cfa80d9bd12fdea80badeed1110d3 | AI PPT接单，十页可编辑汇报与验收 | 提供真实可编辑样例或自制大纲，不能把示例当真实客户 |
| playbooks/07-digital-products.md | 02037ea4343f839e67e3a75a83f274f2f4ea56ff | AI模板和微工具变现，从重复需求到小产品 | 补齐试用、许可、定价与维护边界，避免过早开发 SaaS |

本轮 V3.1 基础 CI：48766859124 Cloudflare 110/110、48766858971 国内、48766859036 MVP 均通过；48766859083 公网仍运行中，不能预判结果。后续重点补足首单、报价、自动化、PPT、虚拟资料全链路，并拓展真正的AI图像与短剧制作实操来源，不用链接数凑库存。当前不改产品代码、冻结栏目不动。

## V3.1 公网真实回执及模板补采修复（2026-12-11 19:03）
48766859083 日志：18:48 4篇原创正文读回，18:51 四源真实D1正文2+1+2+1=6，pending=0、error为空；失败行218为模板总数>=9的严格断言（实际缺失数旧status未记录），未执行后续浏览器验收。代码审查发现旧时间锁无法识别新增模板白名单，不能断言是唯一原因。3a56ae9 引入独立状态表v2，按实际已批准SHA记录正文与模板数量、每源清单签名，清单变更允许一次补采，保留已审正文并保持403/429限频，新增回归测试 fa59ee6。等待实际公网复验，不降低模板数验收要求；V3.2五篇扩展候选仍待补充样例、待验收后纳入。免费领和副业库未修改。

## V3.3 首批扩容至19篇目标（2026-12-12 用户确认50→100篇）
固定提交 75da1e4156fc6d76077032d14980ddd963895350 的9篇完整中文正文、11份模板/示例逐一实际读取，当前main逐文件SHA一致；内容CC BY4.0署名、原文未改写，不分发第三方附件或执行外部脚本。报价案例均假设，官方增值税法及实施条例生效日期已重新读取国家税务总局原文核对，不提供个体税率建议。原文所列案例为作者引用及自述，未独立审计，不当作真实收益；自动化CSV输入/输出为作者演示，未运行其脚本。已审正文/模板白名单：

- guides/13-first-client-funnel.md / 5eb1b461645e8995edad32edee935fae2364a5c0：AI接单：从第一位客户到真实收款
- guides/14-pricing-unit-economics.md / e8a781d039ca7971c7b544bad8e12d816ef337fe：AI副业报价：算清利润、工时与现金流
- playbooks/05-workflow-automation.md / 297508fc91fe608e0a3d84e26f0a53411a16acbb：AI自动化接单：从售后工单表开始
- playbooks/06-decks-and-training.md / ea18ee016c3cfa80d9bd12fdea80badeed1110d3：AI PPT接单：十页可编辑汇报与验收
- playbooks/07-digital-products.md / 02037ea4343f839e67e3a75a83f274f2f4ea56ff：AI模板与微工具：从重复需求做出产品
- playbooks/01-career-service.md / 54dafc70a5f071e0f979e63223181bb4740cbf95：AI求职服务接单：岗位拆解和模拟面试
- playbooks/02-local-business.md / 058609b8a9d5bb5c381de65bbafcb7b3a71ab7c0：AI门店内容接单：48小时制作内容包
- playbooks/03-market-research.md / 23318738c7eb5b8398447bcc21c24f70e1b940f0：AI商业调研接单：制作有依据的竞品矩阵
- guides/21-week-by-week-30day-plan.md / d1c778c06c6564b353043c590e83eb435cecd476：AI副业30天行动日历：每天完成一个交付物

配套文件：
- templates/quote.md / 9857b5139d2538abcc3d8d1dda5744b1ba71deb6：一页报价单（空白模板）
- templates/scope-of-work.md / c7a9b7a31ff2be4d3202a0b40244b42f799a0baa：服务范围说明
- templates/acceptance-form.md / 0195c0d337085024082a821f5fc7302177385a97：客户验收单
- templates/delivery-qa.csv / e5a841299179101b39d1c5f804a60aa8d5a44ac9：交付QA字段表
- templates/funnel-definitions.md / b878d7926dd9aacf09b34b446034acdcfdc24a65：销售漏斗数据字典
- templates/pre-sale-profit-check.md / 4914081aac44554d214b0502677f2d1114b2eb92：试单利润核算卡
- templates/13-week-cashflow.csv / 9ed1ec486c86a5ceb6b14a0f4001740bb57e4401：现金流表字段模板
- templates/automation-tests.csv / ba6aba8b8d2eb83cd5a7c86cc5a599773daf7fc6：自动化测试字段表
- demos/tickets-demo.csv / 055714ae6689896c87d5f0c09ae4e5317e40b79a：10条虚构工单输入
- demos/review-demo.csv / 2d96e7e5f4df09c427a1769ce5c057cfdad378eb：作者提供的审核输出样例
- templates/qa-fact-register.md / 66da59df3af1a83ef8d32d0dfa38283c744ee9a4：事实核验表

预期静态4篇+D1原文15篇=19篇，配套20份（部分为空白字段或示例而非教程）；现有生产10篇、9模板不提前计新增。此为首次扩展后端已许可白名单，不把日常数据更新变成前端部署。按唯一ChatGPT新slot触发正常同步，禁止重写已成功49917，等待实际D1 SHA核验及公开读回；旧自主采集不恢复。后续扩展目标50、100，优先独立原创动态guide进入学点啥与更多许可清晰固定源，避免重复内容。
