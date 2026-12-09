"""Ten independent, read-only production browser scenarios. Synthetic personas, not real people.
No production POST, no external navigation, no account, email, purchase or claim. Guest local storage only."""
import json
import time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

BASE='https://ai-shop-factory.yanshifengcodex.workers.dev'
DEST=Path('persona-public-evidence')
DEST.mkdir(exist_ok=True)
PERSONAS=[
 ('U01','零基础副业新人',390,'零成本',''),('U02','大学生',320,'学生','benefit'),
 ('U03','程序员',1440,'n8n',''),('U04','AI重度使用者',1440,'免费API',''),
 ('U05','自媒体创作者',390,'小红书',''),('U06','资深副业经营者',1440,'成本',''),
 ('U07','福利用户',390,'监控','benefit'),('U08','资料收藏用户',1440,'监控','goods'),
 ('U09','安全敏感用户',390,'隐私',''),('U10','高频回访用户',390,'复盘','editorial')]
def go(page,path):
    response=page.goto(BASE+path,wait_until='domcontentloaded',timeout=15000)
    assert response and response.ok, (path,response.status if response else None)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path

def loaded(page):
    expect(page.locator('#exploreAccount')).to_contain_text('游客模式',timeout=12000)
    expect(page.locator('#exploreStatus')).not_to_contain_text('正在连接目录',timeout=12000)

def search(page,query,kind,result):
    go(page,'/search');loaded(page)
    page.locator('#exploreType').select_option(kind)
    page.locator('#exploreQuery').fill(query)
    expect(page.locator('#exploreStatus')).not_to_contain_text('正在补查',timeout=12000)
    # Allow the existing debounced remote benefit search to settle, with no arbitrary external action.
    page.wait_for_timeout(900)
    expect(page.locator('#exploreStatus')).not_to_contain_text('正在补查',timeout=12000)
    status=page.locator('#exploreStatus').inner_text()
    count=page.locator('#exploreResults article').count()
    result['query_observation']={'keyword':query,'category':kind or 'all','matches':count,'status':status,'coverage':'matches-present' if count else 'no-matches-or-unavailable'}
    page.screenshot(path=str(DEST/(result['id']+'-search.png')),timeout=8000)

def benefit(page):
    go(page,'/benefits')
    expect(page.locator('#benefitIdentity')).to_contain_text('访客模式',timeout=12000)
    card=page.locator('#benefitList article').first
    expect(card).to_be_visible(timeout=12000)
    expect(card).to_contain_text('领取条件：')
    expect(card).to_contain_text('最近核实：')
    expect(card).to_contain_text('有效期：')
    expect(card.get_by_role('link',name='官方说明')).to_be_visible()
    assert (card.get_by_role('link',name='官方说明').get_attribute('href') or '').startswith('https://')
    assert (card.get_by_role('link',name='前往领取').get_attribute('href') or '').startswith('/benefits/go/')
    assert card.get_by_role('button',name='我已领取（自行标记）').count()==0

def guide(page,claim=False):
    go(page,'/resources')
    expect(page.locator('body')).to_have_attribute('data-catalog-state','ready',timeout=12000)
    card=page.locator('#goodsCards .card').first
    expect(card).to_be_visible(timeout=12000)
    gid=card.get_attribute('data-kit')
    card.get_by_role('link',name='免费阅读完整指南').click(timeout=10000)
    expect(page.get_by_role('heading',name='完整实操指南')).to_be_visible()
    assert page.locator('.sf-product-section').count()>=4
    assert page.locator('.sf-product-limits tbody tr').count()>=4
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if claim:
        page.get_by_role('link',name='领取可保存的资料包').click()
        expect(page.locator('#goodsCards .card')).to_have_count(1)
        assert page.locator('#goodsCards .card').first.get_attribute('data-kit')==gid
        page.locator('#goodsCards .card').first.get_by_role('button',name='免费领取').click()
        expect(page.locator('#my')).to_be_visible()
        expect(page.locator('#notice')).to_contain_text('继续领取资料')
        assert page.evaluate("new URL(location.href).searchParams.get('kit')")==gid
        page.reload(wait_until='domcontentloaded')
        expect(page.locator('#accountBadge')).to_have_text('游客')

