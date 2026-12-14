# 最新：运营审核工作台（experience_admin_revision 1）
登录 /admin/evolution → AI 图文审核，或 /admin/experience。GET /api/admin/experience/inventory?kind=&state=pending&offset=0 返回私有分页摘要；GET /api/admin/experience/detail?id=...&version=... 返回原稿、审核和撤回记录；原 POST /api/admin/experience 保持四项核验和真实备注，未授权/跨域拒绝。公开读回核对版本、原始 Markdown 与实际图片SHA256，未读回不报发布成功。新公开只读库存检查输出 live-release-evidence/experience-public-inventory.json，供 ChatGPT 依据真实源版本投稿。真实首篇副业库稿已入库但尚未独立批准；不以研发人员自审冒充独立审核。

# 最新增量：四栏目 Markdown 协议（runtime revision 6）
原 schema_version=3 保持不变，仅新增 kind=learn/material。学点啥源ID=learn-<已审核公开lesson-id>；资料库源ID=material-<已发布资料uuid>。统一 GET /api/experience/source?kind=...&id=... 返回真实源记录、来源地址、SHA256快照、下一编辑版本。仅已审核开源教程目录和已发布公开资料包；不返回原内部basis、网盘密码或历史领取凭据。新归档为 learn-<lesson-id>-vN.json、material-<uuid>-vN.json。正文自由 Markdown，可选图片、摘要、标签、封面。旧源变更、资料撤回或教程不再匹配批准清单会隐藏分析。/api/learn、/api/customer/catalog 返回分析卡片摘要，/api/experience/public?id=... 返回已审核分析详情；原正文、资料下载、网盘领取权限不变。静态原创教程和独立SEO页 /p/ 暂未接入；资料分析在 /resources?kit=...。生产副业库v3 首次稿件与图片真实入库，未发布；新revision6与三栏目真实上架待验。

# 最新增量：免费领已接入代码（runtime revision 5）
Markdown schema_version=3 不变，kind=handbook 或 benefit。GET /api/experience/source?kind=benefit&id=<真实目录UUID> 返回当前原始权益记录、source_sha(SHA256)、source_url、next_editorial_version。AI直接在正文写真实核验及外链，不要求固定章节；不能改写现有领取链接。源条款、领取地址、有效期等任一变化后旧加工自动隐藏。归档 benefit-<uuid>-vN.json，既有 relay 自动上传。图片、审核、收据、撤销使用相同接口；卡片只读取摘要封面，详情读取Markdown；已收藏账号视图暂保留原展示。生产尚未部署验收。

# 最新用户决策（2026-12-14）：Markdown-first V3
旧 V2 块协议仅兼容，不再作为新稿要求。新稿最小 JSON：schema_version:3、kind、source_id、source_sha、source_url、editorial_version、title、markdown。正文自由编写，不要求固定标题、字段或分析模板。可选 summary/tags/cover/images，图片以 ![说明](asset:<sha256>) 引用；images 为旧图片权利/来源/说明记录，先上传真实字节。普通 HTTPS 外链直接写 Markdown，禁止原始 HTML 执行和远程图片热链。现有研究写入、精确收据、独立审核及公开读回不变。GET /api/experience/schema 为当前机器规范，health experience_content_revision>=4；只接入副业库，其他栏目的相同协议适配待开发。示例 docs/ops-agent/experience-drafts/ch0448-v3.json。

# 外快 ChatGPT 富内容接口 V2
用户确认：分析由 ChatGPT 自身完成，接口提供承载能力，不运行额外模型、不在访问时生成。
## 机器可读协议
GET /api/experience/schema（无授权、返回代码同源 schema；health experience_content_revision=2）。GET /api/experience/source?kind=handbook&id=ch0448.md 返回实际当前原文、Git blob SHA、下一编辑版本。第一批支持 handbook；benefit/learn/material 复用 presentation 但待源版本绑定与栏目接入，不假称支持。
## 投稿
POST /api/research/experience：64KiB JSON，既有研究 Bearer 或固定 main 工作流 OIDC，仅私有待审。schema_version=2、kind、source_id、source_sha、source_url、editorial_version、review_status、title、source_facts（claim/evidence/url/checked_day）、editorial_proposal（audience/problem/deliverable/steps/verification/stop_condition/cost/monetization）、unknowns、presentation。V1 旧稿兼容但新稿须V2。presentation.summary、tags、cover（图片或 null）、blocks、links。支持 heading/paragraph/list/steps/table/code/callout/image/link。禁止 HTML、JS链接、私密凭据、虚假证据。所有类型字段详见 schema。
## 图片
POST /api/research/experience/image：{sha256,mime,base64}，实际 PNG/JPEG/WebP 文件，单张≤80KiB，每稿≤6张，最多1000张；PNG维度≤2048，JPEG/WebP初步文件格式校验。图文引用 {asset_sha,alt,caption,credit,rights,source_url}，rights=original/licensed/public-domain；只有原创允许 source_url=null。先上传再投稿；不远程抓图、不接受SVG/HTML，不放宽 CSP。独立审核或运营者可私有预览 /api/review/experience/image/<sha> 或 /api/admin/experience/image/<sha>。当前原文版本、已批准且未撤回稿件引用才开放 /api/experience/image/<id>/<version>/<sha>，实际二进制读回。图片与版权需真实审核，技术格式校验不代表版权或图片质量审查。
## 外链
{label,url,role,description}；role=official/tool/reference/evidence；仅HTTPS且禁止凭据和本地网络地址，不做后端任意URL请求。现有合法推广/福利领取链接不通过这里替换。正文使用 DOM textContent，链接另行构造，图片同源 URL，不使用 innerHTML。
## GitHub直传
ChatGPT使用现有 GitHub 连接器写 docs/ops-agent/experience-drafts/chNNNN-vN.json 与 experience-assets/<sha>.json（只归档获权公开素材，不得存私密文件）。原有 sidedo-content-sync.yml 新增 relay 步骤，既有 Bearer/OIDC 写草稿，读回 request_sha256、数据库存储digest、版本与 published:false；实际图片先提交并校验回执。无有效身份或源变化则报告失败，不自动审批、不重部署日常内容。每轮先 POST /api/research/experience/receipts 批量查询每个原始请求SHA256的真实收据，跳过已入库稿件，对剩余每轮最多12条依次处理；其余明确记录 backlog-deferred，下轮继续。源已变更的旧收据为 stored-stale，不代表当前公开。必须先验证 health experience_content_revision>=2，防止旧接口吞掉富内容。旧归档不覆盖。
## 展示及验证
副业列表返回精简 summary/tags/cover，详情返回完整 blocks/links/来源证据，原文独立保留。图片撤回/源变化后不再公开。新回归覆盖合成PNG字节、非法链接/HTML组件、私有图、未审草稿、批准后完整读回和撤回。合成样本非生产成果；当前生产读回、审核界面、其他栏目适配、真实媒体样稿及全量浏览器截图待验。

真实V2样稿：docs/ops-agent/experience-drafts/ch0448-v2.json，实际原创PNG归档于 experience-assets/be31631696706737a896ee7118dd38fb3c590c8d9c04006e86a252250576b430.json，图示不是软件截图。生产是否入库只看匹配 exact SHA 的真实收据，不自动发布。

部署代际补充：schema_version 仍为2；experience_content_revision>=3 表示精确收据查询已部署。relay 收据查询每组40条避免响应上限，短时有界等待新生产版本，未达版本绝不向旧接口提交。历史 stale 收据单独报告，不作为当前稿件有效性或公开发布证明。
