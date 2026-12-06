# AI Shop Factory / AI 商品工厂 v0.4

单人经营验证 MVP：市场证据 → 原创商品 → 人工审核 → 资料包 → 经营复盘。先获得真实订单，不以虚构销量或自动铺货作为目标。

## 运行

Python 3.11+，无需安装第三方依赖。

```bash
python app.py
```

浏览器打开 http://127.0.0.1:8000 。SQLite 数据保存在 `data/shop.sqlite3`。默认仅监听本机，不要直接暴露公网（尚未实现账号、CSRF 完整防护、并发编辑控制、限流）。Docker 可在本机运行：

```bash
docker build -t ai-shop-factory .
docker run --rm -p 127.0.0.1:8000:8000 -v shop-data:/app/data ai-shop-factory
```

## AI 模型（可选）

设置环境变量 `SHOP_AI_BASE`（OpenAI 兼容 API 根路径，通常以 `/v1` 结尾）、`SHOP_AI_KEY`、`SHOP_AI_MODEL`，再启动应用。不要把密钥提交到仓库。默认离线模式仅产生明确标注的通用草稿，不能假装是市场验证或专业资料。真实模型可能计费；尚未对接真实模型测试。

## 操作流程

1. 创建商品主题、目标用户、问题、测试售价。
2. 手工记录公开市场证据链接、观察内容和类型，来源未自动核验。
3. 生成离线草稿或调用配置的模型，编辑 JSON 商品内容。
4. 免费体验版 ZIP（首节）；核实原创性、准确性、宣称及平台规则后导出完整版 ZIP：可打印 HTML、Markdown、CSV、营销文案及元数据。HTML 可用浏览器打印为 PDF。
5. 人工上架合法商品，按不重叠周期录入曝光、领取、订单、销售额、退款、已结算佣金及成本，系统计算经营结余与转化率。

## 测试

```bash
python -m unittest discover -s tests -v
node --check static/app.js  # 可选，需 Node.js
```

## 范围和下一步

- 已实现本地单人工作台、持久化、来源记录、可选 AI 接口、编辑与审核、体验与正式 ZIP 导出、经营统计。
- 尚未实现自动市场采集、商品发布、真实订单同步、网盘推广链接、真实佣金结算、自动 PDF/PPT/Excel 生产和公网多租户服务。当前 CSV 可用 Excel 打开，HTML 可打印 PDF。
- 不抓取受限内容，不伪造订单、评价或收入。市场证据、产品质量、平台授权由经营者负责核实。
- 下一版本优先：真实市场证据导入、可复用领域生产模板、已授权推广链接管理、订单 CSV 导入、真实模型联调。

## GitHub 发布

创建独立空仓库 `ai-shop-factory`（建议私有），在项目根目录运行：

```bash
git remote add origin https://github.com/<你的账号>/ai-shop-factory.git
git push -u origin main
```

此项目独立于 AgentBox；无需修改原有项目。

## V0.2
- 人工核验来源、标价与检索词；不自动采集、不推断真实销量。
- 三个原创领域模板：验房、项目预算、数学练习。正式 ZIP 内含 SVG 封面。
- 人工登记授权 HTTPS 网盘链接，尚未接入平台结算。
- 云端默认拒绝未认证访问；设置 SHOP_PASSWORD，HTTP Basic 用户名 shop，仅通过 HTTPS 使用。Railway 挂载 /app/data 持久化 SQLite。仅供单人试用，尚未专业渗透测试、多租户或真实交易联调。

## V0.3
- 批量 CSV 证据导入：`url,kind,note,observed_price`，每批最多100条，重复 URL 去重，整批校验失败不写入。
- 可选 Tavily 搜索：环境变量 `SHOP_SEARCH_KEY`；固定 API 地址、最多5条来源、无虚构回退，搜索可能消耗配额，未配置时使用 CSV。搜索结果仅为待核实线索，不能当销量或成交证明。真实 API 尚未联调。
- 逐条人工核实来源并修正证据类型、标价和记录；只有人工确认后计入核实统计。
- 经营实验决策：基于真实录入的曝光、订单、结余及证据给出下一步建议，阈值不是预测模型。

## V0.4
- 正式商品包新增真正的 OOXML `.xlsx` 工作簿（冻结表头、筛选、列宽、换行、纯文本单元格），不将 CSV 冒充 Excel。
- `checklist.html` 支持离线勾选、进度、状态与备注编辑、CSV 导出和浏览器打印 PDF。关闭页面前请导出，暂不保存会话状态。
- `listing.html` 为可预览的商品详情草稿，包含目录、交付内容、介绍、限制与现有 SVG 封面。无虚构销量和评价。未自动发布。
- 免费预览包仍不包含完整付费文件。原生 PDF 文件、PPTX 与真实商城发货仍未完成。
