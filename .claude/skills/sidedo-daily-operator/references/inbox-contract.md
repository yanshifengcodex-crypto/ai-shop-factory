# SideDo V1.1 结构化入库合同

目标：ChatGPT 使用已连接的 GitHub 写入权限，不获取数据库密钥。每日 Markdown 用于经营记忆，JSON 用于生产 D1 同步。仓库公开，所有文件只可含可公开草稿；不得写私密账号、心跳 URL、个人数据、密钥或自有邀请码。

## 证据等级与公开标注（V1.8）
有实际来源、有价值但部分事实未核实的线索可进入情报待审，标题前缀【待核实】，摘要首句写明核验日期、来源主张及未确认事实，action 给安全核验行动，risk 写明确未知和停止条件。沿用原 schema/category，verified_revenue=null。不把未确认免费权益提交为可领取福利，不提供未审核外部附件或推广链接。独立审核是内容质量审核，不代表全部事实已实测。

## 路径和状态

- 每日唯一文件：docs/ops-agent/inbox/YYYY-MM-DD.json，以北京时间日期为准。
- 文件小于64KiB，合法 UTF-8 JSON，不加 Markdown 围栏、不包含注释。每项必须明确待审核，未发布。没有合格内容时使用空数组及 material:null。
- 创建后读回验证；同日已有文件不得覆盖。Worker 拉取今日及昨日，北京时间08:37–23:37每小时 尝试，重复包幂等，冲突和容量不足不会覆盖已有记录。
- 通过公开只读回执 https://ai-shop-factory.yanshifengcodex.workers.dev/api/editorial/skill-status 查看真实状态。stored-draft 表示数据库读回匹配；partial 表示部分未匹配；missing/source-unavailable/invalid-manifest 表示未成功；no-qualified-content 表示当日无合格内容。不是正式发布。

## JSON 格式（示例仅用于展示结构，不可直接投递）

```json
{
  "schema_version": 1,
  "day": "YYYY-MM-DD",
  "state": "review-required",
  "published": false,
  "editorial": [
    {
      "state": "review-required",
      "published": false,
      "verified_revenue": null,
      "category": "guide",
      "title": "原创标题",
      "summary": "真实来源支持的摘要、适用用户及事实边界",
      "action": "具体试做、预计成本、耗时、验收与停止条件",
      "risk": "待核验条件、权限及实际试做的边界",
      "source": "https://example.org/official-document"
    }
  ],
  "benefits": [
    {
      "id": "provider-offer-stable-id",
      "state": "review-required",
      "published": false,
      "reviewed": false,
      "promoted": false,
      "title": "福利名称",
      "provider": "服务商",
      "category": "software",
      "summary": "实际用途",
      "conditions": "额度、期限、绑卡、续费、地域及商业许可",
      "source": "https://example.org/pricing",
      "claim": "https://example.org/start",
      "expires": null,
      "missing": ["仍未验证的条件"],
      "evidence": ["https://example.org/terms"]
    }
  ],
  "material": null
}
```

- editorial 最多15篇；category 为 opportunity/case/guide/resource；title 120字以内，summary 10–600，action 10–500，risk 10–500。source 为核实过的 HTTPS 原始来源（不含 fragment 和敏感参数）；固定版本、行号等完整证据写入同日 Markdown。禁止收入承诺。
- benefits 最多5项；id 为1–80字符稳定小写字母数字与连字符；category 为 cloud/ai/software/learning/other；title ≤100，provider ≤60，summary ≤500，conditions ≤1000。expires 为 null（未确认到期日）或未来 Unix 秒整数。missing 最多12项，每项≤200，evidence 1–12条公开 HTTPS 链接。不得提交推广链接、凭据、或将 reviewed 设为 true。
- material 可为 null 或 {id: UUIDv4, state:"review-required", published:false, kit:{title,summary,sections:[{heading,body}],rows:[[阶段,行动,状态,备注]],limitations}}。title≤80，summary≤300，limitations≤400；4–10个独特章节，heading≤60，body 12–1200；4–30行，每行恰好4个字符串，每项≤500，备注允许为空。id 使用真实 UUIDv4，跨日重复资料保留相同ID。模板和样例必须可以实际复制使用，测试状态不造假。
- 审核发布：运营端既有情报、资料四项审核接口；福利新增 /api/admin/benefits/drafts/review（仅已认证运营）。decision approve/reject、审核依据 note；批准时四项审核标志及 resolved 列表需反映真实核实情况。不借研究权限发布，不代填核验标志。公开 API 读回成功才记录已发布。

参考真实首包 docs/ops-agent/inbox/2026-12-09.json；不要复制当天已存在的内容。

## V2.0 容量与分类
情报数组包括副业情报、原创想法、教程与案例等，合计≤15；福利≤5，独立资料≤3，仍≤64KiB。原创想法采用 opportunity 与【副业想法】标题，具体用户问题、交付、低成本试验、验收、停止和需求未验证边界。分类互斥计数；前端已有独立想法筛选。所有未来包仍只入待审，不自动继承固定内容发布授权。

## V2.1 直接待审入库
原样 POST /api/research/inbox（64KiB、Bearer研究专用凭据），两日有效、相同字节幂等、不同字节冲突。同日归档必须字节一致。验证回执 request_sha256/database_verified/实际数量/published:false；没有安全凭据则保留GitHub并检查独立同步工作流及旧Cron。正式发布由独立运营审核完成。详见 docs/SIDEDO_CONTENT_PIPELINE_V21.md。
