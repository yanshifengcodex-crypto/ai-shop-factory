"""Read a fixed public Git tree and send only changed chapter bytes to the scoped D1 collector."""
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from urllib.parse import urlencode, urlsplit, urlunsplit, parse_qsl
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright

ORIGIN = "https://ai-shop-factory.yanshifengcodex.workers.dev"
SOURCE = "XiaomingX/ai-money-maker-handbook"
DIR = "程序员的副业赚钱宝典/"
AUDIENCE = ORIGIN + "/api/handbook/sync"

def credential():
    token = os.environ.get("SHOP_HANDBOOK_TOKEN", "")
    if token:
        if not 32 <= len(token) <= 256:
            raise RuntimeError("invalid dedicated collector credential")
        return token
    u = urlsplit(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"])
    query = parse_qsl(u.query) + [("audience", AUDIENCE)]
    url = urlunsplit((u.scheme, u.netloc, u.path, urlencode(query), ""))
    req = Request(url, headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    with urlopen(req, timeout=15) as res:
        return json.load(res)["value"]

def git(root, *args):
    return subprocess.check_output(["git", "-C", root, *args], timeout=60)

def chapters(root):
    data = git(root, "ls-tree", "-r", "-z", "HEAD", "--", DIR)
    rows = {}
    for line in data.split(b"\0"):
        if not line:
            continue
        meta, path = line.split(b"\t", 1)
        mode, typ, sha = meta.decode("ascii").split()
        path = path.decode("utf-8")
        name = path[len(DIR):]
        if mode == "100644" and typ == "blob" and path.startswith(DIR) and re.fullmatch(r"ch[0-9]{4,6}\.md", name):
            rows[name] = sha
    if not rows or len(rows) > 2000:
        raise RuntimeError("unexpected source inventory")
    return rows

def main(root):
    upstream = chapters(root)
    with sync_playwright() as p:
        ctx = p.request.new_context(base_url=ORIGIN, timeout=30000)
        try:
            # Poll only the deployed code version, never repeatedly send credentials to a missing route.
            for _ in range(12):
                health = ctx.get("/health", max_redirects=0)
                if health.ok and health.json().get("handbook_revision", 0) >= 3:
                    break
                time.sleep(5)
            else:
                raise RuntimeError("collector deployment not ready")
            token = credential()
            headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
            res = ctx.get("/api/handbook/versions", headers=headers, max_redirects=0)
            if not res.ok:
                raise RuntimeError("collector authorization or versions HTTP " + str(res.status))
            existing = {x["name"]: x["read_sha"] for x in res.json()["items"]}
            changed = [n for n in sorted(upstream, reverse=True) if existing.get(n) != upstream[n]]
            print(json.dumps({"upstream_chapters": len(upstream), "changed_or_pending": len(changed)}), flush=True)
            # A bounded initial import: 8 batches x 20. Only new/changed source bytes are transmitted.
            for i in range(0, min(len(changed), 160), 20):
                files = []
                for name in changed[i:i+20]:
                    sha = upstream[name]
                    raw = git(root, "cat-file", "blob", sha)
                    if len(raw) > 50000:
                        raise RuntimeError("chapter exceeds collector limit: " + name)
                    if hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest() != sha:
                        raise RuntimeError("blob integrity mismatch")
                    files.append({"name": name, "sha": sha, "md": raw.decode("utf-8")})
                res = ctx.post("/api/handbook/sync", headers=headers, data=json.dumps({"source": SOURCE, "files": files}, ensure_ascii=False).encode(), max_redirects=0)
                if not res.ok:
                    raise RuntimeError("collector write HTTP " + str(res.status))
                receipt = res.json()
                if receipt.get("state") != "synced" or receipt.get("processed") != len(files):
                    raise RuntimeError("unexpected sync receipt")
                print(json.dumps({"processed":receipt["processed"],"indexed":receipt["indexed"],"available":receipt["available"]}), flush=True)
            status = ctx.get("/api/handbook/status", max_redirects=0)
            if not status.ok:
                raise RuntimeError("public readback failed")
            print(json.dumps({"public_readback": status.json(), "source_count":len(upstream)}), flush=True)
            if status.json().get("available", 0) <= 0:
                raise RuntimeError("no public chapters after sync")
        finally:
            ctx.dispose()

if __name__ == "__main__":
    main(sys.argv[1])
