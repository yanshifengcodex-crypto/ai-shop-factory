"""Ten independent, read-only production browser scenarios. Synthetic personas, not real people.
No production POST, no external navigation, no account, email, purchase or claim. Guest local storage only."""
import json
import re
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
    expect(page.locator('#exploreStatus')).not_to_contain_text(re.compile(r'正在补查|正在搜索'),timeout=30000)
    status=page.locator('#exploreStatus').inner_text()
    count=page.locator('#exploreResults article').count()
    result['query_observation']={'keyword':query,'category':kind or 'all','matches':count,'status':status,'coverage':'matches-present' if count else 'no-matches-or-unavailable'}
    result['query_observation']['titles']=page.locator('#exploreResults article h2').all_text_contents()[:10]
    result['query_observation']['related_titles']=page.locator('#exploreRelatedList a').all_text_contents() if page.locator('#exploreRelated').is_visible() else []
    result['copy']['search_status']=status
    page.screenshot(path=str(DEST/(result['id']+'-search.png')),timeout=8000)

def benefit(page):
    go(page,'/benefits')
    expect(page.locator('#benefitIdentity')).to_contain_text('访客模式',timeout=12000)
    card=page.locator('#benefitList article').first
    expect(card).to_be_visible(timeout=12000)
    expect(page.locator('h1')).to_contain_text('免费领')
    title=card.locator('h2').inner_text()
    card.locator('.benefit-detail-link').click()
    card=page.locator('#benefitList article').first
    expect(card.locator('h2')).to_have_text(title)
    expect(card).to_contain_text('领取条件：')
    expect(card).to_contain_text(re.compile(r'来源时间：|最近核实：'))
    assert '（北京时间）' in card.locator('small').filter(has_text=re.compile(r'来源时间：|最近核实：')).inner_text()
    expect(card).to_contain_text('有效期：')
    source=card.get_by_role('link',name=re.compile(r'原始来源（供核对）|官方说明'))
    expect(source).to_be_visible()
    assert (source.get_attribute('href') or '').startswith('https://')
    claim=card.get_by_role('link',name=re.compile(r'^打开领取链接$|^前往领取(?:（推广）)?$|^查看原始信息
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
        expect(page.locator('#guestResume')).to_be_visible()
        expect(page.locator('#guestResumeLink')).to_have_attribute('href','/resources?kit='+gid)
        page.locator('#guestResumeLink').click()
        expect(page.locator('#goodsCards .card')).to_have_count(1,timeout=12000)
        assert page.locator('#goodsCards .card').first.get_attribute('data-kit')==gid
        page.locator('#goodsCards .card').first.get_by_role('link',name='免费阅读完整指南').click()
        expect(page.get_by_role('heading',name='完整实操指南')).to_be_visible()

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
        expect(page.locator('#exploreStatus')).to_have_text('还没有收藏。')
        page.locator('#exploreQuery').fill('NO_SAVED_MATCH')
        expect(page.locator('#exploreStatus')).to_contain_text('收藏中暂无符合筛选条件')

def benefit_revisit(page):
    go(page,'/benefits')
    expect(page.locator('#benefitIdentity')).to_contain_text('访客模式',timeout=12000)
    card=page.locator('#benefitList article').first
    expect(card).to_be_visible(timeout=12000)
    title=card.locator('h2').inner_text()
    card.get_by_role('button',name='收藏',exact=True).click()
    expect(card.get_by_role('button',name='取消收藏')).to_be_visible()
    page.reload(wait_until='domcontentloaded')
    expect(card.get_by_role('button',name='取消收藏')).to_be_visible(timeout=12000)
    # Force clipboard rejection without sending data anywhere; verify local share fallback.
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('blocked test'))}})")
    card.get_by_role('button',name='分享').click()
    expect(page.locator('#benefitShare')).to_be_visible()
    href=page.locator('#benefitShare input').input_value()
    parsed=urlparse(href)
    assert parsed.netloc==urlparse(BASE).netloc and parsed.path=='/benefits' and parsed.query.startswith('item=')
    go(page,parsed.path+'?'+parsed.query)
    expect(page.locator('#benefitList article')).to_have_count(1,timeout=12000)
    expect(page.locator('#benefitList article h2')).to_have_text(title)
    page.locator('#benefitList article').get_by_role('button',name='取消收藏').click()
    go(page,'/benefits')
    page.locator('#benefitSearch').fill('SIDEDO_BENEFIT_NO_MATCH')
    expect(page.locator('#benefitClearFilters')).to_be_visible(timeout=12000)
    page.locator('#benefitClearFilters').click()
    expect(page.locator('#benefitList article').first).to_be_visible(timeout=12000)

