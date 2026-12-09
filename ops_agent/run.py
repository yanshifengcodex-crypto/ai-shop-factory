"""Collect public research leads for operator review. No publishing or outbound campaigns."""
import argparse
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit, urlunsplit
from urllib.request import Request, build_opener

from drive_loop.sync import NoRedirect, destination, post
from ops_agent.referrals import signals

GITHUB_SEARCHES = (
    ("副业案例", '"side projects" OR "indie hacker" in:name,description archived:false is:public'),
    ("免费基础设施", 'free-for-dev in:name archived:false is:public'),
    ("自托管与云盘", 'topic:self-hosted topic:file-sharing archived:false is:public'),
)
X_FREE_TERMS = ("免费域名", "免费服务器", "免费网盘", "free domain", "free VPS", "free cloud storage")
X_SIDE_TERMS = ("副业案例", "副业复盘", "独立开发", "独立开发复盘", "side project", "indie hacker", "build in public", "micro saas")
X_TOPICS = ("all", "side-projects", "free-resources")


def x_query(topic):
    free = "(" + " OR ".join(f'"{term}"' for term in X_FREE_TERMS) + ") has:links"
    side = "(" + " OR ".join(f'"{term}"' for term in X_SIDE_TERMS) + ")"
    expression = {"all": f"(({free}) OR {side})", "side-projects": side, "free-resources": free}[topic]
    return expression + " -is:retweet -is:reply"


def x_http_reason(code):
    return {
        400: "invalid-search-query",
        401: "invalid-app-bearer-token",
        402: "check-api-credits",
        403: "check-project-search-access",
        429: "search-rate-or-usage-limit",
    }.get(code, "provider-request-failed")
MAX_RESPONSE = 512 * 1024


def get_json(endpoint, params, token="", headers=None):
    opts = {"Accept": "application/json", "User-Agent": "SideDo-Research-Agent/1.0", **(headers or {})}
    if token:
        opts["Authorization"] = "Bearer " + token
    req = Request(endpoint + "?" + urlencode(params), headers=opts)
    with build_opener(NoRedirect()).open(req, timeout=15) as response:
        data = response.read(MAX_RESPONSE + 1)
    if len(data) > MAX_RESPONSE:
        raise ValueError("Response size exceeded")
    result = json.loads(data)
    if not isinstance(result, dict):
        raise ValueError("Unexpected API response")
    return result


