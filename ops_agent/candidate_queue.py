"""Replay the Git-backed candidate queue from verified inventories and progress batches."""

import argparse
from collections import Counter
from datetime import date, datetime
from zoneinfo import ZoneInfo
from hashlib import sha256
import json
from pathlib import Path
import re

from ops_agent.knowledge_backlog import ID, safe_url

ROOT = Path(__file__).resolve().parents[1] / "docs/ops-agent"
FLOW = {
    "archived": {"queued", "deferred", "rejected"},
    "queued": {"reading", "deferred", "rejected"},
    "reading": {"verifying", "deferred", "rejected"},
    "verifying": {"processing", "deferred", "rejected"},
    "processing": {"pending-review", "deferred", "rejected"},
    "pending-review": {"approved", "stored", "revision-required", "deferred", "rejected"},
    "approved": {"stored", "published", "revision-required"},
    "stored": {"approved", "published", "revision-required"},
    "published": {"revision-required"},
    "revision-required": {"processing", "deferred", "rejected"},
    "deferred": set(),
    "rejected": set(),
}
EVIDENCE_REQUIRED = {"verifying", "pending-review", "approved", "stored", "published"}
BACKLOG = {"archived", "queued", "reading", "verifying", "processing", "revision-required"}
RECONCILIATION = {"pending-review", "approved", "stored"}
BATCH_NAME = re.compile(r"(\d{4}-\d{2}-\d{2})-(\d{3})-[a-z0-9-]+\.json")


def load_queue(root):
    rows = {}
    canonical = {}
    discovered = 0
    for index_path in sorted((root / "research/knowledge-backlog").glob("*/index.json")):
        day = date.fromisoformat(index_path.parent.name).isoformat()
        index = json.loads(index_path.read_bytes())
        total = 0
        for shard in index["shards"]:
            if not re.fullmatch(r"candidates-\d{3}\.json", shard["path"]):
                raise ValueError("invalid shard path")
            data = index_path.with_name(shard["path"]).read_bytes()
            if sha256(data).hexdigest() != shard["sha256"]:
                raise ValueError(f"shard digest mismatch: {shard['path']}")
            entries = json.loads(data)
            if len(entries) != shard["count"]:
                raise ValueError("shard count mismatch")
            total += len(entries)
            for entry in entries:
                key = entry["id"]
                if not ID.fullmatch(key):
                    raise ValueError("invalid candidate ID")
                if key in rows:
                    continue
                url = entry["url"]
                duplicate = canonical.setdefault(url, key) if url else key
                rows[key] = {
                    **{field: entry[field] for field in
                       ("id", "repo", "revision", "category", "title", "path", "line", "url")},
                    "state": "archived",
                    "priority": 0,
                    "last_processed": None,
                    "archived_on": day,
                    "duplicate_of": duplicate if duplicate != key else None,
                    "reason": "等待初筛" if duplicate == key else "与主候选来源链接完全相同",
                }
        if total != index["indexed"]:
            raise ValueError(f"inventory count mismatch: {index_path}")
        discovered += total
    if not rows:
        raise ValueError("no candidate inventories")
    slots = set()
    for path in sorted((root / "research-progress").glob("*.json")):
        name = BATCH_NAME.fullmatch(path.name)
        if not name or name.groups()[:2] in slots:
            raise ValueError(f"invalid or duplicate batch sequence: {path.name}")
        slots.add(name.groups()[:2])
        day = date.fromisoformat(name[1]).isoformat()
        batch = json.loads(path.read_bytes())
        if batch.get("schema_version") != 1 or not isinstance(batch.get("events"), list) or not batch["events"]:
            raise ValueError(f"invalid batch: {path.name}")
        for event in batch["events"]:
            try:
                apply_event(rows[event["id"]], event, day)
            except (KeyError, ValueError, TypeError) as exc:
                raise ValueError(f"{path.name}: {exc}") from exc
    return discovered, rows


def apply_event(row, event, day):
    previous = row["state"]
    target = event["to"]
    if row["duplicate_of"] or day < row["archived_on"] or previous != event["from"]:
        raise ValueError(f"candidate state conflict: {row['id']}")
    if previous == "deferred" and target != "rejected" and day < row["retry_on"]:
        raise ValueError("retry date has not arrived")
    allowed = {row["resume_state"], "rejected"} if previous == "deferred" else FLOW[previous]
    if target not in allowed:
        raise ValueError(f"invalid transition {previous} -> {target}: {row['id']}")
    reason = event["reason"]
    if not isinstance(reason, str) or not reason.strip() or len(reason) > 500:
        raise ValueError("transition requires a concrete reason")
    evidence = event.get("evidence", [])
    if not isinstance(evidence, list) or len(evidence) > 10 or any(not safe_url(url) for url in evidence):
        raise ValueError("evidence must contain public HTTPS URLs")
    if target in EVIDENCE_REQUIRED and previous != "deferred" and not evidence:
        raise ValueError(f"{target} requires evidence")
    artifact = event.get("artifact", row.get("artifact"))
    if target in {"pending-review", "approved", "stored", "published"} and (
        not isinstance(artifact, str) or not artifact.strip()
    ):
        raise ValueError(f"{target} requires a content ID or repository path")
    stored = row.get("stored") == artifact
    approved = row.get("approved") == artifact
    if target == "published" and not (stored and approved):
        raise ValueError("publication requires approval and database receipt for this artifact")
    if target in {"approved", "stored"} and row.get(target) == artifact:
        raise ValueError(f"artifact already reached {target}")
    priority = event.get("priority", row["priority"])
    if type(priority) is not int or not 0 <= priority <= 5:
        raise ValueError("priority must be between 0 and 5")
    if target == "deferred":
        retry_on = date.fromisoformat(event["retry_on"]).isoformat()
        if retry_on <= day:
            raise ValueError("retry date must be after the batch date")
        row.update(resume_state=previous, retry_on=retry_on)
    else:
        row.pop("resume_state", None)
        row.pop("retry_on", None)
    row.update(state=target, reason=reason, priority=priority, last_processed=day)
    row.setdefault("history", []).append({**event, "day": day})
    if target == "revision-required":
        row.pop("approved", None)
        row.pop("stored", None)
    if target in {"approved", "stored"}:
        row[target] = artifact
    if evidence:
        row["evidence"] = evidence
    if artifact:
        row["artifact"] = artifact


