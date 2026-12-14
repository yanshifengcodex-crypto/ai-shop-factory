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
ChatGPT使用现有 GitHub 连接器写 docs/ops-agent/experience-drafts/chNNNN-vN.json 与 experience-assets/<sha>.json（只归档获权公开素材，不得存私密文件）。原有 sidedo-content-sync.yml 新增 relay 步骤，既有 Bearer/OIDC 写草稿，读回 request_sha256、数据库存储digest、版本与 published:false；实际图片先提交并校验回执。无有效身份或源变化则报告失败，不自动审批、不重部署日常内容。当前 relay 每轮至多12个不同源最新稿，超过显式阻塞；待增量游标与分批队列扩展，避免无限扫描。旧归档不覆盖。
## 展示及验证
副业列表返回精简 summary/tags/cover，详情返回完整 blocks/links/来源证据，原文独立保留。图片撤回/源变化后不再公开。新回归覆盖合成PNG字节、非法链接/HTML组件、私有图、未审草稿、批准后完整读回和撤回。合成样本非生产成果；当前生产读回、审核界面、其他栏目适配、真实媒体样稿及全量浏览器截图待验。
