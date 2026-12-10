# Codex 接手：多鱼资料经营和夸克交付验收
用户要求一个 Agent、多 Skill、一次授权长期使用；先以真正的 Codex 环境实测，不假设 ChatGPT 定时任务能够访问本地 Codex。无需新增模型 API、Agent 或定时任务。
## 1. 资料待办与真实证据
在本仓库根目录执行：
```bash
python -m pip install playwright==1.51.0
python -m drive_loop.delivery_queue --public-check
python -m unittest discover -s tests -p 'test_delivery_queue.py' -v
```
队列只列已有审核归档；原样公网正文读回才能标记 public-original-kit-ready。第三方 bundle 始终 file-rights-review-required，不能直接上传。存在历史运营发布但无独立发布回执的项目时区分历史发布与独立审核归档；当前队列不声称新增发布。审核缺失、hold、内容不匹配均不得交付。
首个明确批准的实际 Git 资料：
```bash
umask 077
mkdir -p "$HOME/.sidedo-private"
python -m drive_loop.delivery_queue --prepare-id 6bc26cf4-5a71-4b5c-9568-74416b44e78f --out "$HOME/.sidedo-private/git-kit-v1"
```
预期真实 ZIP 4863 字节 SHA256 98952e5834d169d91540eb877d264a73e58fb598b5764c5804f39d90f58c9b37。保留私有目录，不提交 GitHub。只在路径不存在时准备，避免覆盖。
## 2. 真正 Codex 环境安装官方 Skill
按 https://www.quark.cn/documents/help/quark-drive-skill 与 https://github.com/quark-clouddrive/quarkclouddrive_offical 的当前官方文档，在真实 Codex 支持环境全局安装，首次启动按官方脚本安装 CLI。不得伪造环境或修改 CLI。GitHub hosted runner 实际安装成功但 login -104，不能代替真实 Codex。用户自己在官方页面一次授权，不要求在聊天中发送 code/token。授权配置保留在持续运行的本地或云端；用 get-user-info 确认连接，重启或新会话再确认复用，不输出账户识别信息。
## 3. 实际交付
只创建用户同意的多鱼专用目录，确认授权范围、实际 FID 与上传权限。在真实 Codex 中根据安装后官方 CLI 帮助及最新版文件上传/下载/分享合同执行。不知道下载参数先查 --help，不能猜。以私有目录保存官方返回 FID、分享链接和操作证据。原件和下载回读必须不同路径；逐字节 SHA256 相同。运行 drive_loop.quark_kit upload / verify / share / check-share，见 --help；指定 --folder、--skill-dir、--parent-fid，verify 另指定 --download。仅授权后设 SHOP_QUARK_UPLOAD=1，分享明确授权后设 SHOP_QUARK_SHARE=1。该适配器的 download 仍需实际独立下载，不自动上传失败重试。若官方 CLI 在 Codex 中正常而 Python 包装不兼容，先记录脱敏错误并在仓库修复，不绕过官方限制。
## 4. 实际平台绑定与闭环
只有分享清单核验后，由现有受保护运营后台 /admin/evolution 对应资料版本绑定真实分享；实际独立领取、打开链接、下载，随后核对真实活动归因规则。禁止自邀刷量，不伪造收益。外部账户、长期运行及每日 ChatGPT 到 Codex 任务的桥接未完成前明确 blocked；原站内经营继续运行。记录实际代码、日志、真实状态；不要将私人分享地址、授权码、Token、FID、账号数据提交公开 GitHub。
## 5. 第三方资料
现有 n8n 实际7文件包在 docs/ops-agent/drive-bundles/n8n-automation-starter-v1。可以先重新 build、verify，审核许可证、源码、敏感信息、实际运行条件，再生成专项权利审批。未获审批不得上传；开源许可也需遵守 n8n 服务商业使用条件。不要将资源索引冒充文件实收。后续开发通用授权文件审核、队列、上传与用户下载绑定，原站内全文优先。

## 授权状态只读检查

在官方支持的持久执行器，可以用 `python -m drive_loop.quark_kit auth-status --skill-dir <官方 Skill 路径>` 查看 CLI 缺失、授权未验证或官方账户读取成功。输出仅含状态。账户读取成功后，仍需单独核验多鱼专用目录权限，并在重启后再次确认授权复用。

## 2026-12-10 Codex Cloud 联调回执

- 通过官方仓库 `3f156ae28c2a0552cef54bf9e1037d11a4ec4983` 的安装脚本在当前 Codex Cloud 任务专用目录完成安装。CLI 版本为 `1.0.26-b8b542bf`，帮助命令确认了 `get-user-info`、`upload`、`download --fid --output-dir`、`share` 和 `share-detail`。
- 只读账户探测返回 `authorization-unverified`。官方登录初始化退出码 1，输出 `node_error -100`，并报告当前环境缺少 `/sys/class/dmi/id/product_name`。未观察到授权页。这是当前 Codex Cloud 的结果，与此前 GitHub runner 的 `-104` 分开记录。通过 Cloud 配置的 HTTPS 代理，curl 和 Node 均收到夸克 API 的 HTTP 响应，证明基本可达；缺少机器标识和登录错误的因果关系仍待提供方确认。
- 使用公网正文与审核归档的逐项匹配重新生成 Git 分支原创 ZIP。实际 4,863 字节，SHA-256 为 `98952e5834d169d91540eb877d264a73e58fb598b5764c5804f39d90f58c9b37`。2 项适配器测试通过。文件准备完成，实际网盘上传、下载、分享、绑定与归因尚未验证。
- 下一轮在夸克明确支持的持久 Codex 执行器上复验官方登录，再通过官方页面授权并验证账户状态复用。继续沿用上面的专用目录和逐阶段交付验收。
