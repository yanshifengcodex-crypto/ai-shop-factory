# 版本记录与当前状态
更新时间：2026-12-06。仓库 main 是代码事实来源。
| 版本 | 交付 | 代表提交 |
|---|---|---|
| 0.1 | 原始 MVP | 46271c7 |
| 0.2 | 模板、市场证据、推广、保护 | e0a09de |
| 0.3 | 搜索/CSV 证据、核验、经营决策 | c6c226d |
| 0.4 | XLSX、离线清单、商品页 | 014310d |
| 0.5 | PDF/PPTX、订单账单 | 09408e0 |
| 0.6 | 经营流程、质量检查、复盘 CLI | 7d77371 |
| 0.7 | 收房台账首款样品 | 669973c |
| 0.8 | 商机池、试销实验、体验包 | 89b6962 |
| 0.9 | 批量搜索、组合排序、佣金对账、Docker | 8b0b754 |
| 1.0-RC1 | 模型探测、浏览器验收、部署说明 | 483f4c9 |
| Cloud preview | Workers+D1 轻量版与本地集成测试 | 4a08cf0 |

## 已证实的测试
- Python 候选版：GitHub Actions 47602457889 的 test、docker-smoke、browser-acceptance 均成功；Chromium 合成数据测试，非真实商业记录。
- Cloudflare：Actions 47611046073 本地 Workers + D1 集成测试成功；47611046092 Python 回归成功。
- 入口：https://github.com/yanshifengcodex-crypto/ai-shop-factory/actions
- CI 截图与体验包保留14天，长期证据为提交、工作流及测试代码，不应只保存会过期的下载链接。

## 当前公网问题
用户报告生产域名 ai-shop-factory.yanshifengcodex.workers.dev；未独立确认公网访问。控制台报错 Variables cannot be added to a Worker that only has static assets. 表明当前活动版本只有静态资源，待核对构建日志和入口。应按 docs/DEPLOYMENT.md 修正根目录、部署命令并重新构建；实际 D1 绑定和密码未验证。
Railway 创建独立项目因免费资源上限失败。Render 授权可访问，但创建操作未成功，用户页面要求银行卡；暂不绑卡。
## 未完成
公网真实 Worker 后端、远程 D1、生产密码保护、真实模型和搜索联调、完整云端商品生产、官方网盘推广接口/结算、真实商品销售、首笔收入。不存在已通过的商业验收。现有市场搜索线索需打开核对原始来源，不能视为成交。

## 首页登录修复
用户报告 /health 正常而首页异常。6a501c7 提交 login-v2 独立登录表单、签名会话和诊断字段；已添加单元测试和本地 Worker 登录/D1 集成测试。公网部署与实际登录仍待确认；并未独立证实原异常的确切原因。

## login-v3 修复
用户报告登录提交返回「请求来源异常」。7b7b936 已修正同源表单兼容性并加入真实 Chromium 验收，尚待 CI 结果及公网验证。密码不需要重设。

## dual-v2 进展（2026-12-06）
- dual-v1 本地集成与真实 Chromium 验收通过，Actions 47626677920。公网尚待独立确认。
- dual-v2：9e6e4c3 已提交自动生成原创工具包、审核版本、用户领取下载、反馈汇总；新增回归测试，CI 尚待确认。
- 动态模型、真实成交、远程 Cron 验收未完成。详见 PRODUCT_FACTORY.md。

## 当前优先级（2026-12-06）
- dual-v7 全部 CI 成功；dual-v8 Cloudflare 47635137787 与 MVP 47635137742 成功，国内容器 47635137760 失败（经营循环503；Docker未运行）。国内适配暂停，缺陷保留待办。
- 按用户最新决定先运行现有 Cloudflare 环境的零用户经营实验，国内部署和支付等资料存档，待商业验证后适配。详见 EXPLORATION_FIRST.md。真实公网版本和实际收益未核验。

## 最新交接快照（2026-12-06）
详见 [HANDOFF.md](HANDOFF.md) 与 [BACKLOG.md](BACKLOG.md)。交接前业务基线 b77abb1：每日材料 CI 47644814906、MVP CI 47644814891 均成功；14项每日测试通过，真实公开研究返回 public-leads，artifact 15985338431 已产出；未证实外部推广、网盘上传或任何实际收益。最新 Worker 本地回归 dual-v8 成功，国内CI失败暂缓。先探索、再适配大陆。未集成草稿归档 pending/，不算生产功能。旧记录为历史状态。