def registration_form(page):
    # Browser-only validation; all POSTs remain blocked by context. No real mailbox, no provider interaction.
    go(page,'/account')
    expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled(timeout=12000)
    page.locator('.v2-auth-tabs [data-email-view=register]').click()
    form=page.locator('#emailRegister')
    expect(form).to_be_visible()
    expect(form.locator('a[href="/#privacy"]')).to_be_visible()
    form.locator('[name=nickname]').fill('验收占位')
    form.locator('[name=email]').fill('persona-test@example.invalid')
    form.locator('[name=password]').fill('synthetic-check-123')
    form.locator('[name=confirm_password]').fill('synthetic-check-456')
    expect(form.locator('[name=agree]')).not_to_be_checked()
    form.locator('[name=agree]').check()
    form.locator('button[type=submit]').click()
    expect(page.locator('#emailAuthMessage')).to_contain_text('两次输入的密码不一致')
    expect(form.locator('[name=confirm_password]')).to_be_focused()
    form.locator('[data-password-toggle]').click()
    expect(form.locator('[name=password]')).to_have_attribute('type','text')
    page.locator('.v2-auth-tabs [data-email-view=login]').click()
    expect(page.locator('#emailLogin [name=email]')).to_have_value('persona-test@example.invalid')
    expect(form.locator('[name=password]')).to_have_value('')
    expect(form.locator('[name=password]')).to_have_attribute('type','password')
    page.locator('#emailLogin [data-email-view=verify]').click()
    expect(page.locator('#emailVerify')).to_contain_text('6–10 位')
    code=page.locator('#emailVerify [name=code]')
    for value,valid in [('12345',False),('12a456',False),('123456',True),('1234567890',True)]:
        code.fill(value)
        assert code.evaluate('(e)=>e.checkValidity()')==valid
    code.clear()
    page.locator('#emailVerify [data-email-view=login]').click()
    page.locator('#emailLogin [data-email-view=recover]').click()
    expect(page.locator('#emailRecover [name=email]')).to_have_value('persona-test@example.invalid')
    # Stop before any valid submit. No OTP requested.

def matched_destination(page,result):
    # A returned result is not automatically a fulfilled goal.
    q=result['query_observation']
    if not q['matches']:
        result['intent_outcome']='no-match'
        if result['id']=='U01':
            expect(page.locator('#exploreRelated')).to_be_visible()
            expect(page.locator('#exploreRelatedList a')).to_have_count(2)
            expect(page.locator('#exploreRelated')).to_contain_text('不计入上方匹配数量')
            page.locator('#exploreRelatedList a').first.click()
            expect(page.locator('#intel-1')).to_be_visible()
            result['intent_outcome']='no-match; conditional related reading reached'
        return
    go(page,'/search');loaded(page)
    page.locator('#exploreType').select_option('' if q['category']=='all' else q['category'])
    page.locator('#exploreQuery').fill(q['keyword'])
    expect(page.locator('#exploreStatus')).not_to_contain_text(re.compile(r'正在补查|正在搜索'),timeout=30000)
    card=page.locator('#exploreResults article').first
    expect(card).to_be_visible(timeout=12000)
    title=card.locator('h2').inner_text()
    link=card.get_by_role('link',name='查看详情 →')
    href=link.get_attribute('href')
    assert href.startswith('/') and not href.startswith('//')
    link.click();page.wait_for_load_state('domcontentloaded')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Check returned title is actually present at the linked destination, not only HTTP 200.
    expect(page.locator('main').get_by_text(title,exact=True).filter(visible=True).first).to_be_visible(timeout=12000)
    result['intent_outcome']='result-detail-reached; relevance not independently proven'
    result['matched_detail']={'title':title,'href':href,'destination':urlparse(page.url).path}
    page.screenshot(path=str(DEST/(result['id']+'-matched-detail.png')),timeout=8000)

