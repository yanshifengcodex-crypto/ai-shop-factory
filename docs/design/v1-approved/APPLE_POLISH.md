# V1.1 Apple Design 精修
2026-12-07。用户明确要求先安装 Apple Design Skill 再优化前端。保持 V1.0 已确认品牌与独立原稿素材，不进行整页截图替换，不添加虚假内容、第三方运行库或外部字体。

## 技能
项目级 `.agents/skills/apple-design/SKILL.md` 和 `.agents/skills/animation-performance/SKILL.md`，上游 Emil Kowalski/skills，固定 f2a50de0df80919bea4a498af1c7d2b38bce5ebf，MIT 许可及来源记录已提交（4ca23e3）。不是全局 ChatGPT 插件。参考 Apple 官方 HIG：https://developer.apple.com/design/human-interface-guidelines/ 。

## 实现（77c416b）
- 单层半透明粘性导航，纯色回退；正文与阅读卡片使用不透明纸面，避免玻璃叠加。
- 系统字体优先、统一标题层级与圆角、真实数字使用等宽数字；保持原稿暖白、森林绿及 WebP 资产。
- 段式筛选、真实当前页状态、键盘跳转主内容、可见焦点；移动端主要操作与导航44 CSS px，输入字号16px。
- 按压缩放0.97，响应75ms，释放180ms，显式 transform/opacity；不引入持续动画或模拟手势。减少动画、减少透明度、高对比度支持。
- 账号、资料、订单、工具、运营工作台及管理员登录统一样式；后端鉴权、数据与业务接口不改动。
- 健康检查 ui_release=v1-apple-polish-r9，旧 revision 保留。
- Chromium新增粘性导航、当前页、44px、键盘跳转、按压反馈、减少动画及320px无横向溢出验收；原业务回归继续运行。实际 Cloudflare 47760467245、China 47760467240、MVP 47760467300 以日志为准。
- 此轮只完成源码与测试提交；需实际CI通过后认定本地验收，真实公网及主观视觉/真实手机动画性能仍需验证。用户已触发原 Cloudflare 自动部署，不新建服务。
