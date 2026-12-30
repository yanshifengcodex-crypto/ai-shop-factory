"""Anonymous isolated Worker practice smoke. No production writes or real feedback."""
import os
import subprocess
import time
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
# HTTP adapter is isolated temporary, using real worker/temporary SQLite and static assets.
port=18472
tmp=tempfile.TemporaryDirectory(prefix="waikuai-practice-")
env={"PATH":os.environ["PATH"],"HOME":tmp.name,"PORT":str(port),"SHOP_PASSWORD":"local-test-only-123456","SHOP_DB":str(Path(tmp.name)/"test.sqlite"),"SHOP_MARKET_SCAN":"off","SHOP_COLD_RESEARCH":"off","SHOP_COLD_START":"off","SHOP_CRON":"off"}
server=subprocess.Popen(["node",str(root/"domestic/server.mjs")],cwd=root,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
try:
    time.sleep(1)
    with sync_playwright() as p:
        browser=p.chromium.launch(**({"executable_path":os.environ["CHROMIUM"]} if os.getenv("CHROMIUM") else {}),args=["--no-sandbox"])
        ctx=browser.new_context(viewport={"width":390,"height":844},accept_downloads=True,permissions=["clipboard-read","clipboard-write"])
        page=ctx.new_page()
        page.goto(f"http://127.0.0.1:{port}/")
        entry=page.get_by_text("开始首单练习（无需注册）")
        assert entry.evaluate("n=>n.getBoundingClientRect().top<innerHeight")
        entry.click()
        assert page.url.endswith("/practice")
        assert page.locator("h1").inner_text()=="先做出一份能交付的成果"
        assert page.locator("textarea").count()==4
        assert "手工纸艺便签" in page.locator("#output").inner_text()
        page.locator("textarea").nth(0).fill("匿名自制小样")
        assert "匿名自制小样" in page.locator("#output").inner_text()
        page.locator("#save").click()
        page.reload()
        assert page.locator("textarea").nth(0).input_value()=="匿名自制小样"
        page.locator("#share").click()
        assert "匿名自制小样" not in page.locator("#share-preview").inner_text()
        assert page.evaluate("navigator.clipboard.readText()").endswith("/practice?route=copy")
        page.locator("#copy").click()
        assert "匿名自制小样" in page.evaluate("navigator.clipboard.readText()")
        with page.expect_download() as download:
            page.locator("#download").click()
        assert "匿名自制小样" in Path(download.value.path()).read_text()
        page.locator("#fit-time").select_option("15")
        page.locator("#fit-skill").select_option("poster")
        page.locator("#fit-buyer").select_option("poster")
        page.locator("#fit-recommend").click()
        assert "活动宣传单" in page.locator("#fit-result").inner_text()
        page.locator("#log-save").click()
        assert "已修改一份样品" in page.locator("#log-list").inner_text()
        page.reload()
        assert "已修改一份样品" in page.locator("#log-list").inner_text()
        for label,expected in [("活动宣传单","原创纸艺体验"),("办公交付验收单","三页活动介绍")]:
            page.get_by_role("button",name=label,exact=False).click()
            assert expected in page.locator("#output").inner_text()
        page.locator("textarea").nth(0).fill("")
        assert page.locator("#copy").is_disabled()
        assert page.locator("#download").is_disabled()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.on("dialog",lambda d:d.accept())
        page.locator("#reset").click()
        assert page.locator("#copy").is_enabled()
        page.locator("details summary").click()
        with page.expect_response(lambda r:r.url.endswith("/api/practice/feedback")) as response:
            page.locator("#complete").click()
        assert response.value.status==201
        assert page.locator("#feedback-state").inner_text()=="匿名反馈已收到，谢谢。"
        page.locator("#clear").click()
        assert page.evaluate("localStorage.getItem('waikuai-practice:v1')") is None
        page.goto(f"http://127.0.0.1:{port}/tools")
        page.get_by_text("游客直接体验：副业交付验收练习").click()
        assert page.url.endswith("/practice?route=check")
        assert "三页活动介绍" in page.locator("#output").inner_text()
        browser.close()
        print("Guest practice browser smoke PASS: 390px homepage CTA, three routes, local save/readback, copy/download, safe URL, required validation/reset/clear, tools entry")
finally:
    server.terminate()
    try:server.wait(timeout=5)
    except subprocess.TimeoutExpired:server.kill()
    tmp.cleanup()