def run_case(browser,req,item):
    uid,label,width,query,kind=item
    result={'id':uid,'persona':label,'width':width,'checks':[], 'score':None,
            'account_status':'blocked: controlled email/OTP not provided','real_person':False,'copy':{},'navigation':[],'errors':[]}
    start=time.monotonic()
    ctx=browser.new_context(viewport={'width':width,'height':844},locale='zh-CN',timezone_id='America/Los_Angeles' if uid=='U07' else 'Asia/Shanghai')
    ctx.route('**/*',lambda r:r.continue_() if r.request.method in ('GET','HEAD','OPTIONS') and urlparse(r.request.url).netloc==urlparse(BASE).netloc else r.abort())
    page=ctx.new_page();page.set_default_timeout(9000)
    page.on('pageerror',lambda e:result['errors'].append(str(e)[:180]))
    def check(name,action):
        try:
            action();result['checks'].append({'name':name,'state':'passed'})
        except Exception as exc:
            result['checks'].append({'name':name,'state':'failed','error_type':type(exc).__name__,'detail':str(exc)[:350]})
    def home():
        go(page,'/')
        expect(page.locator('.intel-hero h1')).to_be_visible()
        expect(page.locator('#task-start')).to_be_visible()
        expect(page.locator('.sf-home-quicklinks a')).to_have_count(3)
        expect(page.locator('.intel-hero h1')).to_have_text(re.compile(r'发现机会，\s*做出自己的外快'))
        expect(page.locator('.sf-clean-nav nav a')).to_have_text(['发现','副业库','免费领','学点啥','资料库'])
        result['copy']['home_heading']=page.locator('.intel-hero h1').inner_text()
        result['copy']['hero']=page.locator('.intel-hero').inner_text()[:600]
        result['copy']['quicklinks']=page.locator('.sf-home-quicklinks a').all_text_contents()
        result['copy']['navigation']=page.locator('.sf-clean-nav nav a').all_text_contents()
        page.screenshot(path=str(DEST/(uid+'-home.png')),timeout=8000)
    try:
        check('first visit and task navigation',home)
        def actual_navigation():
            go(page,'/')
            # Follow an actual visible task shortcut, then browser back, rather than only navigating by URL.
            target_path={'U01':'/source-links','U02':'/benefits','U03':'/insights?category=guide','U04':'/source-links','U05':'/insights?category=guide','U06':'/resources','U07':'/benefits','U08':'/resources','U09':'/account','U10':'/source-links'}[uid]
            link=page.locator('.sf-home-quicklinks a[href="'+target_path+'"], .sf-clean-nav a[href="'+target_path+'"]').filter(visible=True).first
            label=link.inner_text();target=link.get_attribute('href')
            link.click();page.wait_for_load_state('domcontentloaded')
            result['navigation'].append({'label':label,'href':target,'landed':urlparse(page.url).path,'title':page.title()})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.go_back(wait_until='domcontentloaded')
            expect(page.locator('.intel-hero h1')).to_be_visible()
        check('actual shortcut navigation and browser back',actual_navigation)
        check('independent intent search',lambda:search(page,query,kind,result))
        check('matched result opens its actual detail (or record no match)',lambda:matched_destination(page,result))
        if uid in ('U02','U07'):check('benefit conditions and official destination (no click)',lambda:benefit(page))
        elif uid in ('U03','U05','U08'):check('complete public guide and action table'+(' plus guest claim handoff' if uid=='U08' else ''),lambda:guide(page,uid=='U08'))
        elif uid in ('U01','U04','U06','U10'):check('editorial evidence and risk'+(' plus local favorite persistence' if uid=='U10' else ''),lambda:editorial(page,uid=='U10'))
        else:
            def privacy():
                go(page,'/search');loaded(page)
                page.locator('#exploreQuery').fill('隐私')
                expect(page.locator('#explorePolicyHelp')).to_be_visible()
                page.locator('#explorePolicyHelp').get_by_role('link',name='数据与使用说明 →').click()
                expect(page.locator('#privacy')).to_be_visible()
                go(page,'/account')
                expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled()
                for path in ('/api/customer/me','/api/admin/goods','/api/customer/entries?product=sidebudget'):
                    assert req.get(path).status==401,path
            check('account form and unauthenticated private boundary',privacy)
        result['copy']['primary_task_screen']=page.locator('main').inner_text()[:1800]
        page.screenshot(path=str(DEST/(uid+'-task.png')),timeout=8000)
        check('empty search feedback and explicit demand handoff',lambda:empty_search(page))
        check('catalog network failure and retry',lambda:failure_recovery(page))
        check('keyboard focus and accessible search label',lambda:keyboard_search(page))
        if uid in ('U02','U07'):check('benefit save, refresh, share fallback, deep link and filter recovery',lambda:benefit_revisit(page))
        if uid in ('U01','U08','U09'):check('registration validation, password visibility, verification format and recovery (no email)',lambda:registration_form(page))
        page.screenshot(path=str(DEST/(uid+'-final.png')),timeout=8000)
    finally:
        result['elapsed_seconds']=round(time.monotonic()-start,2);ctx.close()
    result['guest_checks_passed']=all(c['state']=='passed' for c in result['checks']) and not result['errors']
    print('PERSONA',json.dumps(result,ensure_ascii=False),flush=True)
    return result

