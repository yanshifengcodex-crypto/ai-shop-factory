---
name: drive-handoff
description: Deliver high-value, authorized SideDo side-business resources through official Quark, Baidu or UC cloud-drive sharing. No restriction to PDF.
---

# 多鱼网盘交付

仅在确实需要文件交付时使用此 Skill。能够页面直接展示的优质知识应完整展示，不强制用户转存；网盘附件为自愿选择。实际网盘拉新与佣金必须有官方活动凭证，不能用转存数推算。

先阅读 ../sidedo-daily-operator/references/drive-first-contract.md。交付文件可以是源码、素材、教程、视频、工作流、表格或主题 ZIP；仅有可验证的逐文件再分发权才允许上传。不要将未经授权的第三方资源转存或冒充原创。记录原始文件清单、真实 SHA-256、权利证据和署名。优先官方夸克 Skill（https://www.quark.cn/documents/help/quark-drive-skill），其次百度官方 Skill（https://github.com/baidu-netdisk/bdpan-storage）。UC 使用已授权官方客户端，未确认开放 API 不逆向。遵守官方确认与授权流程；不自动购买或升级会员。

若环境支持，可用 python3 -m ops_agent.handoff drive --file PACKAGE.zip --rights rights.json --output handoff.json 做准备，先核对 CLI 实际支持类型。用官方授权客户端上传至专用目录、实际下载比对哈希、核验分享范围与提取码、有效期和撤回。多鱼后台对应商品版本可通过 /api/admin/goods/drive-link 记录已核验链接：id,version,provider(quark/baidu/uc),url(官方 HTTPS /s/ 分享链接，不含查询参数),code(提取码可空),sha256,note(实际授权及读回依据),valid_until(Unix 秒，实际有效期与7日复核周期取较早),rights_checked/readback_checked/share_checked 三项真实核验。仅已认证运营可记录；未获权限保留待交付状态。不能伪填核验布尔值。密钥和分享提取码不得写公开 GitHub。商品独立审核后，已领取账号可通过 goods-drive 取得当前版本有效链接；站内停止发放与原网盘撤回必须分别执行。过期链接不交付。未实际上传、读回与领取验证，不算网盘闭环完成。
