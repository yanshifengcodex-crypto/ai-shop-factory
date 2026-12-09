"""Submit SideDo draft manifests, without publication. Default is local preview."""
import argparse
import json
import os
from pathlib import Path
from drive_loop.sync import destination, post

def submissions(manifest):
    if manifest.get("schema_version") != 1 or manifest.get("state") != "review-required" or manifest.get("published") is not False:
        raise ValueError("expected unpublished review-required manifest")
    benefits = manifest.get("benefits", [])
    if not isinstance(benefits, list) or len(benefits) > 20:
        raise ValueError("expected at most 20 benefit drafts")
    result = []
    seen = set()
    for item in benefits:
        if not isinstance(item, dict) or item.get("reviewed") is not False or item.get("promoted") is not False:
            raise ValueError("only unreviewed non-promoted benefit candidates")
        key = item.get("id")
        if not isinstance(key, str) or not key or key in seen:
            raise ValueError("missing or repeated benefit ID")
        seen.add(key)
        result.append(("/api/research/benefit-draft", {**item, "state": "review-required", "published": False}))
    material = manifest.get("material_draft")
    if material is not None:
        if not isinstance(material, dict) or not isinstance(material.get("id"), str) or not isinstance(material.get("kit"), dict):
            raise ValueError("invalid material draft")
        result.append(("/api/research/material-draft", {"id": material["id"], "kit": material["kit"], "state": "review-required", "published": False}))
    if not result:
        raise ValueError("manifest contains no drafts")
    if any(len(json.dumps(d, ensure_ascii=False).encode()) > 32768 for _, d in result):
        raise ValueError("draft exceeds research request limit")
    return result

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input", required=True, type=Path)
    p.add_argument("--sync", action="store_true", help="submit to configured review queue")
    args = p.parse_args()
    if args.input.stat().st_size > 2 * 1024 * 1024:
        raise SystemExit("manifest exceeds 2 MiB")
    jobs = submissions(json.loads(args.input.read_text(encoding="utf-8")))
    if not args.sync:
        print(json.dumps({"state": "preview-only", "published": False, "drafts": [{"endpoint": path, "id": d["id"]} for path, d in jobs]}, ensure_ascii=False))
        return
    origin = os.environ.get("SHOP_SYNC_ORIGIN", "")
    token = os.environ.get("SHOP_RESEARCH_TOKEN", "")
    if not origin or not 32 <= len(token) <= 256:
        raise SystemExit("draft sync blocked: missing HTTPS origin or scoped research secret")
    origin = destination(origin)
    for path, data in jobs:
        status = post(origin, token, path, data)
        print(json.dumps({"id": data["id"], "http_status": status, "published": False}, ensure_ascii=False))

if __name__ == "__main__":
    main()