def empty_search(page):
    go(page,'/search');loaded(page)
    page.locator('#exploreType').select_option('tool')
    keyword='SIDEDO_NO_MATCH_8B31'
    page.locator('#exploreQuery').fill(keyword)
    expect(page.locator('#exploreResults article')).to_have_count(0)
    expect(page.locator('#exploreStatus')).to_contain_text('暂无匹配')
    expect(page.locator('#exploreRelated')).not_to_be_visible()
    expect(page.locator('#exploreDemandLink')).to_be_visible()
    expect(page.locator('#exploreDemandLink')).to_contain_text('告诉外快你想找什么')
    page.locator('#exploreDemandLink').click()
    expect(page.locator('#request [name=topic]')).to_have_value('SIDEDO_NO_MATCH_8B31')
    expect(page.locator('#requestCount')).to_contain_text(f'{len(keyword)} / 80')
    expect(page.locator('#request [name=consent]')).not_to_be_checked()
    expect(page.locator('#request [name=ai_consent]')).not_to_be_checked()
    assert page.evaluate("sessionStorage.getItem('sf-demand-prefill')===null")
    # Stop before submit; no production request or account is created.
    go(page,'/favorites');loaded(page)
    expect(page.locator('#exploreDemandLink')).not_to_be_visible()

def failure_recovery(page):
    # Real browser fault injection, no external or production mutation.
    pattern='**/api/customer/catalog'
    page.route(pattern,lambda r:r.abort())
    try:
        go(page,'/search')
        expect(page.locator('#exploreRetry')).to_be_visible(timeout=12000)
        expect(page.locator('#exploreStatus')).to_contain_text('资料与工具',timeout=12000)
    finally:
        page.unroute(pattern)
    page.locator('#exploreRetry').click()
    expect(page.locator('#exploreRetry')).not_to_be_visible(timeout=12000)
    expect(page.locator('#exploreResults article').first).to_be_visible(timeout=12000)

def keyboard_search(page):
    go(page,'/search');loaded(page)
    field=page.get_by_role('searchbox',name='关键词')
    field.focus()
    expect(field).to_be_focused()
    field.press('ControlOrMeta+A')
    field.press_sequentially('cost')
    expect(field).to_have_value('cost')
    field.press('Tab')
    expect(page.locator('#exploreForm button')).to_be_focused()

