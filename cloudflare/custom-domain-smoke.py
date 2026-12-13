"""Read-only independent public hostname verification. No credentials or account mutation."""
import json
import socket
import ssl
import urllib.request
from pathlib import Path

NEW = "aiwaik.cn"
OLD = "ai-shop-factory.yanshifengcodex.workers.dev"
DEST = Path("live-release-evidence")
DEST.mkdir(exist_ok=True)

def get(host, path):
    req = urllib.request.Request("https://" + host + path, headers={"User-Agent": "WAIKUAI-domain-acceptance/1"})
    with urllib.request.urlopen(req, timeout=12, context=ssl.create_default_context()) as res:
        assert res.status == 200, (host, path, res.status)
        assert res.geturl().startswith("https://" + host + "/"), (host, path, "unexpected redirect")
        return res.read(2_000_000)

report = {"hostname": NEW, "checks": {}}
try:
    report["addresses"] = sorted({a[4][0] for a in socket.getaddrinfo(NEW, 443, type=socket.SOCK_STREAM)})
    assert report["addresses"]
    health = json.loads(get(NEW, "/health"))
    old = json.loads(get(OLD, "/health"))
    for field in ("edition", "revision", "ui_release", "email_acceptance_revision"):
        assert health.get(field) == old.get(field) and health.get(field), field
    assert health.get("db_bound") and health.get("assets_bound")
    report["checks"]["health_tls_and_version"] = True
    report["release"] = health["ui_release"]
    for path in ("/", "/account", "/source-links", "/benefits", "/insights", "/resources"):
        body = get(NEW, path).decode("utf-8")
        assert "外快" in body, path
        report["checks"][path] = True
    for path in ("/api/collection/status",):
        a = json.loads(get(NEW, path))
        b = json.loads(get(OLD, path))
        assert a.get("collection_mode") == "chatgpt-only"
        assert a.get("revision") == b.get("revision")
        assert a.get("targets") == b.get("targets"), "collection state differs"
        report["checks"][path] = True
    report["state"] = "passed"
except Exception as e:
    report["state"] = "failed"
    report["error"] = str(e)[:500]
finally:
    (DEST / "custom-domain-receipt.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False), flush=True)
raise SystemExit(0 if report["state"] == "passed" else 1)
