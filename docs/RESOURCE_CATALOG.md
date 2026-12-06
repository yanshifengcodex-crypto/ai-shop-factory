# 真实材料来源与筛选记录（2026-12-06）
产品要求：资源收集优先，原创补充；不得把自己生成的模板当作主要资料库。先找到有真实使用价值的现成课程、PDF、案例、代码、模板和工具，分别标注原作者、原始链接、内容适用范围、更新时间、质量证据与文件级许可。只有明确允许拟议商业再分发的内容才可进入实际文件交付包。

## 人工阅读公开来源后的推荐入口
| 来源 | 用途 | 权限与核验 |
|---|---|---|
| https://github.com/datawhalechina/hello-agents | 中文 Agent 系统课程、官方 PDF 入口 https://github.com/datawhalechina/hello-agents/releases/latest/ | https://github.com/datawhalechina/hello-agents/blob/main/LICENSE.txt 为 CC BY-NC-SA 4.0；商业经营仅链接 |
| https://github.com/microsoft/ai-agents-for-beginners | 系统 Agent 课程与代码 | 仓库 MIT，逐文件及第三方内容待核对 |
| https://github.com/huggingface/agents-course | Agent 实战 | 仓库 Apache-2.0，逐文件待核对 |
| https://github.com/datawhalechina/self-llm | 中文部署与微调 | https://github.com/datawhalechina/self-llm/blob/master/LICENSE 为 Apache-2.0，逐文件待核对 |
| https://github.com/datawhalechina/happy-llm | 中文模型原理与训练，官方 PDF 入口见 README | 许可待核对，仅链接 |
| https://github.com/anthropics/courses | 官方提示词及实战课程 | 公开网页可见，但本次 API 未取得；仅链接，授权待核对 |
| https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/ | 官方 Agent 工程指南 | 仅链接，未核实商业再分发权限 |
| https://www.anthropic.com/research/building-effective-agents | Agent 工作流与架构 | 仅链接 |

## 2026-12-06 自动搜索增量
真实 run 47655430010：6/6测试通过，恢复 run 47655409220 的状态；同日不重复生产，仅刷新搜索。返回8个来源，其中4个新候选，已查阅其公开介绍（未运行代码或逐文件审核）：
- https://github.com/patchy631/ai-engineering-hub ：42,309 stars（本次API观测），MIT 许可标识，LLM/RAG/Agent 实战教程。优先文件级审核。
- https://github.com/NirDiamant/GenAI_Agents ：25,222 stars，自定义非商业许可，仅原始链接，不下载用于商业包。
- https://github.com/NirDiamant/agents-towards-production ：21,993 stars，自定义非商业许可，https://github.com/NirDiamant/agents-towards-production/blob/main/LICENSE ，仅链接。
- https://github.com/heilcheng/awesome-agent-skills ：6,470 stars，MIT 标识，适合作为二级资源发现入口；不得推定目录内链接材料继承目录许可。
- 同时返回微软 Agent、微软 GenAI、Hugging Face、Datawhale Hello-Agents 四个已有/人工精选入口。anthropics/courses 元数据请求失败，未计入8个。Stars 仅为热度信号，不是课程质量或付费意愿证据。
- 搜索修复：正常官方 GitHub API 只读工作流授权、公共仓库筛选、排除 fork、初始热度筛选与历史去重；新资源仍为 metadata-candidate，内容质量需进一步核验。生产包仍只有链接及原创辅助材料；本次未重新打包、未下载第三方文件、未上传网盘或获利。
- 研究产物 15990560183，状态产物 15990500299。文件授权审核、实际第三方文件收集、非 GitHub 来源检索、网盘接入及真实商业闭环待开发。