with sync_playwright() as p:
    req=p.request.new_context(base_url=BASE,timeout=12000)
    # Never start a new version-specific scenario against the previous deployment.
    expected=re.search(r"ui_release:\s*['\"]([^'\"]+)",Path(__file__).with_name('worker.mjs').read_text()).group(1)
    health={}
    for _ in range(30):
        h=req.get('/health')
        if h.ok:
            health=h.json()
            asset=req.get('/search',headers={'Cache-Control':'no-cache'})
            if health.get('ui_release')==expected and asset.ok and 'id="exploreDemandLink"' in asset.text():break
        time.sleep(8)
    else:raise SystemExit('Expected production release/assets not ready; no persona result claimed')
    browser=p.chromium.launch()
    try:
        results=[run_case(browser,req,item) for item in PERSONAS]
    finally:
        browser.close();req.dispose()
    evidence={'release':health.get('ui_release'),'scope':'synthetic independent guest journeys; captured actual copy and paths, fault injection, keyboard; no subjective scores or authenticated tasks','results':results}
    (DEST/'personas.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2),encoding='utf-8')
    passed=sum(x['guest_checks_passed'] for x in results)
    print('GUEST PERSONA COVERAGE',len(results), 'guest suites passed',passed,'full authenticated personas verified',0,flush=True)
    assert passed==len(PERSONAS), 'one or more guest checks failed; see evidence'
))
    expect(claim).to_have_count(1)
    assert (claim.get_attribute('href') or '').startswith('/benefits/go/')
    if claim.inner_text()=='查看原始信息':expect(card).to_contain_text('仅有来源链接')
    elif claim.inner_text()=='打开领取链接':expect(card).to_contain_text('有领取链接')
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
        expect(page.locator('#guestResume')).to_be_visible()
        expect(page.locator('#guestResumeLink')).to_have_attribute('href','/resources?kit='+gid)
        page.locator('#guestResumeLink').click()
        expect(page.locator('#goodsCards .card')).to_have_count(1,timeout=12000)
        assert page.locator('#goodsCards .card').first.get_attribute('data-kit')==gid
        page.locator('#goodsCards .card').first.get_by_role('link',name='免费阅读完整指南').click()
        expect(page.get_by_role('heading',name='完整实操指南')).to_be_visible()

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
        expect(page.locator('#exploreStatus')).to_have_text('还没有收藏。')
        page.locator('#exploreQuery').fill('NO_SAVED_MATCH')
        expect(page.locator('#exploreStatus')).to_contain_text('收藏中暂无符合筛选条件')

def benefit_revisit(page):
    go(page,'/benefits')
    expect(page.locator('#benefitIdentity')).to_contain_text('访客模式',timeout=12000)
    card=page.locator('#benefitList article').first
    expect(card).to_be_visible(timeout=12000)
    title=card.locator('h2').inner_text()
    card.get_by_role('button',name='收藏',exact=True).click()
    expect(card.get_by_role('button',name='取消收藏')).to_be_visible()
    page.reload(wait_until='domcontentloaded')
    expect(card.get_by_role('button',name='取消收藏')).to_be_visible(timeout=12000)
    # Force clipboard rejection without sending data anywhere; verify local share fallback.
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('blocked test'))}})")
    card.get_by_role('button',name='分享').click()
    expect(page.locator('#benefitShare')).to_be_visible()
    href=page.locator('#benefitShare input').input_value()
    parsed=urlparse(href)
    assert parsed.netloc==urlparse(BASE).netloc and parsed.path=='/benefits' and parsed.query.startswith('item=')
    go(page,parsed.path+'?'+parsed.query)
    expect(page.locator('#benefitList article')).to_have_count(1,timeout=12000)
    expect(page.locator('#benefitList article h2')).to_have_text(title)
    page.locator('#benefitList article').get_by_role('button',name='取消收藏').click()
    go(page,'/benefits')
    page.locator('#benefitSearch').fill('SIDEDO_BENEFIT_NO_MATCH')
    expect(page.locator('#benefitClearFilters')).to_be_visible(timeout=12000)
    page.locator('#benefitClearFilters').click()
    expect(page.locator('#benefitList article').first).to_be_visible(timeout=12000)