def github_leads(query, label):
    payload = get_json(
        "https://api.github.com/search/repositories",
        {"q": query, "per_page": 6},
        os.environ.get("GH_TOKEN", ""),
        {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"},
    )
    rows = []
    for entry in payload["items"]:
        name = entry["full_name"]
        if entry.get("private") or entry.get("archived") or not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", name):
            continue
        rows.append({
            "channel": "github", "kind": "other", "topic": label, "title": name[:120],
            "url": "https://github.com/" + name, "repository_id": entry["id"],
            "license_hint": (entry.get("license") or {}).get("spdx_id"),
            "description": " ".join((entry.get("description") or "").split())[:260],
            "updated_at": entry.get("pushed_at"),
        })
    return rows


def linked_pages(entry):
    pages = []
    for link in (entry.get("entities") or {}).get("urls", [])[:8]:
        target = link.get("unwound_url") or link.get("expanded_url")
        if not isinstance(target, str) or len(target) > 1000:
            continue
        try:
            parts = urlsplit(target)
            if parts.scheme != "https" or not parts.hostname or parts.hostname in {"t.co", "x.com", "twitter.com"} or parts.username or parts.password or parts.port not in (None, 443):
                continue
            clean = urlunsplit(("https", parts.netloc, parts.path, "", ""))
        except ValueError:
            continue
        if clean not in pages:
            pages.append(clean)
    return pages


def x_referral_hints(entry):
    hints = set()
    for link in (entry.get('entities') or {}).get('urls', [])[:8]:
        raw = link.get('unwound_url') or link.get('expanded_url')
        if isinstance(raw, str) and len(raw) <= 1000:
            hints.update(signals(raw, entry.get('text', '')))
    if not hints and isinstance(entry.get('text'), str):
        hints.update(signals('https://x.com', entry['text']))
    return sorted(hints)


def x_leads(token, topic="all"):
    payload = get_json("https://api.x.com/2/tweets/search/recent", {
        "query": x_query(topic), "max_results": 10, "tweet.fields": "created_at,entities"
    }, token)
    if "errors" in payload and not payload.get("data"):
        raise ValueError("X returned errors")
    rows = []
    for entry in payload.get("data", []):
        key = entry.get("id", "")
        if not re.fullmatch(r"[0-9]{1,22}", key):
            continue
        text = " ".join(entry.get("text", "").split()).casefold()
        free = [term for term in X_FREE_TERMS if term.casefold() in text]
        side = [term for term in X_SIDE_TERMS if term.casefold() in text]
        if not free and not side:
            continue
        label = "免费基础设施" if free else "副业案例"
        rows.append({
            "channel": "x", "kind": "other", "topic": label,
            "title": "X " + label + "线索 · " + key, "url": "https://x.com/i/web/status/" + key,
            "posted_at": entry.get("created_at"),
            "linked_pages_for_review": linked_pages(entry),
            "matched_terms": free + side,
            "referral_hints": x_referral_hints(entry),
        })
    return rows


def run(output, source="all", x_topic="all", sync=True):
    rows, status = [], {}
    for label, query in GITHUB_SEARCHES if source in ("all", "github") else ():
        try:
            found = github_leads(query, label)
            rows.extend(found)
            status["github:" + label] = {"state": "completed", "count": len(found)}
        except (HTTPError, OSError, ValueError, KeyError) as error:
            status["github:" + label] = {"state": "unavailable", "http_status": getattr(error, "code", None)}

    if source in ("all", "x"):
        x_token = os.environ.get("X_BEARER_TOKEN", "").strip()
        if not x_token:
            status["x"] = {"state": "not-configured", "reason": "missing-app-bearer-token"}
        elif os.environ.get("SIDEDO_ENABLE_X") != "1":
            status["x"] = {"state": "disabled", "reason": "enable-only-after-credit-approval"}
        else:
            try:
                found = x_leads(x_token, x_topic)
                rows.extend(found)
                status["x"] = {"state": "completed", "topic": x_topic, "count": len(found)}
            except HTTPError as error:
                status["x"] = {"state": "unavailable", "http_status": error.code, "reason": x_http_reason(error.code)}
            except (OSError, ValueError, KeyError):
                status["x"] = {"state": "unavailable", "reason": "network-or-provider-response-failed"}

    # Interleave topic batches in the operator queue so one topic cannot crowd out the others.
    buckets = {}
    for row in rows:
        buckets.setdefault((row["channel"], row["topic"]), []).append(row)
    unique = {}
    for i in range(max(map(len, buckets.values()), default=0)):
        for bucket in buckets.values():
            if i < len(bucket):
                row = bucket[i]
                unique.setdefault(row["url"].casefold(), row)
    candidates = list(unique.values())[:20]
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "published": False, "review_required": True, "sources": status,
        "candidates": candidates,
        "next": ["核对维护状态和文件级许可", "从官方页面核对免费范围、续费、地区及绑卡要求", "单独核对自有推广资格与链接", "审核后再分享"],
    }

    origin, secret = os.environ.get("SHOP_SYNC_ORIGIN"), os.environ.get("SHOP_RESEARCH_TOKEN")
    report["inbox"] = {"state": "not-configured" if sync else "skipped"}
    if sync and origin and secret and candidates:
        try:
            if not 32 <= len(secret) <= 256:
                raise ValueError("invalid credential")
            body = {"sources": [{"title": r["title"], "url": r["url"], "kind": r["kind"]} for r in candidates]}
            result = post(destination(origin), secret, "/api/research/sources", body, response_json=True)
            report["inbox"] = {"state": "synced", "imported": result["imported"]}
        except (OSError, RuntimeError, ValueError, KeyError):
            report["inbox"] = {"state": "sync-failed"}

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"sources": status, "candidates": len(candidates), "inbox": report["inbox"]}, ensure_ascii=False))
    return any(item["state"] == "completed" for item in status.values())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--source", choices=("all", "github", "x"), default="all")
    parser.add_argument("--x-topic", choices=X_TOPICS, default="all")
    parser.add_argument("--no-sync", action="store_true", help="Keep results as a local review artifact")
    args = parser.parse_args()
    raise SystemExit(0 if run(args.output, args.source, args.x_topic, not args.no_sync) else 1)
