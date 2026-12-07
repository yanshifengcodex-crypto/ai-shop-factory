"""Local production-mode gate check; no mail, real accounts or provider calls."""
import os
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get("SHOP_TEST_BASE","http://127.0.0.1:18767")
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    health=page.request.get(BASE+"/health").json()
    assert health["auth_mode"]=="email-only"
    assert health["email_auth_configured"] is False
    assert health["registration_enabled"] is False
    page.goto(BASE+"/account")
    expect(page.locator("#accountReady")).to_contain_text("邮箱账号服务尚未开放")
    expect(page.locator("#legacyAuth")).to_be_hidden()
    expect(page.locator("#legacyAuthToggle")).to_be_hidden()
    expect(page.locator("#emailLogin")).to_be_visible()
    expect(page.locator("#emailLogin button[type=submit]")).to_be_disabled()
    page.locator('.v2-auth-tabs [data-email-view=register]').click()
    expect(page.locator("#emailRegister")).to_be_visible()
    expect(page.locator("#emailRegister button[type=submit]")).to_be_disabled()
    for action,data in [
        ("register",{"nickname":"Local fixture","agree":True}),
        ("login",{"access_key":"sf_"+"0"*64}),
        ("email-link-start",{}),
        ("email-link",{}),
    ]:
        assert page.request.post(BASE+"/api/customer/"+action,data=data,headers={"Origin":BASE}).status==403
    assert page.request.post(BASE+"/api/customer/email-login",data={"email":"fixture@example.invalid","password":"local-fixture-only"},headers={"Origin":BASE}).status==503
    page.goto(BASE+"/benefits")
    expect(page.locator("#benefitCards .benefit-card").first).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    browser.close()
print("PASS production-mode local gate: pure email UI, no legacy endpoints, unconfigured SMTP closed, public catalog browsable")