def registration_form(page):
    # Browser-only validation; all POSTs remain blocked by context. No real mailbox, no provider interaction.
    go(page,'/account')
    expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled(timeout=12000)
    page.locator('.v2-auth-tabs [data-email-view=register]').click()
    form=page.locator('#emailRegister')
    expect(form).to_be_visible()
    expect(form.locator('a[href="/#privacy"]')).to_be_visible()
    form.locator('[name=nickname]').fill('验收占位')
    form.locator('[name=email]').fill('persona-test@example.invalid')
    form.locator('[name=password]').fill('synthetic-check-123')
    form.locator('[name=confirm_password]').fill('synthetic-check-456')
    expect(form.locator('[name=agree]')).not_to_be_checked()
    form.locator('[name=agree]').check()
    form.locator('button[type=submit]').click()
    expect(page.locator('#emailAuthMessage')).to_contain_text('两次输入的密码不一致')
    expect(form.locator('[name=confirm_password]')).to_be_focused()
    form.locator('[data-password-toggle]').click()
    expect(form.locator('[name=password]')).to_have_attribute('type','text')
    page.locator('.v2-auth-tabs [data-email-view=login]').click()
    expect(page.locator('#emailLogin [name=email]')).to_have_value('persona-test@example.invalid')
    expect(form.locator('[name=password]')).to_have_value('')
    expect(form.locator('[name=password]')).to_have_attribute('type','password')
    page.locator('#emailLogin [data-email-view=verify]').click()
    expect(page.locator('#emailVerify')).to_contain_text('6–10 位')
    code=page.locator('#emailVerify [name=code]')
    for value,valid in [('12345',False),('12a456',False),('123456',True),('1234567890',True)]:
        code.fill(value)
        assert code.evaluate('(e)=>e.checkValidity()')==valid
    code.clear()
    page.locator('#emailVerify [data-email-view=login]').click()
    page.locator('#emailLogin [data-email-view=recover]').click()
    expect(page.locator('#emailRecover [name=email]')).to_have_value('persona-test@example.invalid')
    # Stop before any valid submit. No OTP requested.

def matched_destination(page,result):
    # A returned result is not automatically a fulfilled goal.
    q=result['query_observation']
    if not q['matches']:
        result['intent_outcome']='no-match'
        if result['id']=='U01':
            expect(page.locator('#exploreRelated')).to_be_visible()
            expect(page.locator('#exploreRelatedList a')).to_have_count(2)
            expect(page.locator('#exploreRelated')).to_contain_text('不计入上方匹配数量')
            page.locator('#exploreRelatedList a').first.click()
            expect(page.locator('#intel-1')).to_be_visible()
            result['intent_outcome']='no-match; conditional related reading reached'
        return
    go(page,'/search');loaded(page)
    page.locator('#exploreType').select_option('' if q['category']=='all' else q['category'])
    page.locator('#exploreQuery').fill(q['keyword'])
    expect(page.locator('#exploreStatus')).not_to_contain_text(re.compile(r'正在补查|正在搜索'),timeout=30000)
    card=page.locator('#exploreResults article').first
    expect(card).to_be_visible(timeout=12000)
    title=card.locator('h2').inner_text()
    link=card.get_by_role('link',name='查看详情 →')
    href=link.get_attribute('href')
    assert href.startswith('/') and not href.startswith('//')
    link.click();page.wait_for_load_state('domcontentloaded')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Check returned title is actually present at the linked destination, not only HTTP 200.
    expect(page.locator('main').get_by_text(title,exact=True).filter(visible=True).first).to_be_visible(timeout=12000)
    result['intent_outcome']='result-detail-reached; relevance not independently proven'
    result['matched_detail']={'title':title,'href':href,'destination':urlparse(page.url).path}
    page.screenshot(path=str(DEST/(result['id']+'-matched-detail.png')),timeout=8000)

