"""Read-only independent public hostname verification. No credentials or account mutation."""
import hashlib
import json
import re
import socket
import ssl
import time
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET
from pathlib import Path

NEW = "aiwaik.cn"
OLD = "ai-shop-factory.yanshifengcodex.workers.dev"
DEST = Path("live-release-evidence")
DEST.mkdir(exist_ok=True)
EXPECTED_RELEASE = re.search(r"ui_release:\s*\x27([^\x27]+)\x27", Path(__file__).with_name("worker.mjs").read_text(encoding="utf-8")).group(1)

PUBLIC_DIR = Path(__file__).with_name("public")
FRONTEND_REVISION = re.search(r"design-v8\.css\?v=8\.6&amp;editorial=([\d.]+)", (PUBLIC_DIR / "store.html").read_text(encoding="utf-8")).group(1)
FRONTEND_CSS_SHA = hashlib.sha256((PUBLIC_DIR / "design-v8.css").read_bytes()).hexdigest()


def get(host, path):
    req = urllib.request.Request("https://" + host + path, headers={"User-Agent": "WAIKUAI-domain-acceptance/1"})
    with urllib.request.urlopen(req, timeout=12, context=ssl.create_default_context()) as res:
        assert res.status == 200, (host, path, res.status)
        assert res.geturl().startswith("https://" + host + "/"), (host, path, "unexpected redirect")
        return res.read(2_000_000)

report = {"hostname": NEW, "checks": {}, "frontend": {"expected_revision": FRONTEND_REVISION, "expected_css_sha256": FRONTEND_CSS_SHA, "hosts": {}}}

def verify_frontend():
    # The Worker health API is a compatibility contract and can remain unchanged
    # across visual releases. Independently verify the exact HTML/CSS served.
    for attempt in range(18):
        for host in (NEW, OLD):
            observed = {}
            report["frontend"]["hosts"][host] = observed
            try:
                for path in ("/", "/research", "/source-links", "/benefits", "/insights", "/resources", "/account", "/search", "/favorites"):
                    html = get(host, path).decode("utf-8")
                    match = re.search(r"design-v8\.css\?v=8\.6&amp;editorial=([\d.]+)", html)
                    observed[path] = match.group(1) if match else "missing"
                    if observed[path] != FRONTEND_REVISION:
                        raise AssertionError((path, observed[path], FRONTEND_REVISION))
                css = get(host, "/design-v8.css?v=8.6&editorial=" + FRONTEND_REVISION)
                observed["css_sha256"] = hashlib.sha256(css).hexdigest()
                observed["matched"] = all(observed[path] == FRONTEND_REVISION for path in ("/", "/research", "/source-links", "/benefits", "/insights", "/resources", "/account", "/search", "/favorites")) and observed["css_sha256"] == FRONTEND_CSS_SHA
            except Exception as exc:
                observed["matched"] = False
                observed["error"] = str(exc)[:250]
        if all(x.get("matched") for x in report["frontend"]["hosts"].values()):
            report["checks"]["frontend_revision_and_css_both_hosts"] = True
            return
        if attempt < 17:
            time.sleep(5)
    report["checks"]["frontend_revision_and_css_both_hosts"] = False
    raise AssertionError("Frontend version not active on both hosts; inspect frontend.hosts for per-route revision and CSS digest")

