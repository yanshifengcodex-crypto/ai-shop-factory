"""Read-only public-domain acceptance of published independent research.
No votes, logins, purchases or writes; do not count test visits as feedback."""
import hashlib
import json
import re
from urllib.parse import urlencode
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "https://aiwaik.cn"
ID = "opp-caption-qa-delivery"
ROOT = Path("docs/ops-agent/experience-drafts")
OUT = Path("live-release-evidence")
OUT.mkdir(exist_ok=True)
report = {"state":"unverified","origin":BASE,"id":ID,"checks":{},"votes_submitted":0}
try:
    with sync_playwright() as p:
        api=p.request.new_context(base_url=BASE, timeout=20000)
        def get(path):
            r=api.get(path,max_redirects=0)
            assert r.ok, "public HTTP "+str(r.status)
            return r
        h=get("/health").json()
        report["transport_revision"]=h.get("publication_transport_revision")
        report["feedback_revision"]=h.get("opportunity_feedback_revision")
        page_data=get("/api/experience/public?id="+ID).json()["experience"]
        assert page_data and page_data["schema_version"]==3
        v=page_data["editorial_version"]
        assert type(v) is int and 1<=v<=1000
        archive=json.loads((ROOT/f"{ID}-v{v}.json").read_text(encoding="utf-8"))
        assert archive["source_id"]==ID and all(page_data[k]==archive[k] for k in ("title","editorial_version","markdown"))
        expected={x["asset_sha"] for x in archive.get("images",[])}
        assert expected=={x["asset_sha"] for x in page_data.get("images",[])}
        for sha in expected:
            assert re.fullmatch(r"[a-f0-9]{64}",sha)
            r=get(f"/api/experience/image/{ID}/{v}/{sha}")
            assert hashlib.sha256(r.body()).hexdigest()==sha
        report["version"]=v
        report["checks"]["exact_markdown_and_images"]=True
        # Current catalog membership, not merely a guessed deep link.
        offset=0
        found=False
        # Search the whole current published corpus; fixed batches now exceed
        # the old 200-record enumeration cap. Exact title remains mandatory.
        for _ in range(10):
            data=get("/api/opportunities?"+urlencode({"q":page_data["title"],"offset":offset,"limit":40})).json()
            if any(x["id"]==ID and x["editorial_version"]==v and x["title"]==page_data["title"] for x in data["items"]):
                found=True
                break
            next_offset=data.get("next_offset")
            if next_offset is None:break
            assert type(next_offset) is int and next_offset>offset
            offset=next_offset
        assert found
        report["checks"]["catalog_membership"]=True
        feedback=get("/api/opportunities/feedback?id="+ID).json()
        assert feedback["version"]==v and feedback["window_days"]==30
        assert feedback["unique_people"] is None and feedback["reading_completion"] is None and feedback["downloads"] is None
        if feedback["responses"]<10:
            assert feedback["state"]=="insufficient-sample" and feedback["counts"] is None
        else:
            assert feedback["state"]=="sample-available"
            assert sum(feedback["counts"].values())==feedback["responses"]
        report["feedback"]={k:feedback[k] for k in ("version","window_days","responses","state","counts","scope")}
        report["checks"]["feedback_readonly"]=True
        browser=p.chromium.launch()
        for width,height in ((390,844),(1280,900)):
            ctx=browser.new_context(viewport={"width":width,"height":height})
            page=ctx.new_page()
            # Block any attempted writes from this test context.
            page.route("**/*",lambda route:route.continue_() if route.request.method in ("GET","HEAD") else route.abort())
            page.goto(BASE+"/research?id="+ID,wait_until="domcontentloaded")
            expect(page.locator("#researchReader h1")).to_have_text(archive["title"],timeout=20000)
            expect(page.locator(".wk-feedback-options button")).to_have_count(3)
            assert page.locator("#researchReader").inner_text().find("实际实验")>=0 or len(page.locator("#researchReader").inner_text())>=600
            imgs=page.locator("#researchReader img")
            assert imgs.count()>=len(expected)
            for image in imgs.all():
                image.scroll_into_view_if_needed()
                expect(image).to_be_visible()
                image.evaluate("(img)=>img.decode()")
                assert image.evaluate("(img)=>img.naturalWidth>0")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),"page overflows"
            report["checks"][f"reader_{width}px"]=True
            ctx.close()
        browser.close()
        api.dispose()
    report["state"]="public-reader-verified"
except Exception as e:
    report["error_type"]=type(e).__name__
finally:
    (OUT/"opportunity-reader.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False),flush=True)
raise SystemExit(0 if report["state"]=="public-reader-verified" else 1)