def editorial(page,save=False):
    go(page,'/insights')
    expect(page.locator('#intelStorage')).to_contain_text('游客收藏',timeout=12000)
    expect(page.locator('#editorialFeedStatus')).not_to_contain_text('正在读取',timeout=12000)
    page.locator('#intelSort').select_option('latest')
    card=page.locator('.intel-card[id^=edition-]').first
    expect(card).to_be_visible(timeout=12000)
    card.locator('summary').click()
    expect(card).to_contain_text('可以怎么验证')
    expect(card).to_contain_text('风险与证据边界')
    if save:
        b=card.locator('[data-save]')
        expect(b).to_have_attribute('aria-pressed','false')
        b.click()
        expect(b).to_have_attribute('aria-pressed','true')
        page.reload(wait_until='domcontentloaded')
        expect(b).to_have_attribute('aria-pressed','true',timeout=12000)
        go(page,'/favorites');loaded(page)
        expect(page.locator('#exploreResults article')).to_have_count(1)
        page.locator('#exploreResults').get_by_role('button',name='取消收藏').click()
        expect(page.locator('#exploreResults article')).to_have_count(0)

def run_case(browser,req,item):
    uid,label,width,query,kind=item
    result={'id':uid,'persona':label,'width':width,'checks':[], 'score':None,
            'account_status':'blocked: controlled email/OTP not provided','real_person':False}
    start=time.monotonic()
    ctx=browser.new_context(viewport={'width':width,'height':844},locale='zh-CN')
    ctx.route('**/*',lambda r:r.continue_() if r.request.method in ('GET','HEAD','OPTIONS') and urlparse(r.request.url).netloc==urlparse(BASE).netloc else r.abort())
    page=ctx.new_page();page.set_default_timeout(9000)
    def check(name,action):
        try:
            action();result['checks'].append({'name':name,'state':'passed'})
        except Exception as exc:
            result['checks'].append({'name':name,'state':'failed','error_type':type(exc).__name__,'detail':str(exc)[:350]})
    def home():
        go(page,'/')
        expect(page.locator('.intel-hero h1')).to_be_visible()
        expect(page.locator('#task-start')).to_be_visible()
        expect(page.locator('.sf-home-quicklinks a')).to_have_count(4)
    try:
        check('first visit and task navigation',home)
        check('independent intent search',lambda:search(page,query,kind,result))
        if uid in ('U02','U07'):check('benefit conditions and official destination (no click)',lambda:benefit(page))
        elif uid in ('U03','U05','U08'):check('complete public guide and action table'+(' plus guest claim handoff' if uid=='U08' else ''),lambda:guide(page,uid=='U08'))
        elif uid in ('U01','U04','U06','U10'):check('editorial evidence and risk'+(' plus local favorite persistence' if uid=='U10' else ''),lambda:editorial(page,uid=='U10'))
        else:
            def privacy():
                go(page,'/account')
                expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled()
                for path in ('/api/customer/me','/api/admin/goods','/api/customer/entries?product=sidebudget'):
                    assert req.get(path).status==401,path
            check('account form and unauthenticated private boundary',privacy)
        check('empty search feedback',lambda:empty_search(page))
        page.screenshot(path=str(DEST/(uid+'-final.png')),timeout=8000)
    finally:
        result['elapsed_seconds']=round(time.monotonic()-start,2);ctx.close()
    result['guest_checks_passed']=all(c['state']=='passed' for c in result['checks'])
    print('PERSONA',json.dumps(result,ensure_ascii=False),flush=True)
    return result

def empty_search(page):
    go(page,'/search');loaded(page)
    page.locator('#exploreType').select_option('tool')
    page.locator('#exploreQuery').fill('SIDEDO_NO_MATCH_8B31')
    expect(page.locator('#exploreResults article')).to_have_count(0)
    expect(page.locator('#exploreStatus')).to_contain_text('暂无匹配')
    expect(page.locator('#exploreDemandLink')).to_be_visible()
    page.locator('#exploreDemandLink').click()
    expect(page.locator('#request [name=topic]')).to_have_value('SIDEDO_NO_MATCH_8B31')
    expect(page.locator('#requestCount')).to_contain_text('19 / 80')
    assert page.evaluate("sessionStorage.getItem('sf-demand-prefill')===null")
    # Stop before submit; no production request or account is created.
    go(page,'/favorites');loaded(page)
    expect(page.locator('#exploreDemandLink')).not_to_be_visible()

with sync_playwright() as p:
    req=p.request.new_context(base_url=BASE,timeout=12000)
    h=req.get('/health');assert h.ok
    health=h.json()
    browser=p.chromium.launch()
    try:
        results=[run_case(browser,req,item) for item in PERSONAS]
    finally:
        browser.close();req.dispose()
    evidence={'release':health.get('ui_release'),'scope':'synthetic independent public guest journeys only; scores and authenticated tasks unverified','results':results}
    (DEST/'personas.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2),encoding='utf-8')
    passed=sum(x['guest_checks_passed'] for x in results)
    print('GUEST PERSONA COVERAGE',len(results), 'guest suites passed',passed,'full authenticated personas verified',0,flush=True)
    assert passed==len(PERSONAS), 'one or more guest checks failed; see evidence'