def run_case(browser,req,item):
    uid,label,width,query,kind=item
    result={'id':uid,'persona':label,'width':width,'checks':[], 'score':None,
            'account_status':'blocked: controlled email/OTP not provided','real_person':False,'copy':{},'navigation':[],'errors':[]}
    start=time.monotonic()
    ctx=browser.new_context(viewport={'width':width,'height':844},locale='zh-CN',timezone_id='America/Los_Angeles' if uid=='U07' else 'Asia/Shanghai')
    ctx.route('**/*',lambda r:r.continue_() if r.request.method in ('GET','HEAD','OPTIONS') and urlparse(r.request.url).netloc==urlparse(BASE).netloc else r.abort())
    page=ctx.new_page();page.set_default_timeout(9000)
    page.on('pageerror',lambda e:result['errors'].append(str(e)[:180]))
    def check(name,action):
        try:
            action();result['checks'].append({'name':name,'state':'passed'})
        except Exception as exc:
            result['checks'].append({'name':name,'state':'failed','error_type':type(exc).__name__,'detail':str(exc)[:350]})
    def home():
        go(page,'/')
        expect(page.locator('.intel-hero h1')).to_be_visible()
        expect(page.locator('#task-start')).to_be_visible()
        expect(page.locator('.sf-home-quicklinks a')).to_have_count(3)
        expect(page.locator('.intel-hero h1')).to_have_text(re.compile(r'发现机会，\s*做出自己的外快'))
        expect(page.locator('.sf-clean-nav nav a')).to_have_text(['发现','副业库','免费领','学点啥','资料库'])
        result['copy']['home_heading']=page.locator('.intel-hero h1').inner_text()
        result['copy']['hero']=page.locator('.intel-hero').inner_text()[:600]
        result['copy']['quicklinks']=page.locator('.sf-home-quicklinks a').all_text_contents()
        result['copy']['navigation']=page.locator('.sf-clean-nav nav a').all_text_contents()
        page.screenshot(path=str(DEST/(uid+'-home.png')),timeout=8000)
    try:
        check('first visit and task navigation',home)
        def actual_navigation():
            go(page,'/')
            # Follow an actual visible task shortcut, then browser back, rather than only navigating by URL.
            target_path={'U01':'/source-links','U02':'/benefits','U03':'/insights?category=guide','U04':'/source-links','U05':'/insights?category=guide','U06':'/resources','U07':'/benefits','U08':'/resources','U09':'/account','U10':'/source-links'}[uid]
            link=page.locator('.sf-home-quicklinks a[href="'+target_path+'"], .sf-clean-nav a[href="'+target_path+'"]').filter(visible=True).first
            label=link.inner_text();target=link.get_attribute('href')
            link.click();page.wait_for_load_state('domcontentloaded')
            result['navigation'].append({'label':label,'href':target,'landed':urlparse(page.url).path,'title':page.title()})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.go_back(wait_until='domcontentloaded')
            expect(page.locator('.intel-hero h1')).to_be_visible()
        check('actual shortcut navigation and browser back',actual_navigation)
        check('independent intent search',lambda:search(page,query,kind,result))
        check('matched result opens its actual detail (or record no match)',lambda:matched_destination(page,result))
        if uid in ('U02','U07'):check('benefit conditions and official destination (no click)',lambda:benefit(page))
        elif uid in ('U03','U05','U08'):check('complete public guide and action table'+(' plus guest claim handoff' if uid=='U08' else ''),lambda:guide(page,uid=='U08'))
        elif uid in ('U01','U04','U06','U10'):check('editorial evidence and risk'+(' plus local favorite persistence' if uid=='U10' else ''),lambda:editorial(page,uid=='U10'))
        else:
            def privacy():
                go(page,'/search');loaded(page)
                page.locator('#exploreQuery').fill('隐私')
                expect(page.locator('#explorePolicyHelp')).to_be_visible()
                page.locator('#explorePolicyHelp').get_by_role('link',name='数据与使用说明 →').click()
                expect(page.locator('#privacy')).to_be_visible()
                go(page,'/account')
                expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled()
                for path in ('/api/customer/me','/api/admin/goods','/api/customer/entries?product=sidebudget'):
                    assert req.get(path).status==401,path
            check('account form and unauthenticated private boundary',privacy)
        result['copy']['primary_task_screen']=page.locator('main').inner_text()[:1800]
        page.screenshot(path=str(DEST/(uid+'-task.png')),timeout=8000)
        check('empty search feedback and explicit demand handoff',lambda:empty_search(page))
        check('catalog network failure and retry',lambda:failure_recovery(page))
        check('keyboard focus and accessible search label',lambda:keyboard_search(page))
        if uid in ('U02','U07'):check('benefit save, refresh, share fallback, deep link and filter recovery',lambda:benefit_revisit(page))
        if uid in ('U01','U08','U09'):check('registration validation, password visibility, verification format and recovery (no email)',lambda:registration_form(page))
        page.screenshot(path=str(DEST/(uid+'-final.png')),timeout=8000)
    finally:
        result['elapsed_seconds']=round(time.monotonic()-start,2);ctx.close()
    result['guest_checks_passed']=all(c['state']=='passed' for c in result['checks']) and not result['errors']
    print('PERSONA',json.dumps(result,ensure_ascii=False),flush=True)
    return result