try:
    report["addresses"] = sorted({a[4][0] for a in socket.getaddrinfo(NEW, 443, type=socket.SOCK_STREAM)})
    assert report["addresses"]
    # Git integration deploys independently of the smoke workflow.
    # Require the new production revision on both hosts before testing it.
    for attempt in range(18):
        try:
            health = json.loads(get(NEW, "/health"))
            old = json.loads(get(OLD, "/health"))
            assert health.get("site_domain_revision") == old.get("site_domain_revision") == 2
            assert health.get("ui_release") == old.get("ui_release") == EXPECTED_RELEASE
            assert health.get("agent_credentials_revision") == old.get("agent_credentials_revision") == 1, "agent authorization deployment not current"
            assert health.get("agent_pairing_revision") == old.get("agent_pairing_revision") == 1, "agent pairing deployment not current"
            break
        except Exception:
            if attempt == 17:
                raise
            time.sleep(5)
    for field in ("edition", "revision", "ui_release", "email_acceptance_revision"):
        assert health.get(field) == old.get(field) and health.get(field), field
    assert health.get("db_bound") and health.get("assets_bound")
    report["checks"]["health_tls_and_version"] = True
    report["release"] = health["ui_release"]
    report["agent_credentials_revision"] = health["agent_credentials_revision"]
    report["agent_pairing_revision"] = health["agent_pairing_revision"]
    for host in (NEW, OLD):
        page = get(host, "/admin/agent-credentials").decode("utf-8")
        assert "登录经营工作台" in page and 'id="agentToken"' not in page, (host, "private authorization page must require login")
        try:
            get(host, "/api/admin/agent-credentials")
            raise AssertionError((host, "anonymous credentials list unexpectedly accessible"))
        except urllib.error.HTTPError as exc:
            assert exc.code == 401, (host, exc.code)
    report["checks"]["agent_authorization_anonymous_boundary"] = True
    for path in ("/", "/account", "/source-links", "/benefits", "/insights", "/resources"):
        body = get(NEW, path).decode("utf-8")
        assert "外快" in body, path
        report["checks"][path] = True
    verify_frontend()
    # Read the exact newly deployed visual assets, not just a successful health endpoint.
    if EXPECTED_RELEASE.startswith("v8-"):
        for host in (NEW, OLD):
            for path in ("/", "/account", "/resources", "/tools", "/orders", "/request", "/source-links", "/benefits", "/insights", "/search", "/favorites"):
                html = get(host, path).decode("utf-8")
                assert "/v8-core.css?v=8.6" in html and "/design-v8.css?v=8.6" in html, (host, path, "V8 stylesheet missing")
                assert not re.search(r'href="/(?:design-v1|design-v4|store|insights)\.css(?:\?|")', html), (host, path, "legacy CSS")
            home = get(host, "/").decode("utf-8")
            assert "/waikuai-v8-art.svg" in home and "用 AI 做副业，从交付开始" in home and 'id="homeResearchCards"' in home, (host, "V8 home")
            assert b"--wk-paper" in get(host, "/v8-core.css"), (host, "V8 core")
            assert b"sf-duoyu-hero" in get(host, "/design-v8.css"), (host, "V8 discovery")
            assert b"<svg" in get(host, "/waikuai-v8-art.svg"), (host, "V8 art")
            research = get(host, "/research").decode("utf-8")
            assert "/research.css?v=20261230r16" in research and "/research.js?v=20261230r16" in research and ("editorial=" + FRONTEND_REVISION) in research and 'id="researchProgress"' in research and "/handbook.css" not in research, (host, "V8 research")
        report["checks"]["v8_public_html_and_assets_both_hosts"] = True
        for host in (NEW, OLD):
            for asset in ("design-v1.css","design-v4.css","store.css","desk-illustration.svg","approved-hero.webp","approved-ops-hero.webp","approved-thumbs.webp","v4-book.webp","v4-brand.webp","v4-hero.webp","v4-video.webp","v4-workflow.webp","waikuai-art-crop.webp","waikuai-hero.svg","awesome.js","awesome.css"):
                url = "https://" + host + "/" + asset
                try:
                    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":"WAIKUAI-domain-acceptance/1"}), timeout=12) as res:
                        raise AssertionError((host, asset, "retired resource unexpectedly served", res.status))
                except urllib.error.HTTPError as exc:
                    assert exc.code == 404 and exc.geturl() == url, (host, asset, exc.code, exc.geturl())
        report["checks"]["retired_visual_assets_404_both_hosts"] = True
    # Both publicly reachable hosts must advertise one canonical origin.
    for host in (NEW, OLD):
        for path in ("/", "/source-links", "/benefits", "/insights", "/resources", "/tools"):
            body = get(host, path).decode("utf-8")
            assert '<link rel="canonical" href="https://' + NEW + path + '">' in body, (host, path, "canonical")
        private = get(host, "/account").decode("utf-8")
        assert '<meta name="robots" content="noindex,follow">' in private, host
        article = get(host, "/insights?article=edition-abc-123&ref=tracking").decode("utf-8")
        assert '<link rel="canonical" href="https://' + NEW + '/insights?article=edition-abc-123">' in article, host
        handbook = get(host, "/source-links?article=ch0448.md&ref=tracking").decode("utf-8")
        assert '<link rel="canonical" href="https://' + NEW + '/source-links?article=ch0448.md">' in handbook, host
        robots = get(host, "/robots.txt").decode("utf-8")
        assert "Sitemap: https://" + NEW + "/sitemap.xml" in robots, host
        assert "Disallow: /api/" in robots and "Disallow: /admin" in robots, host
        urls = {el.text for el in ET.fromstring(get(host, "/sitemap.xml")).iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
        assert {"https://" + NEW + path for path in ("/", "/source-links", "/benefits", "/insights", "/resources", "/tools")} <= urls, host
        assert all(u and u.startswith("https://" + NEW + "/") for u in urls), host
    report["checks"]["canonical_robots_sitemap_both_hosts"] = True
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
