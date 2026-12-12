"""Independent live guest/account acceptance; no test mail, real payment or customer mutation."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE='https://ai-shop-factory.yanshifengcodex.workers.dev'
DEST=Path('live-release-evidence')
DEST.mkdir(exist_ok=True)
report={'checks':[],'pages':[],'blocked':['Fresh email delivery / OTP and authenticated customer journeys require an authorized isolated mailbox.','Real checkout is not exercised.']}
def check(name,fn):
    try:
        detail=fn()
        report['checks'].append({'name':name,'state':'passed','detail':detail})
        print('PASS',name,detail or '',flush=True)
    except Exception as e:
        report['checks'].append({'name':name,'state':'failed','error':str(e)[:1000]})
        print('FAIL',name,str(e)[:300],flush=True)

with sync_playwright() as p:
    req=p.request.new_context(base_url=BASE,timeout=15000)
    browser=p.chromium.launch()
    def guards():
        for path in ['/api/customer/me','/api/customer/entries?product=sidebudget','/api/admin/benefits','/api/admin/content/queue']:
            assert req.get(path).status==401,path
        assert req.post('/api/research/catalog-refresh',data={}).status==401
        return 'private routes and catalog writes reject anonymous requests'
    check('anonymous access boundaries',guards)
    def provider():
        r=req.get('/api/customer/catalog')
        assert r.ok
        d=r.json()
        flags={k:d.get(k) for k in ('auth_mode','email_auth_ready','email_delete_ready','registration_open','checkout_configured')}
        assert flags['auth_mode']=='email' and flags['email_auth_ready'] is True and flags['registration_open'] is True
        report['provider_flags']=flags
        return flags
    check('live email provider configuration (not delivery)',provider)
    def guest_download():
        r=req.get('/api/customer/catalog')
        assert r.ok
        goods=r.json()['goods'];assert goods
        x=goods[0]
        for fmt in ('md','csv','zip','pdf'):
            r=req.post('/api/customer/goods-download',headers={'Origin':BASE},data={'id':x['id'],'version':x['version'],'format':fmt})
            assert r.status==401,(fmt,r.status)
        return 'four private file formats rejected'
    check('guest download permission',guest_download)
    routes=[('/account','#my'),('/favorites','#exploreStatus'),('/search','#exploreQuery'),('/resources','#goods'),('/tools','#toolSearch'),('/request','#demand'),('/benefits','#benefitStatus'),('/source-links','#handbookStatus'),('/insights','#learnLibrary'),('/','.intel-hero h1')]
    for width in (320,390,1440):
        for path,selector in routes:
            ctx=browser.new_context(viewport={'width':width,'height':844},locale='zh-CN')
            # This guest test must never send mail, write an account, claim or purchase.
            ctx.route('**/*',lambda r:r.continue_() if r.request.method in ('GET','HEAD','OPTIONS') else r.abort())
            page=ctx.new_page();errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)[:180]))
            def run():
                r=page.goto(BASE+path,wait_until='domcontentloaded',timeout=18000)
                assert r and r.ok
                expect(page.locator(selector)).to_be_visible(timeout=12000)
                if path in ('/account','/resources','/tools','/request','/'):
                    expect(page.locator('body')).to_have_attribute('data-catalog-state','ready',timeout=12000)
                if path=='/account':
                    expect(page.locator('#emailLogin')).to_be_visible()
                    expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled()
                    for view,form in [('register','emailRegister'),('login','emailLogin')]:
                        page.locator('.v2-auth-tabs [data-email-view="'+view+'"]').click()
                        expect(page.locator('#'+form)).to_be_visible()
                        expect(page.locator('#'+form+' button[type=submit]')).to_be_enabled()
                    page.locator('#emailLogin [data-email-view="recover"]').click()
                    expect(page.locator('#emailRecover')).to_be_visible()
                    expect(page.locator('#emailRecover button[type=submit]')).to_be_enabled()
                    page.locator('#emailRecover [data-email-view="reset"]').click()
                    expect(page.locator('#emailReset')).to_be_visible()
                    expect(page.locator('#emailReset input[name=code]')).to_have_attribute('maxlength','10')
                    page.locator('.v2-auth-tabs [data-email-view="login"]').click()
                    expect(page.locator('#emailLogin')).to_be_visible()
                    expect(page.locator('#emailVerify input[name=code]')).to_have_attribute('maxlength','10')
                elif path=='/favorites':
                    expect(page.locator('#exploreAccount')).to_contain_text('游客模式',timeout=12000)
                    expect(page.locator('#exploreStatus')).to_contain_text('还没有收藏',timeout=12000)
                    expect(page.locator('#exploreResults article')).to_have_count(0)
                elif path=='/search':
                    page.locator('#exploreQuery').fill('副业成本预算表')
                    expect(page.locator('#exploreResults')).to_contain_text('副业成本预算表',timeout=12000)
                elif path=='/benefits':
                    expect(page.locator('#benefitIdentity')).to_contain_text('访客模式',timeout=12000)
                    expect(page.locator('#benefitList .benefit-detail-link').first).to_be_visible(timeout=12000)
                elif path=='/source-links':
                    expect(page.locator('.handbook-card').first).to_be_visible(timeout=12000)
                    page.locator('.handbook-card .handbook-detail-button').first.click()
                    expect(page.locator('.handbook-markdown')).to_be_visible(timeout=12000)
                elif path=='/insights':
                    expect(page.locator('.learn-card').first).to_be_visible(timeout=12000)
                    page.locator('.learn-open').first.click()
                    expect(page.locator('#learnReader')).to_be_visible(timeout=12000)
                elif path=='/resources':
                    r=page.request.get(BASE+'/api/materials/detail/f0746a12-288f-4d37-a2d1-ace2769a6ced')
                    assert r.ok
                    expect(page.get_by_text(r.json()['kit']['title'],exact=True).first).to_be_visible(timeout=12000)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
                assert not errors,errors
                report['pages'].append({'path':path,'width':width,'state':'passed'})
                if width==390:page.screenshot(path=str(DEST/('guest-'+(path.strip('/') or 'home')+'.png')),timeout=8000)
            try:check('public '+str(width)+' '+path,run)
            finally:ctx.close()
    browser.close();req.dispose()
(DEST/'guest-account-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
passed=sum(c['state']=='passed' for c in report['checks'])
failed=len(report['checks'])-passed
print('GUEST ACCOUNT ACCEPTANCE',json.dumps({'passed':passed,'failed':failed,'pages':len(report['pages']),'blocked':report['blocked']},ensure_ascii=False),flush=True)
if failed:raise SystemExit(1)
