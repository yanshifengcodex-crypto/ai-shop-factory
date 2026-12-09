"""Build a research snapshot from manually supplied public X post links."""
import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from .review import read, snapshot_index
from .referrals import signals

X_HOSTS = {"x.com", "www.x.com", "mobile.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"}
POST_PATH = re.compile(r"/(?:[A-Za-z0-9_]{1,15}|i/web)/status/([0-9]{1,22})(?:/(?:photo|video)/[0-9]+)?/?$")
TOPICS = ("副业案例", "免费基础设施", "自托管与云盘", "待分类")


def post_id(url):
    if not isinstance(url, str) or len(url) > 2000:
        raise ValueError("Provide a public X post URL")
    parts = urlsplit(url.strip())
    match = POST_PATH.fullmatch(parts.path)
    if (parts.scheme != "https" or parts.hostname not in X_HOSTS or parts.username
            or parts.password or parts.port not in (None, 443) or not match):
        raise ValueError("Expected a public X or Twitter /status/ link")
    return match[1]


def optional_text(row, field, limit):
    value = row.get(field, "")
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f"Invalid {field}; maximum {limit} characters")
    return " ".join(value.split())


def manual_snapshot(rows):
    if not isinstance(rows, list) or not 1 <= len(rows) <= 50:
        raise ValueError("Provide 1 to 50 public post links")
    unique = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Each entry must be an object with a public URL")
        key = post_id(row.get("url"))
        topic = row.get("topic", "待分类")
        if topic not in TOPICS:
            raise ValueError("Unknown research topic")
        title = optional_text(row, "title", 120)
        notes = optional_text(row, "notes", 320)
        hints = signals("https://x.com", title + " " + notes)
        item = {
            "channel": "x", "kind": "other", "topic": topic,
            "title": title or f"X 待核验线索 · {key}",
            "url": f"https://x.com/i/web/status/{key}",
            "description": notes,
            "intake": "manual",
            "source_verification": "pending",
            "referral_hints": hints,
        }
        previous = unique.get(key)
        if previous:
            previous["referral_hints"] = sorted(set(previous.get("referral_hints", []) + hints))
            for field, supplied in (("title", title), ("description", notes)):
                if supplied:
                    previous[field] = supplied
            if topic != "待分类":
                previous["topic"] = topic
        else:
            unique[key] = item
    return make_snapshot(list(unique.values()), {
        "x:manual": {"state": "awaiting-source-review", "provided": len(rows), "count": len(unique)}
    })


def make_snapshot(candidates, sources):
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "published": False, "review_required": True, "sources": sources, "candidates": candidates,
    }


def merge_snapshots(snapshots):
    if not 2 <= len(snapshots) <= 10:
        raise ValueError("Provide 2 to 10 snapshots, oldest first")
    sources, rows = {}, {}
    for snapshot in snapshots:
        sources.update(snapshot.get("sources", {}))
        for key, candidate in snapshot_index(snapshot).items():
            if candidate["channel"] == "x":
                key = ("x", post_id(candidate["url"]))
            previous = rows.get(key)
            if previous and candidate["channel"] == "x":
                old_manual = previous.get("intake") == "manual"
                new_manual = candidate.get("intake") == "manual"
                if old_manual != new_manual:
                    manual, api = (previous, candidate) if old_manual else (candidate, previous)
                    notes = manual.get("description") or api.get("operator_notes", "")
                    rows[key] = {**api, "operator_notes": notes, "referral_hints": sorted(set(api.get("referral_hints", []) + manual.get("referral_hints", [])))}
                    continue
                if new_manual:
                    candidate = {**candidate, "description": candidate.get("description") or previous.get("description", "")}
                    if previous.get("topic") != "待分类" and candidate.get("topic") == "待分类":
                        candidate = {**candidate, "topic": previous["topic"], "title": previous["title"]}
                elif previous.get("operator_notes") and not candidate.get("operator_notes"):
                    candidate = {**candidate, "operator_notes": previous["operator_notes"]}
                candidate = {**candidate, "referral_hints": sorted(set(previous.get("referral_hints", []) + candidate.get("referral_hints", [])))}
            rows[key] = candidate
    if len(rows) > 100:
        raise ValueError("Merged snapshot exceeds 100 candidates")
    return make_snapshot(list(rows.values()), sources)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    manual = commands.add_parser("x")
    manual.add_argument("--post", action="append", default=[])
    manual.add_argument("--input", type=Path, help="JSON list of URL, topic, title and original notes")
    combine = commands.add_parser("merge")
    combine.add_argument("--input", type=Path, action="append", required=True)
    for command in (manual, combine):
        command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.command == "x":
        entries = read(args.input) if args.input else []
        if not isinstance(entries, list):
            parser.error("X input must contain a JSON list")
        report = manual_snapshot(entries + [{"url": url} for url in args.post])
    else:
        report = merge_snapshots([read(path) for path in args.input])
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f'{len(report["candidates"])} research leads saved for review')
