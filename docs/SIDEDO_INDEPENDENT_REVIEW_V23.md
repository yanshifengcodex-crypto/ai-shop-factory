# V2.3 独立审核轨（2026-12-10）
研究员与审核员分离：研究员只能生成待审包；审核员从固定 main 归档读取原字节、独立打开原始证据、逐项核实来源/事实/权利/质量，输出 recommend-approve / hold / reject。自动验证只证明决策对应具体版本，不证明事实真实或发布成功。

审核员归档路径 docs/ops-agent/independent-reviews/YYYY-MM-DD-{editorial|material}.json；禁止覆盖已存在的成功记录，修订另存并记录原版本。JSON schema_version=1, day, track, manifest_sha256（原文件字节 SHA256）, reviewer_role=independent-reviewer, published=false, items。每条含 kind, index（各类数组从0开始）, item_sha256（Python json.dumps sort_keys=True ensure_ascii=False separators=(',',':') UTF-8 SHA256）, decision, note, checks（source/claims/rights/quality 各布尔）, evidence（url/finding/checked_day）, unresolved（未解决问题）。每条均需审阅；证据不足只能hold/reject。资料原件/来源权利不得用此门直接批准。运行 python -m ops_agent.independent_review MANIFEST REVIEW TRACK；输出只为 review-validated。

后续发布桥：独立受限发布身份，按 D1 精确快照关联已审核内容，服务端验证证据和许可条件，不允许研究身份发布；事务复用 content-ops；公开读回；保留人工撤回及异常队列。本次不开放自动发布权限，不能把推荐批准当成上架。公网403诊断仅记录响应类型、CF challenge标识及ray存在与否，不记录原始body/凭据，不绕过WAF。
