# 知识挖掘计划合同（V1.5）
此合同与最新经营策略 docs/SIDEDO_OPERATING_STRATEGY_20261209.md 一致。Agent 按当日真实证据自行选题和计划，不是固定程序跑固定主题。

## 每日开始
读近7日计划、运行记录、两类 inbox 和公开目录；检查前一天未完成的待审、生产回执、链接有效期、已取得的聚合反馈和经营凭证。先计划再研究。每天至少安排福利自有邀新轨、资料页面/网盘轨，以及前一轮复盘/修复轨；任务必须具体到可查证来源、受众、目标、可测试产物和停止条件。根据执行反馈可重排，但保留初始计划及真实变更理由；不覆盖旧日文件，不造数据。
计划在 docs/ops-agent/plans/YYYY-MM-DD.json（Asia/Shanghai）；同日存在则读回并继续任务，已记录完成的任务不重做。结构化任务结果独立保存 docs/ops-agent/plan-results/YYYY-MM-DD.json，日常 Markdown 记录证据和变更细节；两文件都只可公开信息。不存在真实计划结果不填结果文件。若要纠正已保存结果，追加另有版本标识的修订记录，保留原件。

## 计划 JSON
schema_version=1，day=YYYY-MM-DD，state=planned，published=false，prior_observations 为真实观察与来源字符串列表，tasks 3–8项，每项包含 id（稳定短标识），track（benefit/material/review），goal（具体问题和行动），hypothesis（明确尚未验证的判断），sources（公开 HTTPS 证据/候选入口，不是已读证明），deliverable（本次真实目标产物），acceptance（验收条件），stop（何时停止/报告阻塞），delivery（page/hybrid/drive/none）。benefit 与 review 用 none；material 必须明确选择 page/hybrid/drive，默认 page。不能把待验证的收益、授权或用户需求写为事实。每项 sources 至少1项，可用真实已知原站或官方文档，不含秘密、邀请参数、用户信息。任务量根据可执行时间和授权能力自主决定。

## 结果 JSON
schema_version=1，day 与计划一致，state=review-required，published=false。results 每项包含 id（对应计划）、state（completed/blocked/no-qualified-content/partial）、evidence（真实查证证据链接，不含私密信息）、observed（真实产出/HTTP回执及阻塞）、next_action（下一步）。每个任务一条，至少一条证据或明确 blocked；completed 不自动等于已发布或赚钱。metrics 对应实际凭证：benefit_confirmed_new_users、drive_confirmed_new_users、settled_revenue_fen，没有真实提供商有效拉新或到账凭证用 null；verified_receipt_refs 记录真实可公开凭证索引（脱敏，不能包含凭证原文或私有链接）。禁止将站内点击、注册、领取/转存自述直接记为提供方有效拉新；无实际收益证据不填0冒充已知值。
next_plan_inputs 写1–8条可行动经验、优先事项及阻塞，次日据此调整，不复制前一日任务凑数。

## 实施与校验
`python -m ops_agent.knowledge_plan plan --file docs/ops-agent/plans/YYYY-MM-DD.json`
`python -m ops_agent.knowledge_plan result --file docs/ops-agent/plan-results/YYYY-MM-DD.json --plan docs/ops-agent/plans/YYYY-MM-DD.json`
校验只判断结构、证据链接形态和完成覆盖率，不验证网络、授权或实际经营真实性；Skill 必须实际读原文、检查回执，不把通过校验当验收。当前建议 ChatGPT 定时任务北京时间08:00独立运行此 Skill，实际可用的调度能力另验收；不要求 Agent SDK，不为每天计划修改应用代码。若 GitHub 写权限不可用，输出计划/结果文本并报告未保存。现有同日成功包不可覆盖。
