"""Review dated research snapshots without changing the live resource library."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

EVIDENCE_FIELDS = (
    "title", "url", "topic", "description", "license_hint", "updated_at",
    "posted_at", "linked_pages_for_review", "operator_notes", "source_verification", "referral_hints",
)


def candidate_key(row):
    url = row["url"]
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
        raise ValueError("Invalid candidate source URL")
    repo_id = row.get("repository_id")
    if row["channel"] == "github" and type(repo_id) is int and repo_id > 0:
        return ("github", str(repo_id))
    return (row["channel"], url.rstrip("/"))


def snapshot_index(snapshot):
    rows = snapshot.get("candidates")
    if not isinstance(rows, list) or len(rows) > 100:
        raise ValueError("Expected a bounded collection snapshot")
    index = {}
    for row in rows:
        key = candidate_key(row)
        if key in index:
            raise ValueError("Collection contains duplicate candidate identifiers")
        index[key] = row
    return index


def update_report(previous, current):
    old, new = snapshot_index(previous), snapshot_index(current)
    changed = []
    for key in new.keys() & old.keys():
        fields = [field for field in EVIDENCE_FIELDS if old[key].get(field) != new[key].get(field)]
        if fields:
            changed.append({"url": new[key]["url"], "fields": fields, "candidate": new[key]})
    missed = [
        {"url": row["url"], "title": row["title"], "state": "not-seen-in-this-snapshot"}
        for key, row in old.items() if key not in new
    ]
    return {
        "state": "review-required",
        "previous_at": previous.get("generated_at"),
        "current_at": current.get("generated_at"),
        "current_source_status": current.get("sources", {}),
        "new": [row for key, row in new.items() if key not in old],
        "changed": sorted(changed, key=lambda change: change["url"]),
        "not_seen": missed,
        "note": "未再次采到的来源仅列为待核验。发布、替换及停用需由运营核实后处理。",
    }


def analyze(snapshot, focus_terms, limit):
    rows = snapshot_index(snapshot)
    terms = tuple(dict.fromkeys(value.strip().casefold() for value in focus_terms if value.strip()))
    if not terms or len(terms) > 12 or any(len(value) > 60 for value in terms):
        raise ValueError("Supply 1 to 12 focus terms of up to 60 characters")
    if not 1 <= limit <= 20:
        raise ValueError("Limit must be 1 to 20")

    hits = []
    for row in rows.values():
        evidence = " ".join(str(row.get(k) or "") for k in ("title", "topic", "description", "matched_terms", "operator_notes")).casefold()
        matched = [term for term in terms if term in evidence]
        if not matched:
            continue
        if row["channel"] == "github":
            verification = ["核对维护状态和文件级许可", "用一次小任务试用并记录实际结果"]
        elif row["topic"] == "副业案例":
            verification = ["查阅原帖及项目官方资料", "区分作者自述与可独立验证的证据", "定义一次成本可控的验证"]
        elif row["topic"] in ("免费基础设施", "自托管与云盘"):
            verification = ["追到供应商官方条款", "核对期限、地区、绑卡及续费条件", "核对自有邀请资格和披露"]
        else:
            verification = ["查阅原帖并标注主题", "核实帖子提到的项目、服务或活动"]
        hints = row.get("referral_hints") or []
        if hints:
            verification.append("核对官方推广计划、用户权益及多鱼自有邀请链接；不得复用第三方邀请码")
        hits.append({
            "title": row["title"], "source": row["url"], "channel": row["channel"],
            "matched_terms": matched, "source_verification": row.get("source_verification", "review-required"),
            "next_checks": verification,
            "referral_hints": hints,
            "referral_status": "needs-program-review" if hints else "not-detected",
        })

    hits.sort(key=lambda row: (-len(row["matched_terms"]), row["title"].casefold(), row["source"]))
    return {
        "state": "research-only", "focus": terms, "examined": len(rows), "matched": len(hits),
        "shortlist": hits[:limit], "generated_at": datetime.now(timezone.utc).isoformat(),
        "note": "按关键词匹配数排序，用来决定先人工核实哪些线索。需求、收益和免费资格需要独立证据。",
    }


def read(path):
    if path.stat().st_size > 2 * 1024 * 1024:
        raise ValueError("Snapshot exceeds 2 MiB")
    return json.loads(path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    update = commands.add_parser("update")
    update.add_argument("--previous", required=True, type=Path)
    update.add_argument("--current", required=True, type=Path)
    analysis = commands.add_parser("analyze")
    analysis.add_argument("--input", required=True, type=Path)
    analysis.add_argument("--focus", required=True, action="append")
    analysis.add_argument("--limit", type=int, default=8)
    for command in (update, analysis):
        command.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    result = (update_report(read(args.previous), read(args.current)) if args.command == "update"
              else analyze(read(args.input), args.focus, args.limit))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