def select_queue(rows, day, limit, category=None, states=BACKLOG):
    eligible = [
        row for row in rows
        if not row["duplicate_of"]
        and (row["state"] in states or (
            row.get("resume_state") in states and row["retry_on"] <= day
        ))
        and (not category or category.casefold() in row["category"].casefold())
    ]
    return sorted(eligible, key=lambda row: (
        row["state"] == "archived", -row["priority"], row["last_processed"] or "", row["id"]
    ))[:limit]


def funnel(discovered, rows):
    canonical = [row for row in rows.values() if not row["duplicate_of"]]
    counts = Counter(row["state"] for row in canonical)
    reached = Counter(stage for row in canonical for stage in {
        event["to"] for event in row.get("history", [])
    })
    reached["archived"] = len(canonical)
    return {"discovered": discovered, "archived_ids": len(rows),
            "repeated_ids": discovered - len(rows),
            "exact_url_duplicates": len(rows) - len(canonical),
            "states": {stage: counts[stage] for stage in FLOW},
            "ever_reached": {stage: reached[stage] for stage in FLOW}}


def source_links(rows, category=None, source_dates=None):
    """Adapt unprocessed links using their existing titles and catalog fields."""
    links = [
        {
            "id": row["id"],
            "title": row["title"],
            "category": row["category"],
            "url": row["url"],
            "source": {key: row[key] for key in ("repo", "revision", "path", "line")},
            "state": "link-review-required",
        }
        for row in rows
        if row["state"] == "archived" and not row["duplicate_of"]
        and row["title"] and safe_url(row["url"])
        and (not category or category.casefold() in row["category"].casefold())
    ]

    if source_dates is None:
        return links
    for link in links:
        source = link["source"]
        timestamp = source_dates[f'{source["repo"]}@{source["revision"]}']
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", timestamp):
            raise ValueError("source timestamp must be in GitHub UTC format")
        datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        link["source_updated_at"] = timestamp
        link.pop("state")
    links.sort(key=lambda link: (link["source"]["repo"], link["source"]["path"], link["source"]["line"], link["id"]))
    return sorted(links, key=lambda link: link["source_updated_at"], reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("funnel")
    links = commands.add_parser("source-links")
    links.add_argument("--category")
    links.add_argument("--source-dates", type=Path, help="GitHub commit timestamps keyed by repository@revision")
    plan = commands.add_parser("plan")
    plan.add_argument("--day", type=date.fromisoformat)
    plan.add_argument("--limit", type=int, default=60)
    pending = commands.add_parser("pending")
    pending.add_argument("--state", choices=tuple(FLOW), required=True)
    queue = commands.add_parser("queue")
    queue.add_argument("--day", type=date.fromisoformat, required=True)
    queue.add_argument("--limit", type=int, default=30)
    queue.add_argument("--category")
    show = commands.add_parser("show")
    show.add_argument("id")
    args = parser.parse_args()
    discovered, rows = load_queue(args.root)
    canonical = [row for row in rows.values() if not row["duplicate_of"]]
    if args.command == "funnel":
        result = funnel(discovered, rows)
    elif args.command == "plan":
        if not 1 <= args.limit <= 500:
            parser.error("limit must be between 1 and 500")
        day = (args.day or datetime.now(ZoneInfo("Asia/Shanghai")).date()).isoformat()
        result = {
            "day": day,
            "funnel": funnel(discovered, rows),
            "reconcile_first": select_queue(canonical, day, args.limit, states=RECONCILIATION),
            "research": select_queue(canonical, day, args.limit),
        }
    elif args.command == "source-links":
        dates = json.loads(args.source_dates.read_bytes()) if args.source_dates else None
        result = source_links(canonical, args.category, dates)
    elif args.command == "pending":
        result = [row for row in canonical if row["state"] == args.state]
    elif args.command == "show":
        if args.id not in rows:
            parser.error("unknown candidate ID")
        result = rows[args.id]
    else:
        if not 1 <= args.limit <= 500:
            parser.error("limit must be between 1 and 500")
        result = select_queue(canonical, args.day.isoformat(), args.limit, args.category)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
