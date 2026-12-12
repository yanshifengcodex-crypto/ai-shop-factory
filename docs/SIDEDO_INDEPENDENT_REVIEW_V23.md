# V2.3 独立审核轨（2026-12-10）
研究员与审核员分离：研究员只能生成待审包；审核员从固定 main 归档读取原字节、独立打开原始证据、逐项核实来源/事实/权利/质量，输出 recommend-approve / hold / reject。自动验证只证明决策对应具体版本，不证明事实真实或发布成功。

审核员归档路径 docs/ops-agent/independent-reviews/YYYY-MM-DD-{editorial|material}.json；禁止覆盖已存在的成功记录，修订另存并记录原版本。JSON schema_version=1, day, track, manifest_sha256（原文件字节 SHA256）, reviewer_role=independent-reviewer, published=false, items。每条含 kind, index（各类数组从0开始）, item_sha256（Python json.dumps sort_keys=True ensure_ascii=False separators=(',',':') UTF-8 SHA256）, decision, note, checks（source/claims/rights/quality 各布尔）, evidence（url/finding/checked_day）, unresolved（未解决问题）。每条均需审阅；证据不足只能hold/reject。资料原件/来源权利不得用此门直接批准。运行 python -m ops_agent.independent_review MANIFEST REVIEW TRACK；输出只为 review-validated。

后续发布桥：独立受限发布身份，按 D1 精确快照关联已审核内容，服务端验证证据和许可条件，不允许研究身份发布；事务复用 content-ops；公开读回；保留人工撤回及异常队列。本次不开放自动发布权限，不能把推荐批准当成上架。公网403诊断仅记录响应类型、CF challenge标识及ray存在与否，不记录原始body/凭据，不绕过WAF。

## V2.4 实现增量（2026-12-10）
新增 POST /api/review/content，默认禁用；仅在 SHOP_INDEPENDENT_REVIEW=1 且通过安全环境单独配置 SHOP_INDEPENDENT_REVIEW_TOKEN 后启用（不得与研究或管理员凭据相同，不存仓库）。不允许使用仅具有 GitHub 内容写入权限的研究员身份直接发布。请求 {manifest:原始UTF-8清单字符串,review:V2.3审核JSON}。服务端核对 D1 原始SHA、完整入库回执、逐项哈希和证据、当前草稿字段及事务快照；hold/reject 不发布。仅支持资讯及独立原创资料，福利、附件、第三方原件及来源登记保留专项审核。审批凭证含角色、原始清单与逐项哈希和核验依据。程序验证结构与对应关系，不证明证据事实；仍须真实独立核验。
审核端 CLI：python -m ops_agent.review_release MANIFEST REVIEW TRACK --output receipts.json （默认 dry-run）；仅独立获授权安全运行环境使用 --apply。实际回执区分 database_published / public_verified，不重试不明写入，不使用管理员密码；公共列表不回显凭据。生产授权尚未连接，不自动启用，不宣称真实上架。当前真实认证日志 48448045708：OIDC 开关 true、字段 mismatches=[]、HTTP401；已提交官方 JWKS 更新与公钥导入诊断，待生产复验。

## V2.5 入库故障分流（2026-12-10）
真实 run 48449134545 在生产 ingest revision 3 上出现 401/503，字段匹配，至少部分请求为官方 JWKS 获取失败；不降低签名要求、不接受调用者提供的公钥。暂未取得 Cloudflare 管理权限，不能查看实际 Worker 日志或配置审核凭据。直接同步失败后，新增匿名精确读回：SHA256、计数、时间及 skipped 必须一致才认可已入库；标记 evidence_path=public-d1-receipt 且保留 direct_state，绝不将备用读回当作直传成功或发布。公共摘要只包含已有公开归档的哈希，不含凭据或内容正文。401 不再重复盲目请求，5xx 有界重试；公网 smoke 支持新 revision 并测试独立审核匿名拒绝。生产启用仍需验收。

## V2.5 福利审核增量
仅对无 missing 条目、无推广链接、领取地址与官方来源同 hostname 且独立证据覆盖来源、领取地址及全部声明证据的候选开放独立审核发布桥；任何未解决条件、跨域领取、推广授权、第三方附件继续专项审核。仍须生产审核授权，合成回归不代表真实上新。公开福利列表读回比对内容、ID、有效期及 promoted=0。

## V2.6 生产直传验收（2026-12-10）
北京时间 10:28:18，GitHub Actions run 48455759815 / job 148846506481 成功，生产 ingest revision 8，identity=scoped-secret，runner_secret_ready=true，production_research_secret_ready=true。12月9日及10日 editorial/material 四个批次均返回 evidence_path=direct-api、database_verified=true、duplicate=true、published=false，原始清单 SHA 与计数全部匹配。严格验收不允许 public-d1-receipt 替代 direct-api。此证据证明生产认证、真实直传请求与已存在 D1 回执一致，以及重复请求幂等；不证明新内容首次写入或审核发布。后续首个新日期清单需验证 duplicate=false 和精确回执。OIDC 仍为可选路径，其 JWKS 网络故障未宣称解决。研究密钥应通过两个平台 Secret 配置、定期轮换，禁止记录值；独立审核发布使用不同身份，不复用研究密钥。独立审核生产授权、真实审核发布与公开读回仍待验收。

## V2.7 单 Agent 多 Skill（2026-12-10 用户确认）
废弃必须双 Agent 或独立计算环境的设计要求。单一多鱼 Agent 顺序调用知识挖掘 Skill 和 sidedo-content-review Skill，重新读原始证据并独立形成审核决策；同仓库自动化执行入库与发布。仍保留不同用途的研究/发布凭据、发布阶段独占注入、服务器审核门、公开读回；这只是减少误用的职责分离，不是同仓库写权限或同一 Agent 的强安全隔离。具备仓库工作流修改权限的主体仍可能影响发布，因此限定 main、保护工作流、不得执行外部来源代码；平台端保留关闭发布开关。无需另建运行环境。

## V2.8 单密钥运行（2026-12-10 用户确认）
覆盖此前必须新建审核密钥的要求。只使用现有 SHOP_RESEARCH_TOKEN 即可；Cloudflare SHOP_INDEPENDENT_REVIEW=1 显式启用审核发布。可选 SHOP_INDEPENDENT_REVIEW_TOKEN 若存在则使用独立凭据模式；不强制新增。共享模式下研究密钥持有者具有调用审核发布端点的能力，不能声称硬权限隔离；发布仍受精确清单/证据/审核决策/D1回执/草稿快照和公开读回门槛约束。不开放管理员、用户、资金权限。现有密钥曾在会话中展示，正式开放发布前建议在本地安全生成并轮换同一密钥，不在日志或对话中展示。生产开关状态和发布结果仍须实测。

## 2026-12-12 V2.9 资料证据容量及原审核纠正
资料清单允许最多10来源，服务端和Python审核材料证据上限同步调整为10；其他类别仍8。仍要求每条原始来源URL在资料审核证据中出现、原始SHA/逐项哈希/实际D1完整回执/质量门不变。今日原审核7/9证据导致生产missing-original-source-evidence（48916872126）。保留原审核文件，新增同名-r2.json，引用原审核Git blob SHA，追加缺失2条已独立查证的来源证据；runner验证原记录、身份、所有原决定/字段、证据前缀及新增来源精确覆盖，拒绝删除证据或修改决定。不降低发布门槛，不修改原清单和草稿。生产发布仍需实际新版上线及公网完整读回。