def empty_search(page):
    go(page,'/search');loaded(page)
    page.locator('#exploreType').select_option('tool')
    keyword='SIDEDO_NO_MATCH_8B31'
    page.locator('#exploreQuery').fill(keyword)
    expect(page.locator('#exploreResults article')).to_have_count(0)
    expect(page.locator('#exploreStatus')).to_contain_text('暂无匹配')
    expect(page.locator('#exploreRelated')).not_to_be_visible()
    expect(page.locator('#exploreDemandLink')).to_be_visible()
    expect(page.locator('#exploreDemandLink')).to_contain_text('告诉外快你想找什么')
    page.locator('#exploreDemandLink').click()
    expect(page.locator('#request [name=topic]')).to_have_value('SIDEDO_NO_MATCH_8B31')
    expect(page.locator('#requestCount')).to_contain_text(f'{len(keyword)} / 80')
    expect(page.locator('#request [name=consent]')).not_to_be_checked()
    expect(page.locator('#request [name=ai_consent]')).not_to_be_checked()
    assert page.evaluate("sessionStorage.getItem('sf-demand-prefill')===null")
    # Stop before submit; no production request or account is created.
    go(page,'/favorites');loaded(page)
    expect(page.locator('#exploreDemandLink')).not_to_be_visible()

def failure_recovery(page):
    # Real browser fault injection, no external or production mutation.
    pattern='**/api/customer/catalog'
    page.route(pattern,lambda r:r.abort())
    try:
        go(page,'/search')
        expect(page.locator('#exploreRetry')).to_be_visible(timeout=12000)
        expect(page.locator('#exploreStatus')).to_contain_text('资料与工具',timeout=12000)
    finally:
        page.unroute(pattern)
    page.locator('#exploreRetry').click()
    expect(page.locator('#exploreRetry')).not_to_be_visible(timeout=12000)
    expect(page.locator('#exploreResults article').first).to_be_visible(timeout=12000)

def keyboard_search(page):
    go(page,'/search');loaded(page)
    field=page.get_by_role('searchbox',name='关键词')
    field.focus()
    expect(field).to_be_focused()
    field.press('ControlOrMeta+A')
    field.press_sequentially('cost')
    expect(field).to_have_value('cost')
    field.press('Tab')
    expect(page.locator('#exploreForm button')).to_be_focused()

with sync_playwright() as p:
    req=p.request.new_context(base_url=BASE,timeout=12000)
    # Never start a new version-specific scenario against the previous deployment.
    expected=re.search(r"ui_release:\s*['\"]([^'\"]+)",Path(__file__).with_name('worker.mjs').read_text()).group(1)
    health={}
    for _ in range(30):
        h=req.get('/health')
        if h.ok:
            health=h.json()
            asset=req.get('/search',headers={'Cache-Control':'no-cache'})
            if health.get('ui_release')==expected and asset.ok and 'id="exploreDemandLink"' in asset.text():break
        time.sleep(8)
    else:raise SystemExit('Expected production release/assets not ready; no persona result claimed')
    browser=p.chromium.launch()
    try:
        results=[run_case(browser,req,item) for item in PERSONAS]
    finally:
        browser.close();req.dispose()
    evidence={'release':health.get('ui_release'),'scope':'synthetic independent guest journeys; captured actual copy and paths, fault injection, keyboard; no subjective scores or authenticated tasks','results':results}
    (DEST/'personas.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2),encoding='utf-8')
    passed=sum(x['guest_checks_passed'] for x in results)
    print('GUEST PERSONA COVERAGE',len(results), 'guest suites passed',passed,'full authenticated personas verified',0,flush=True)
    assert passed==len(PERSONAS), 'one or more guest checks failed; see evidence'
