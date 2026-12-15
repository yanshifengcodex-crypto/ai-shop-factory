# 外快 WAIKUAI

正式站：https://aiwaik.cn 。围绕真实副业需求、原创实操研究、免费资源与中文教程、资料交付和经营复盘。

## 唯一现行应用

- `cloudflare/public/`：统一 V8 前端。
- `cloudflare/worker.mjs` 与同目录模块：Cloudflare Worker/D1 应用与 API。
- `cloudflare/domestic/`：复用同一 Worker 和前端的 Node.js 22/SQLite 容器适配。
- `ops_agent/`、`drive_loop/`、`daily_materials/`：现行受控入库、审核、出版、资料及恢复工具；不是独立自主经营 Agent。
- `docs/ops-agent/`：真实研究、原始证据、审核及经营归档；不覆盖成功历史。
- `.claude/skills/`：唯一 ChatGPT 经营任务所使用的合同。

## 开发与验收

Node.js 22、Python 3.12。现有 Cloudflare 环境和数据库绑定保持不变。

```sh
cd cloudflare
npm install
npm test
npm run dev
```

独立本地配置仅使用测试数据及本地凭据。根目录 Python 测试运行 `python -m unittest discover -s tests -v`；不再运行已经退役的 Python Web 应用。国内容器在根目录构建：`docker build -f cloudflare/domestic/Dockerfile -t waikuai-cn .`，参考 [部署说明](DEPLOYMENT.md)。

## 经营与权限

唯一 ChatGPT 经营任务负责主动发现和内容研究，每5小时研究，固定六源按10小时 slot 幂等采集。后端执行受控采集、入库、独立审核、出版与恢复。人工历史恢复入口不自动执行。不得新增模型 Key、绕过审核或虚构经营结果。

## 最新交接

[交接](docs/HANDOFF.md) · [待办](docs/BACKLOG.md) · [需求驱动研究](docs/WAIKUAI_DEMAND_RESEARCH_V4.md) · [历史代码退役](docs/WAIKUAI_CODE_RETIREMENT_20261215.md)

历史 Python V1.0-RC1、独立前端和外部模型 Agent 运行器已从活跃主线退役；历史实现与说明可在 [退役前固定提交](https://github.com/yanshifengcodex-crypto/ai-shop-factory/tree/1515b580492fce25d0ef42a30f195e5318f12d10) 查阅。现有账户、实际资料、D1 和历史经营数据未删除。生产以实际部署及匿名读回为准，不以 CI 绿色冒充业务完成。
