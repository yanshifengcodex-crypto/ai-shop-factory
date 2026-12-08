import re
"""Exercise actual Chromium form POST, cookie, API write, refresh and logout."""
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:18765'
def capture(page,path):
    # Screenshots must start at the actual document top, not the prior focused anchor.
    # Preserve semantic keyboard testing separately; remove transient focus from visual records.
    page.evaluate("document.activeElement?.blur();window.scrollTo({top:0,left:0,behavior:'instant'})")
    page.evaluate("document.fonts.ready")
    page.screenshot(path=path,full_page=True,animations='disabled')

def main():
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page()
        page.goto(BASE+'/admin')
        expect(page.get_by_role('heading',name='登录经营工作台')).to_be_visible()
        # Operator login screen and wrong-password rejection, no production credentials.
        page.set_viewport_size({'width':1440,'height':1080})
        capture(page,'operator-login-desktop.png')
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        capture(page,'operator-login-mobile.png')
        page.locator('input[name=password]').fill('ci-synthetic-wrong-password')
        with page.expect_response(lambda r:r.url==BASE+'/login' and r.request.method=='POST') as wrong:
            page.get_by_role('button',name='登录',exact=True).click()
        assert wrong.value.status==401
        expect(page.get_by_role('alert')).to_contain_text('账号或密码错误')
        assert page.request.get(BASE+'/api/admin/evolution').status==401
        page.set_viewport_size({'width':1440,'height':1080})
        page.locator('input[name=password]').fill('ci-local-test-password-123')
        with page.expect_response(lambda r:r.url==BASE+'/login' and r.request.method=='POST') as login:
            page.get_by_role('button',name='登录',exact=True).click()
        assert login.value.status==303,login.value.status
        expect(page).to_have_url(BASE+'/admin/evolution')
        expect(page.locator('#opsConnection')).to_have_text('经营数据已连接',timeout=15000)
        page.goto(BASE+'/admin')
        expect(page.locator('#new')).to_be_visible()
        expect(page.locator('.legacy-hero')).to_be_visible()
        expect(page.locator('#new button')).to_be_enabled(timeout=15000)
        page.locator('#projectRefresh').click()
        expect(page.locator('#new button')).to_be_enabled()
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            page.set_viewport_size({'width':width,'height':height})
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(page,'operator-legacy-'+label+'.png')
        page.set_viewport_size({'width':1440,'height':1080})
        expect(page.locator('#new button')).to_be_enabled(timeout=15000)
        page.locator('#new [name=topic]').fill('浏览器验收（合成数据）')
        page.locator('#new [name=audience]').fill('测试用户')
        page.locator('#new [name=problem]').fill('验证登录和数据库写入')
        page.locator('#new button').click()
        expect(page.locator('#topic')).to_have_text('浏览器验收（合成数据）',timeout=15000)
        page.reload()
        expect(page.locator('#projects')).to_contain_text('浏览器验收（合成数据）')
        # Real admin dashboard navigation and source registry, local synthetic fixture only.
        page.set_viewport_size({'width':1440,'height':1100})
        errors=[]
        page.on('pageerror',lambda exc:errors.append(str(exc)))
        page.goto(BASE+'/admin/evolution')
        expect(page.locator('#opsConnection')).to_have_text('经营数据已连接',timeout=15000)
        expect(page.locator('#overview')).to_be_visible()
        expect(page.locator('#opsNet')).not_to_have_text('—')
        expect(page.locator('.ops-run-evidence')).to_be_visible()
        expect(page.locator('.ops-loop')).to_have_count(2)
        expect(page.locator('.sf-step-icon svg')).to_have_count(12)
        expect(page.locator('.sf-metric-icon svg')).to_have_count(4)
        expect(page.locator('.v2-ops-status-title')).to_have_text('运行状态')
        expect(page.locator('.ops-hero .sf-ops-history')).to_be_visible()
        import hashlib
        for asset,sha in [("approved-hero.webp","fe5779ba8155f6ce89e7432f9073670439ad63add50501b7868485aaea6330f2"),("approved-ops-hero.webp","6e5399ad8473c0240d640f5a2c6023a7d1c671a90afe8d456181124163aee260"),("approved-thumbs.webp","36e9550b250d0b607cbaac34033560079e6274863aabb57e8cb20aa272950801")]:
            resp=page.request.get(BASE+"/"+asset)
            assert resp.status==200 and "image/webp" in resp.headers.get("content-type","")
            assert hashlib.sha256(resp.body()).hexdigest()==sha
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        capture(page,'operator-desktop.png')
        page.locator('[data-nav="materials"]').click()
        expect(page.locator('#view-materials')).to_be_visible()
        expect(page.locator('#overview')).to_be_hidden()
        page.locator('.ops-disclosure summary').click()
        page.locator('#materialForm [name=title]').fill('资料库测试合成教材')
        page.locator('#materialForm [name=url]').fill('https://example.org/dashboard-fixture')
        page.locator('#materialForm [name=kind]').select_option('tutorial')
        page.locator('#materialForm button').click()
        expect(page.locator('#materialList')).to_contain_text('资料库测试合成教材')
        page.locator('#materialSearch').fill('不匹配关键词')
        expect(page.locator('#materialList')).to_contain_text('没有符合筛选条件')
        page.locator('#materialSearch').fill('合成教材')
        expect(page.locator('#materialList')).to_contain_text('资料库测试合成教材')
        capture(page,'operator-library.png')
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            page.set_viewport_size({'width':width,'height':height})
            for section in ('materials','channels','opportunities','learning','growth','overview'):
                page.locator('[data-nav="'+section+'"]').click()
                view=page.locator('[data-view="'+section+'"]')
                expect(view).to_be_visible()
                assert page.locator('[data-view]:visible').count()==1
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),section+' '+label
                if label=='desktop':
                    assert view.locator('.ops-page-heading').evaluate("n=>n.getBoundingClientRect().top+scrollY-document.querySelector('.ops-topbar').offsetHeight<100"),section+' must align at top'
                if section!='overview':
                    expect(view.locator('.sf-module-intro')).to_be_visible()
                if label=='mobile':
                    assert page.locator('.ops-sidebar nav').evaluate("n=>n.scrollWidth<=n.clientWidth && Array.from(n.querySelectorAll('a')).every(a=>{const r=a.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height>=44})")
                capture(page,'operator-'+section+'-'+label+'.png')
        page.locator('[data-nav="channels"]').click()
        page.locator('#view-channels .sf-module-intro a[href="#growth"]').click()
        expect(page.locator('#view-growth')).to_be_visible()
        page.locator('#growth .sf-ops-form-disclosure').first.locator('summary').click()
        expect(page.locator('#campaignForm')).to_be_visible()
        page.locator('#growth .sf-ops-form-disclosure').first.locator('summary').click()
        expect(page.locator('#campaignForm')).to_be_hidden()
        page.locator('[data-nav="overview"]').click()
        print('PASS all six operator workspaces at desktop and mobile, real shortcut routing and disclosure controls')
        page.set_viewport_size({'width':390,'height':844})
        expect(page.locator('#overview')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        capture(page,'operator-mobile.png')
        page.locator('[data-nav="materials"]').click()
        expect(page.locator('#view-materials')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert not errors,errors
        # Editorial lifecycle against actual local D1, isolated synthetic content.
        page.locator('[data-nav="opportunities"]').click()
        expect(page.locator('#editorialStatus')).to_contain_text('待审核 0')
        draft={"category":"opportunity","title":"本地验收资讯（合成）","summary":"仅用于本地资讯发布流程的合成摘要，不是真实商业信息。","action":"检查草稿、审核、公开读取及撤回的完整链路。","risk":"仅本地测试，不代表真实市场、收入或付费需求。","source":"https://example.org/editorial-fixture","source_label":"本地合成测试","day":"2026-12-06"}
        response=page.request.post(BASE+'/api/admin/editorial/draft',data=draft,headers={'Origin':BASE})
        assert response.status==201,response.text()
        article_id=response.json()['id']
        visitor=browser.new_page(viewport={'width':1280,'height':800})
        assert visitor.request.get(BASE+'/api/admin/editorial').status==401
        assert visitor.request.get(BASE+'/api/editorial').json()['items']==[]
        assert page.request.post(BASE+'/api/admin/editorial/publish',data={'id':article_id},headers={'Origin':BASE}).status==400
        assert page.request.post(BASE+'/api/admin/editorial/publish',data={'id':article_id,'source_checked':True,'claims_checked':True,'rights_checked':True,'quality_checked':True},headers={'Origin':'https://example.org'}).status==400
        page.locator('#editorialRefresh').click()
        expect(page.locator('#editorialRows')).to_contain_text(draft['title'])
        page.locator('#editorialRows button',has_text='编辑草稿').click()
        expect(page.locator('#editorialDraft [name=title]')).to_have_value(draft['title'])
        updated="本地合成摘要已修订，验证保存修改后才允许发布。"
        page.locator('#editorialDraft [name=summary]').fill(updated)
        page.locator('#editorialDraft button.primary').click()
        expect(page.locator('#editorialRows')).to_contain_text(updated)
        for c in page.locator('#editorialRows form input[type=checkbox]').all():c.check()
        page.locator('#editorialRows form button').click()
        expect(page.locator('#editorialStatus')).to_contain_text('已发布 1')
        expect(page.locator('#opsPublishedIntel')).to_have_text('1')
        visitor.goto(BASE+'/')
        expect(visitor.locator('.intel-home-grid')).to_contain_text(draft['title'])
        visitor.locator('#edition-'+article_id+' a').click()
        expect(visitor.locator('#edition-'+article_id)).to_be_visible()
        visitor.locator('#edition-'+article_id+' [data-save]').click()
        visitor.reload()
        expect(visitor.locator('#edition-'+article_id+' [data-save]')).to_have_text('已收藏')
        visitor.locator('#intelSavedBack').click()
        expect(visitor.locator('[data-filter="saved"]')).to_have_attribute('aria-pressed','true')
        expect(visitor.locator('#edition-'+article_id)).to_be_visible()
        expect(visitor.locator('#edition-'+article_id+' [data-save]')).to_have_text('已收藏')
        # Explicit interest from a real local test account; repeated feedback replaces rather than duplicates.
        assert visitor.request.post(BASE+'/api/customer/editorial-feedback',data={'id':article_id,'interest':True,'consent':True},headers={'Origin':BASE}).status==401
        visitor.goto(BASE+'/account')
        expect(visitor.locator('#accountReady')).to_contain_text('账号服务已就绪')
        visitor.locator('#register [name=nickname]').fill('浏览器顾客')
        visitor.locator('#register [name=agree]').check()
        visitor.locator('#register button').click()
        expect(visitor.locator('#newKey')).to_contain_text('sf_')
        key=visitor.locator('#newKey').inner_text()
        visitor.locator('#hideKey').click()
        expect(visitor.locator('#accountBadge')).to_have_text('已登录')
        visitor.goto(BASE+'/insights#edition-'+article_id)
        expect(visitor.locator('#edition-'+article_id)).to_be_visible()
        expect(visitor.locator('#intelStorage')).to_contain_text('收藏同步至当前账号')
        expect(visitor.locator('#edition-'+article_id+' [data-save]')).to_have_text('收藏')
        assert visitor.request.get(BASE+'/api/customer/editorial-bookmarks').json()['items']==[]
        expect(visitor.locator('#intelImport')).to_be_visible()
        visitor.once('dialog',lambda dialog:dialog.accept())
        visitor.locator('#intelImport').click()
        expect(visitor.locator('#edition-'+article_id+' [data-save]')).to_have_text('已收藏')
        assert visitor.request.get(BASE+'/api/customer/editorial-bookmarks').json()['items']==['edition-'+article_id]
        visitor.goto(BASE+'/insights')
        expect(visitor.locator('#intel-4 [data-save]')).to_be_enabled()
        visitor.locator('#intel-4 [data-save]').click()
        expect(visitor.locator('#intel-4 [data-save]')).to_have_text('已收藏')
        assert visitor.request.post(BASE+'/api/customer/editorial-bookmarks',data={'id':'intel-99','saved':True},headers={'Origin':BASE}).status==400
        assert visitor.request.post(BASE+'/api/customer/editorial-bookmarks-import',data={'ids':['intel-2'],'confirm':False},headers={'Origin':BASE}).status==400
        assert visitor.request.post(BASE+'/api/customer/editorial-bookmarks',data={'id':'intel-2','saved':True},headers={'Origin':'https://example.org'}).status==400
        visitor.goto(BASE+'/insights#edition-'+article_id)
        expect(visitor.locator('#edition-'+article_id)).to_be_visible()
        assert visitor.request.post(BASE+'/api/customer/editorial-feedback',data={'id':article_id,'interest':True,'consent':False},headers={'Origin':BASE}).status==400
        visitor.locator('#edition-'+article_id+' button',has_text='想了解更多').click()
        expect(visitor.locator('#edition-'+article_id)).to_contain_text('已保存反馈')
        visitor.locator('#edition-'+article_id+' button',has_text='想了解更多').click()
        expect(visitor.locator('#edition-'+article_id)).to_contain_text('已保存反馈')
        fb=page.request.get(BASE+'/api/admin/editorial/feedback').json()['categories']
        assert fb[0]['voters']==1 and fb[0]['interested']==1,fb
        page.once('dialog',lambda dialog:dialog.accept())
        page.locator('#editorialRows button',has_text='撤回发布').click()
        expect(page.locator('#editorialStatus')).to_contain_text('已撤回 1')
        assert visitor.request.get(BASE+'/api/editorial').json()['items']==[]
        assert page.request.get(BASE+'/api/admin/editorial/feedback').json()['categories']==[]
        visitor.reload()
        expect(visitor.locator('#editorialFeedStatus')).to_contain_text('暂无新增')
        expect(visitor.locator('#edition-'+article_id)).to_have_count(0)
        assert visitor.request.get(BASE+'/api/customer/editorial-bookmarks').json()['items']==['intel-4']
        visitor.close()
        candidate={"date":"2026-12-06","state":"review-required","published":False,"items":[{"category":"opportunity","title":"本地研究导入合成测试","state":"review-required","evidence":[{"title":"Synthetic local fixture","url":"https://news.ycombinator.com/item?id=123","status":"unverified-discussion"}],"experiment_proposal":"本地测试导入资料和人工核验状态，不进行外部操作。","verified_revenue":None}]}
        imported=page.request.post(BASE+'/api/admin/editorial/import',data=candidate,headers={'Origin':BASE})
        assert imported.status==201,imported.text()
        assert page.request.post(BASE+'/api/admin/editorial/import',data=candidate,headers={'Origin':BASE}).status==409
        assert page.request.get(BASE+'/api/editorial').json()['items']==[]
        page.locator('#editorialRefresh').click()
        expect(page.locator('#editorialRows')).to_contain_text(candidate['items'][0]['title'])
        expect(page.locator('#editorialStatus')).to_contain_text('待审核 1')
        page.goto(BASE+'/admin')
        page.get_by_role('button',name='退出登录').click()
        expect(page.get_by_role('heading',name='登录经营工作台')).to_be_visible()
        assert page.request.get(BASE+'/api/projects').status==401
        # Real user-facing browser, distinct from the admin session.
        a=browser.new_page(viewport={'width':390,'height':844})
        # Public editorial entry, no user or operator login required.
        a.goto(BASE+'/')
        expect(a.locator('#insights-home')).to_be_visible()
        assert a.locator('.nav').evaluate("n=>getComputedStyle(n).position==='sticky'")
        assert a.locator('.nav .brand').get_attribute('aria-current')=='page'
        assert 'SideDo' in a.locator('.nav .brand').inner_text()
        assert a.locator('.nav .brand svg').count() == 1
        assert a.locator('.nav .brand svg').get_attribute('viewBox') == '0 0 48 48'
        assert a.locator('.nav .brand svg path').last.get_attribute('stroke') == '#BD3832'
        assert a.locator('.intel-hero .primary').evaluate('(el) => getComputedStyle(el).backgroundColor') == 'rgb(0, 100, 210)'
        expect(a.locator('.duoyu-kicker img').first).to_be_visible()
        a.wait_for_function("document.querySelector('.duoyu-kicker img')?.naturalWidth > 0")
        assert '多鱼' in a.locator('.nav nav a[href="/benefits"]').inner_text()
        assert a.locator('.nav nav [aria-current=page]').count()==0
        assert a.locator('.sf-nav-avatar').evaluate("n=>n.getBoundingClientRect().height>=44")
        a.locator('.sf-skip-link').focus()
        a.keyboard.press('Enter')
        assert a.evaluate("document.activeElement.id==='sf-main'")
        a.goto(BASE+'/')
        action=a.locator('.intel-hero a.primary')
        box=action.bounding_box()
        a.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
        a.mouse.down()
        a.wait_for_function("getComputedStyle(document.querySelector('.intel-hero a.primary')).transform !== 'none'")
        a.mouse.move(1,1)
        a.mouse.up()
        a.emulate_media(reduced_motion='reduce')
        assert action.evaluate("n=>getComputedStyle(n).transitionDuration==='0s'")
        a.emulate_media(reduced_motion='no-preference')
        a.set_viewport_size({'width':320,'height':740})
        assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert a.locator('.nav nav').evaluate("n=>n.scrollWidth<=n.clientWidth && Array.from(n.querySelectorAll('a')).every(a=>{const r=a.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth && r.height>=44})")
        print('PASS 320px navigation: every public destination visible without horizontal scroll')
        a.set_viewport_size({'width':390,'height':844})
        print('PASS V1.1 sticky navigation, current page, 44px touch target, keyboard skip link, press feedback, reduced motion and 320px layout')
        expect(a.locator('.intel-home-item')).to_have_count(6)
        expect(a.locator('.intel-home-item .sf-illustration svg')).to_have_count(6)
        expect(a.locator('.intel-home-item .sf-illustration[data-art]')).to_have_count(6)
        assert a.locator('.intel-home-item .sf-illustration').first.evaluate("n=>getComputedStyle(n,'::after').display==='none' && getComputedStyle(n.querySelector('svg')).display!=='none'")
        a.locator('[data-home-filter="explore"]').click()
        expect(a.locator('.intel-home-item:visible')).to_have_count(2)
        a.locator('[data-home-filter="reference"]').click()
        expect(a.locator('.intel-home-item:visible')).to_have_count(4)
        a.locator('[data-home-filter="all"]').click()
        a.locator('#quickDemandText').fill('本地验收资料主题')
        a.locator('#quickDemand button').click()
        expect(a.locator('#request [name=topic]')).to_have_value('本地验收资料主题')
        expect(a.locator('#requestCount')).to_have_text('8 / 80')
        expect(a.locator('#insights-home')).to_be_hidden()
        a.goto(BASE+'/')
        expect(a.locator('.intel-home-item:visible')).to_have_count(6)
        expect(a.locator('.v2-hero-shortcuts a')).to_have_count(3)
        assert a.locator('.v2-hero-shortcuts a').evaluate_all("links=>links.map(x=>x.getAttribute('href'))")==['/insights','/resources','/tools']
        assert a.locator('.v2-hero-shortcuts a').evaluate_all("links=>links.every(x=>x.getBoundingClientRect().height>=44)")
        expect(a.locator('.nav nav a[href="/orders"]')).to_be_visible()
        expect(a.locator('.nav nav a[href="/admin"]')).to_have_count(0)
        assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        capture(a,'home-mobile.png')
        a.set_viewport_size({'width':1440,'height':1080})
        capture(a,'home-desktop.png')
        assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        a.locator('.intel-home-item a').first.click()
        expect(a.locator('.intel-card:visible')).to_have_count(1)
        expect(a.locator('#intelBack')).to_be_visible()
        expect(a.locator('.intel-card:visible .intel-action')).to_have_attribute('open','')
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'insights-detail-'+label+'.png')
        a.set_viewport_size({'width':1440,'height':1080})
        a.locator('#intelBack').click()
        expect(a.locator('.intel-card:visible')).to_have_count(6)
        a.goto(BASE+'/')
        a.locator('.sf-feature-strip a').first.click()
        expect(a.locator('.intel-card:visible')).to_have_count(1)
        a.goto(BASE+'/')
        a.set_viewport_size({'width':390,'height':844})
        a.locator('.intel-hero a.primary').click()
        expect(a).to_have_url(BASE+'/insights')
        expect(a.locator('.intel-card:visible')).to_have_count(6)
        a.locator('#intelSort').select_option('title')
        assert a.evaluate("Array.from(document.querySelectorAll('.intel-card h2'),x=>x.textContent).every((x,i,a)=>!i||a[i-1].localeCompare(x,'zh-CN')<=0)")
        a.locator('#intelSort').select_option('latest')
        a.locator('[data-filter="case"]').click()
        expect(a.locator('.intel-card:visible')).to_have_count(2)
        a.locator('#intelSearch').fill('餐饮')
        expect(a.locator('.intel-card:visible')).to_have_count(1)
        a.locator('.intel-card:visible [data-save]').click()
        a.reload()
        a.locator('[data-filter="saved"]').click()
        expect(a.locator('.intel-card:visible')).to_have_count(1)
        expect(a.locator('.intel-card:visible [data-save]')).to_have_text('已收藏')
        assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        assert a.request.get(BASE+'/api/admin/evolution').status==401
        a.locator('.intel-card:visible [data-save]').click()
        expect(a.locator('#intelEmpty')).to_be_visible()
        a.locator('[data-filter="all"]').click()
        capture(a,'insights-mobile.png')
        a.set_viewport_size({'width':1440,'height':1000})
        capture(a,'insights-desktop.png')
        for width,height in [(1280,800),(768,1024)]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        a.set_viewport_size({'width':390,'height':844})
        # First connection failure is simulated; recovery uses actual local Worker.
        a.route('**/api/customer/catalog',lambda route:route.fulfill(status=503,content_type='application/json',body='{"error":"本地故障注入"}'))
        a.goto(BASE+'/account')
        expect(a.locator('#accountRetry')).to_be_visible()
        expect(a.locator('#catalogConnection')).to_be_visible()
        expect(a.locator('#register button.primary')).to_be_disabled()
        expect(a.locator('#login button.primary')).to_be_disabled()
        a.unroute('**/api/customer/catalog')
        requests=[]
        a.on('request',lambda r:requests.append(r.url) if r.url==BASE+'/api/customer/catalog' else None)
        a.locator('#accountRetry').click()
        expect(a.locator('#accountReady')).to_contain_text('账号服务已就绪')
        expect(a.locator('#catalogConnection')).to_be_hidden()
        expect(a.locator('#login button.primary')).to_be_enabled()
        assert len(requests)==1,requests
        # V2 forms render correctly and fail closed before a real email provider is configured.
        expect(a.locator('#emailAuthHint')).to_contain_text('暂不能发送真实邮件')
        expect(a.locator('#emailLogin button[type=submit]')).to_be_disabled()
        a.locator('.v2-auth-tabs [data-email-view=register]').click()
        expect(a.locator('#emailRegister')).to_be_visible()
        expect(a.locator('#emailLogin')).to_be_hidden()
        expect(a.locator('#emailRegister button[type=submit]')).to_be_disabled()
        expect(a.locator('#emailRegister input[name=email]')).to_have_attribute('type','email')
        a.locator('#emailRegister input[name=password]').fill('synthetic-ui-password')
        a.locator('#emailRegister [data-password-toggle]').click()
        expect(a.locator('#emailRegister input[name=password]')).to_have_attribute('type','text')
        a.locator('.v2-auth-tabs [data-email-view=login]').click()
        expect(a.locator('#emailRegister input[name=password]')).to_have_value('')
        expect(a.locator('#emailRegister input[name=password]')).to_have_attribute('type','password')
        a.locator('#emailLogin [data-email-view=recover]').click()
        expect(a.locator('#emailRecover')).to_be_visible()
        expect(a.locator('#emailRecover button[type=submit]')).to_be_disabled()
        a.locator('.v2-auth-tabs [data-email-view=login]').click()
        assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        capture(a,'home-v2-account-mobile.png')
        print('PASS V2 account forms, password feedback and unconfigured email fail-closed state')

        capture(a,'home-account-guest-mobile.png')
        a.set_viewport_size({'width':1440,'height':1080})
        capture(a,'home-account-guest-desktop.png')
        a.set_viewport_size({'width':390,'height':844})
        # Existing published fixture from smoke.mjs: a guest must authenticate before claiming.
        a.goto(BASE+'/resources')
        expect(a.locator('#goodsCards .card').first).to_be_visible()
        expect(a.locator('#goodsCount')).to_contain_text('显示')
        a.locator('#goodsSearch').fill('NO_MATCH_CI_ONLY')
        expect(a.locator('#goodsEmpty')).to_be_visible()
        expect(a.locator('#goodsCards .card')).to_have_count(0)
        a.locator('#goodsSearch').fill('')
        a.locator('[data-goods-filter="claimed"]').click()
        expect(a.locator('#goodsEmpty')).to_contain_text('登录个人空间')
        a.locator('[data-goods-filter="all"]').click()
        first=a.locator('#goodsCards .card').first
        kit=first.get_attribute('data-kit')
        first.get_by_role('link',name='查看商品内容预览').click()
        expect(a.locator('h1')).to_be_visible()
        expect(a.locator('.sf-product-section')).to_have_count(2)
        expect(a.locator('.nav nav a')).to_have_count(5)
        expect(a.locator('.nav nav [aria-current=page]')).to_have_attribute('href','/resources')
        expect(a.locator('.sf-nav-avatar')).to_be_visible()
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'home-product-'+label+'.png')
        a.get_by_role('link',name='进入商城领取').click()
        expect(a.locator('#goodsClearFocus')).to_be_visible()
        expect(a.locator('#goodsCards .card')).to_have_count(1)
        assert a.locator('#goodsCards .card').first.get_attribute('data-kit')==kit
        a.locator('#goodsCards .card').first.get_by_role('button',name='免费领取').click()
        expect(a.locator('#my')).to_be_visible()
        expect(a.locator('#notice')).to_contain_text('登录后即可领取资料')
        # Format-correct but wrong synthetic key must be rejected; no key is recorded in logs.
        a.locator('#login [name=access_key]').fill('sf_'+'0'*64)
        a.locator('#toggleLoginKey').click()
        expect(a.locator('#loginKey')).to_have_attribute('type','text')
        a.locator('#toggleLoginKey').click()
        expect(a.locator('#loginKey')).to_have_attribute('type','password')
        with a.expect_response(lambda r:r.url==BASE+'/api/customer/login' and r.request.method=='POST') as denied:
            a.locator('#login button.primary').click()
        assert denied.value.status==401
        expect(a.locator('#notice')).to_contain_text('登录密钥无效')
        expect(a.locator('#accountBadge')).to_have_text('游客')
        assert a.request.get(BASE+'/api/customer/me').status==401
        a.locator('#login [name=access_key]').fill(key)
        a.locator('#login button.primary').click()
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        expect(a.locator('#myToolCount')).to_have_text('0')
        expect(a.locator('#accountResumeButton')).to_be_enabled()
        # Separate browser context sees only the account-synced bookmark, not visitor local storage.
        bookmark_device=browser.new_page()
        assert bookmark_device.request.get(BASE+'/api/customer/editorial-bookmarks').status==401
        assert bookmark_device.request.post(BASE+'/api/customer/login',data={'access_key':key},headers={'Origin':BASE}).status==200
        bookmark_device.goto(BASE+'/insights?category=saved')
        expect(bookmark_device.locator('#intelStorage')).to_contain_text('收藏同步至当前账号')
        expect(bookmark_device.locator('.intel-card:visible')).to_have_count(1)
        expect(bookmark_device.locator('#intel-4 [data-save]')).to_have_text('已收藏')
        bookmark_device.locator('#intel-4 [data-save]').click()
        expect(bookmark_device.locator('.intel-card:visible')).to_have_count(0)
        assert a.request.get(BASE+'/api/customer/editorial-bookmarks').json()['items']==[]
        bookmark_device.close()
        print('PASS account bookmark sync, explicit guest import, cross-device removal and withdrawn article exclusion')
        expect(a.locator('#loginKey')).to_have_value('')
        assert not a.evaluate("(key)=>JSON.stringify(localStorage).includes(key)||JSON.stringify(sessionStorage).includes(key)",key)
        a.locator('#accountResumeButton').click()
        expect(a.locator('#goods')).to_be_visible()
        card=a.locator('#goodsCards .card').first
        expect(card.get_by_role('button',name='免费领取')).to_be_visible()
        card.get_by_role('button',name='免费领取').click()
        expect(a.locator('#goodsMsg')).to_contain_text('领取成功')
        expect(a.locator('#myGoodsCount')).to_have_text('1')
        a.locator('#goodsClearFocus').click()
        a.locator('[data-goods-filter="claimed"]').click()
        expect(a.locator('#goodsCards .card')).to_have_count(1)
        expect(a.locator('#goodsCards .sf-kit-state')).to_have_text('已领取')
        # V2 adds an online reader alongside the two existing download actions.
        expect(a.locator('#goodsCards .sf-kit-downloads button')).to_have_count(3)
        expect(card.get_by_role('button',name='下载使用指南 (.md)',exact=True)).to_be_visible()
        expect(card.get_by_role('button',name='下载行动表格 (.csv)',exact=True)).to_be_visible()
        card.get_by_role('button',name='在线阅读',exact=True).click()
        reader=a.locator('#kitReader')
        expect(reader).to_be_visible()
        expect(reader.locator('#kitReaderTitle')).not_to_have_text('阅读资料')
        expect(reader.locator('#kitReaderMeta')).to_contain_text('版本 v')
        expect(reader.locator('#kitReaderBody')).not_to_be_empty()
        with a.expect_download() as text_download:
            reader.get_by_role('button',name='下载文本 (.txt)',exact=True).click()
        assert text_download.value.suggested_filename.endswith('.txt')
        assert len(text_download.value.path().read_bytes())>100
        reader.get_by_role('button',name='关闭',exact=True).click()
        expect(reader).to_be_hidden()
        expect(reader.locator('#kitReaderBody')).to_be_empty()
        print('PASS V2 authorized online reader, real TXT download and reader cleanup')
        history_toggle=a.locator('#goodsCards').get_by_role('button',name='查看可下载历史版本')
        history_toggle.click()
        expect(history_toggle).to_have_attribute('aria-expanded','true')
        expect(a.locator('#goodsCards .sf-kit-versions')).to_be_visible()
        history_toggle.click()
        expect(history_toggle).to_have_attribute('aria-expanded','false')
        expect(a.locator('#goodsCards .sf-kit-versions')).to_be_hidden()
        print('PASS original-resolution hero, consistent product navigation and resource history disclosure')
        with a.expect_download() as guide_download:
            card.get_by_role('button',name='下载使用指南 (.md)',exact=True).click()
        assert guide_download.value.suggested_filename.endswith('.md')
        assert len(guide_download.value.path().read_bytes())>100
        expect(a.locator('#goodsMsg')).to_contain_text('已请求下载')
        with a.expect_download() as csv_download:
            card.get_by_role('button',name='下载行动表格 (.csv)',exact=True).click()
        assert csv_download.value.suggested_filename.endswith('.csv')
        assert '行动事项' in csv_download.value.path().read_text(encoding='utf-8-sig')
        expect(a.locator('#goodsMsg')).to_contain_text('已请求下载')
        # A separate browser has no access to the first account's resources.
        anonymous=browser.new_page()
        assert anonymous.request.get(BASE+'/api/customer/me').status==401
        assert anonymous.request.get(BASE+'/api/customer/goods').status==401
        assert anonymous.request.get(BASE+'/api/customer/library-history').status==401
        assert anonymous.request.get(BASE+'/api/customer/orders').status==401
        assert anonymous.request.post(BASE+'/api/customer/rotate-key',data={'access_key':key,'confirm':'ROTATE'},headers={'Origin':BASE}).status==401
        assert anonymous.request.get(BASE+'/api/customer/entries?product=home').status==401
        anonymous.close()
        print('PASS account initialization recovery, wrong key rejection, secure input, login continuation, free claim and actual file downloads')
        a.goto(BASE+'/tools')
        expect(a.locator('#cards .card').first).to_be_visible()
        a.locator('#toolSearch').fill('NO_MATCH_CI_ONLY')
        expect(a.locator('#catalogEmpty')).to_be_visible()
        expect(a.locator('#cards .card')).to_have_count(0)
        a.locator('#toolSearch').fill('')
        a.locator('[data-tool-filter="claimed"]').click()
        expect(a.locator('#catalogEmpty')).to_be_visible()
        a.locator('[data-tool-filter="all"]').click()
        expect(a.locator('#cards .card').first).to_be_visible()
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'home-tools-'+label+'.png')
        a.locator('#cards .card').first.locator('button').click()
        expect(a.locator('#tool')).to_be_visible()
        a.locator('#entry [name=label]').fill('浏览器私有记录')
        a.locator('#entry [name=note]').fill('只属于本账号')
        a.locator('#entry button.primary').click()
        expect(a.locator('#entries')).to_contain_text('浏览器私有记录')
        a.locator('#logout').click()
        expect(a.locator('#accountBadge')).to_have_text('游客')
        assert a.request.get(BASE+'/api/customer/me').status==401
        expect(a.locator('#entries')).to_be_empty()
        expect(a.locator('#keyBox')).to_be_hidden()
        expect(a.locator('#login button.primary')).to_be_enabled()
        a.locator('#login [name=access_key]').fill(key)
        a.locator('#login button.primary').click()
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        a.locator('#claimed button').first.click()
        expect(a.locator('#entries')).to_contain_text('浏览器私有记录')
        capture(a,'home-tool-records-mobile.png')
        # Verify that non-home routes do not request a hidden editorial feed.
        editorial_requests=[]
        def track_editorial(req):
            if req.url==BASE+'/api/editorial':
                editorial_requests.append(req.url)
        a.on('request',track_editorial)
        for route,section in [('resources','goods'),('orders','premium'),('request','demand')]:
            a.goto(BASE+'/'+route)
            expect(a.locator('#'+section)).to_be_visible()
            expect(a.locator('#my')).to_be_hidden()
            expect(a.locator('body')).to_have_attribute('data-catalog-state','ready')
            if route=='resources':
                expect(a.locator('#goodsCount')).to_contain_text('显示')
                expect(a.locator('#goodsCards .card').first).to_be_visible()
            elif route=='orders':
                expect(a.locator('#commerceCount')).to_contain_text('显示')
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'home-'+route+'-mobile.png')
            a.set_viewport_size({'width':1440,'height':1080})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'home-'+route+'-desktop.png')
            a.set_viewport_size({'width':390,'height':844})
            if route=='orders':
                expect(a.locator('#commerceCount')).to_contain_text('显示')
                a.locator('[data-order-filter="paid"]').click()
                expect(a.locator('#commerceEmpty')).to_be_visible()
                a.locator('[data-order-filter="all"]').click()
            if route=='request':
                a.locator('#request [name=topic]').fill('验收主题')
                expect(a.locator('#requestCount')).to_have_text('4 / 80')
        assert editorial_requests==[], 'non-home routes must not request editorial feed'
        a.goto(BASE+'/')
        expect(a.locator('#editorialFeedStatus')).not_to_contain_text('正在读取')
        assert len(editorial_requests)==1, 'home must request editorial feed exactly once'
        a.remove_listener('request',track_editorial)
        print('PASS route-specific editorial loading and top-aligned operator workspaces')
        print('PASS tool search and ownership filter, resource preview, order filtering and demand counter; all customer workspaces captured')
        a.goto(BASE+'/account')
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        expect(a.locator('#myToolCount')).to_have_text('1')
        expect(a.locator('#myGoodsCount')).to_have_text('1')
        a.locator('#loadHistory').click()
        expect(a.locator('#personalHistory')).to_be_visible()
        expect(a.locator('#myLibraryRows')).to_contain_text('获取：')
        expect(a.locator('#myOrderRows')).to_contain_text('暂无订单记录')
        history=a.request.get(BASE+'/api/customer/library-history').json()['items']
        assert len(history)==1 and history[0]['delivered']>0
        # Benefits: exercise actual UI and account-scoped storage, with synthetic CI-only data.
        page.goto(BASE+'/admin/benefits')
        expect(page.get_by_role('heading',name='登录经营工作台')).to_be_visible()
        page.locator('input[name=password]').fill('ci-local-test-password-123')
        with page.expect_response(lambda r:r.url==BASE+'/login' and r.request.method=='POST') as benefit_login:
            page.get_by_role('button',name='登录',exact=True).click()
        assert benefit_login.value.status==303
        expect(page).to_have_url(BASE+'/admin/evolution')
        page.goto(BASE+'/admin/benefits')
        expect(page.locator('#benefitAdmin')).to_be_visible()
        form=page.locator('#benefitForm')
        form.locator('[name=title]').fill('浏览器福利验收')
        form.locator('[name=provider]').fill('CI Example')
        form.locator('[name=summary]').fill('测试数据，不代表真实福利')
        form.locator('[name=conditions]').fill('仅供本地验收')
        form.locator('[name=source]').fill('https://example.com/official')
        form.locator('[name=claim]').fill('https://example.com/claim')
        form.locator('[name=reviewed]').check()
        form.locator('button[type=submit]').click()
        expect(page.locator('#benefitAdminList')).to_contain_text('浏览器福利验收')
        a.goto(BASE+'/benefits')
        expect(a.locator('#benefitIdentity')).to_contain_text('账号收藏')
        card=a.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')
        expect(card).to_be_visible()
        # Intercept the synthetic external destination; verify actual browser click and aggregate only.
        a.context.route('https://example.com/claim',lambda route:route.fulfill(status=200,body='CI fixture'))
        with a.expect_response(lambda r:r.url==BASE+'/api/benefits/click' and r.request.method=='POST') as click_event:
            with a.expect_popup() as popup:
                card.get_by_role('link',name='前往领取',exact=True).click()
        assert click_event.value.status==200
        popup.value.close()
        page.reload()
        expect(page.locator('#benefitAdminList')).to_contain_text('近30天记录点击：1')
        assert a.request.get(BASE+'/api/admin/benefits').status==401
        print('PASS actual outbound click, aggregate admin metric and access isolation')
        card.get_by_role('button',name='收藏',exact=True).click()
        expect(card.get_by_role('button',name='取消收藏')).to_be_visible()
        card.get_by_role('button',name='我已领取（自行标记）').click()
        expect(card.get_by_role('button',name='取消领取标记')).to_be_visible()
        a.reload()
        expect(card.get_by_role('button',name='取消收藏')).to_be_visible()
        a.locator('#benefitSearch').fill('no-matching-fixture')
        expect(a.locator('#benefitList .benefit-card')).to_have_count(0)
        a.locator('#benefitSearch').clear()
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile'),(320,740,'small')]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'benefits-'+label+'.png')
        a.set_viewport_size({'width':390,'height':844})
        a.goto(BASE+'/account')
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        print('PASS benefits operator publication, customer bookmarks, claim notes, search, reload and responsive layout')

        # Unified search and favorites use actual published catalogs and existing account stores.
        a.goto(BASE+'/search')
        expect(a.locator('#exploreAccount')).to_have_text('当前账号收藏已同步')
        expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
        a.locator('#exploreQuery').fill('浏览器福利验收')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(1)
        a.locator('#exploreType').select_option('editorial')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(0)
        a.reload()
        expect(a.locator('#exploreQuery')).to_have_value('浏览器福利验收')
        expect(a.locator('#exploreType')).to_have_value('editorial')
        expect(a.locator('#exploreAccount')).to_have_text('当前账号收藏已同步')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(0)
        a.locator('#exploreQuery').fill('可测量的工作流')
        editorial=a.locator('#exploreResults .benefit-card')
        expect(editorial).to_have_count(1)
        editorial.get_by_role('button',name='收藏',exact=True).click()
        expect(editorial.get_by_role('button',name='取消收藏')).to_be_visible()
        a.goto(BASE+'/favorites')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(2)
        expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
        expect(a.locator('#exploreResults')).to_contain_text('可测量的工作流')
        a.reload()
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(2)
        a.locator('#exploreType').select_option('editorial')
        a.locator('#exploreResults').get_by_role('button',name='取消收藏').click()
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(0)
        a.locator('#exploreType').select_option('')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(1)
        # Simulate one failing account service without exposing other users or losing the working category.
        fail_bookmarks=BASE+'/api/customer/editorial-bookmarks'
        a.route(fail_bookmarks,lambda route:route.fulfill(status=503,content_type='application/json',body='{"error":"CI outage"}'))
        a.goto(BASE+'/favorites')
        expect(a.locator('#exploreAccount')).to_contain_text('部分账号收藏暂不可用')
        expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
        expect(a.locator('#exploreResults').get_by_role('button',name='取消收藏')).to_be_enabled()
        expect(a.locator('#exploreRetry')).to_be_enabled()
        a.unroute(fail_bookmarks)
        a.locator('#exploreRetry').click()
        expect(a.locator('#exploreAccount')).to_have_text('当前账号收藏已同步')
        print('PASS partial favorites outage retains working account category and recovers')
        guest=browser.new_page()
        guest.goto(BASE+'/favorites')
        expect(guest.locator('#exploreAccount')).to_contain_text('游客模式')
        expect(guest.locator('#exploreLogin')).to_be_visible()
        expect(guest.locator('#exploreResults .benefit-card')).to_have_count(0)
        # Real browser storage failure: both entry points must retain the prior favorite state.
        guest.goto(BASE+'/search?q=浏览器福利验收')
        expect(guest.locator('#exploreAccount')).to_contain_text('游客模式')
        fixture=guest.locator('#exploreResults .benefit-card').filter(has_text='浏览器福利验收')
        expect(fixture.get_by_role('button',name='收藏',exact=True)).to_be_enabled()
        guest.evaluate("() => { Storage.prototype.setItem = function(){throw new DOMException('CI storage denied','QuotaExceededError')}; }")
        fixture.get_by_role('button',name='收藏',exact=True).click()
        expect(guest.locator('#exploreMessage')).to_contain_text('收藏未能确认保存')
        expect(fixture.get_by_role('button',name='收藏',exact=True)).to_be_visible()
        guest.goto(BASE+'/benefits')
        expect(guest.locator('#benefitIdentity')).to_contain_text('访客模式')
        fixture=guest.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')
        expect(fixture.get_by_role('button',name='收藏',exact=True)).to_be_enabled()
        guest.evaluate("() => { Storage.prototype.setItem = function(){throw new DOMException('CI storage denied','QuotaExceededError')}; }")
        fixture.get_by_role('button',name='收藏',exact=True).click()
        expect(guest.locator('#benefitMessage')).to_contain_text('本机收藏未保存')
        expect(fixture.get_by_role('button',name='收藏',exact=True)).to_be_visible()
        guest.reload()
        expect(fixture.get_by_role('button',name='收藏',exact=True)).to_be_enabled()
        guest.evaluate("() => { Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('CI denied'))}}) }")
        fixture.get_by_role('button',name='分享',exact=True).click()
        expect(guest.locator('#benefitShare')).to_be_visible()
        expect(guest.locator('#benefitShare input')).to_have_value(re.compile(r'.*/benefits\\?item=[a-f0-9-]+
        expect(guest.locator('#intelStorage')).to_contain_text('游客收藏')
        intel_save=guest.locator('#intel-1 [data-save]')
        expect(intel_save).to_be_enabled()
        guest.evaluate("() => { Storage.prototype.setItem = function(){throw new DOMException('CI storage denied','QuotaExceededError')}; }")
        intel_save.click()
        expect(guest.locator('#intelStorage')).to_contain_text('本机收藏未保存')
        expect(intel_save).to_have_attribute('aria-pressed','false')
        print('PASS guest favorites fail safely when browser storage rejects writes in all three views')
        guest.close()
        a.goto(BASE+'/search?q=装修预算')
        expect(a.locator('#exploreResults')).to_contain_text('装修预算差额表')
        a.locator('#exploreType').select_option('tool')
        a.locator('#exploreResults').get_by_role('link',name='查看详情 →').click()
        expect(a.locator('#toolSearch')).to_have_value('装修预算差额表')
        expect(a.locator('#cards')).to_contain_text('装修预算差额表')
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile'),(320,740,'small')]:
            a.set_viewport_size({'width':width,'height':height})
            a.goto(BASE+'/search')
            expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'unified-search-'+label+'.png')
        a.set_viewport_size({'width':390,'height':844})
        print('PASS unified search categories, deep links, synced favorites, guest isolation and responsive layout')

        # Withdraw while a separate visitor still holds a stale public page.
        stale=browser.new_page()
        stale.goto(BASE+'/benefits')
        stale_card=stale.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')
        expect(stale_card.get_by_role('link',name='前往领取',exact=True)).to_be_visible()
        stale_href=stale_card.get_by_role('link',name='前往领取',exact=True).get_attribute('href')
        assert stale_href.startswith('/benefits/go/')
        # Withdraw and verify private history still permits cleanup but no old claim links.
        page.locator('#benefitAdminList .benefit-card').filter(has_text='浏览器福利验收').get_by_role('button',name='撤回').click()
        expect(page.locator('#benefitAdminList')).to_contain_text('已撤回')
        with stale.expect_popup() as rejected_popup:
            stale_card.get_by_role('link',name='前往领取',exact=True).click()
        rejected=rejected_popup.value
        expect(rejected.get_by_role('heading',name='福利暂不可用')).to_be_visible()
        rejected.close()
        stale.close()
        print('PASS stale benefit link is rejected after administrator withdrawal')
        a.goto(BASE+'/benefits?view=marked')
        old=a.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')
        expect(old).to_contain_text('福利已撤回')
        expect(old.locator('a')).to_have_count(0)
        old.get_by_role('button',name='取消领取标记').click()
        expect(old).to_have_count(0)
        a.goto(BASE+'/account')
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        print('PASS withdrawn benefits remain in private history with no stale links and can be removed')

        # A second device of the same synthetic account, then atomic key rotation.
        device=browser.new_page()
        device.goto(BASE+'/account')
        expect(device.locator('#login button.primary')).to_be_enabled()
        device.locator('#loginKey').fill(key)
        device.locator('#login button.primary').click()
        expect(device.locator('#accountBadge')).to_have_text('已登录')
        assert device.request.get(BASE+'/api/customer/me').status==200
        headers={'Origin':BASE}
        assert a.request.post(BASE+'/api/customer/rotate-key',data={'access_key':'sf_'+'0'*64,'confirm':'ROTATE'},headers=headers).status==403
        assert a.request.get(BASE+'/api/customer/me').status==200
        assert device.request.get(BASE+'/api/customer/me').status==200
        a.locator('.sf-security summary').click()
        a.locator('#rotateKey [name=access_key]').fill(key)
        a.locator('#rotateKey [name=confirm]').check()
        a.once('dialog',lambda dialog:dialog.accept())
        a.locator('#rotateKey button').click()
        expect(a.locator('#notice')).to_contain_text('密钥已更新')
        expect(a.locator('#keyBox')).to_be_visible()
        new_key=a.locator('#newKey').inner_text()
        assert new_key!=key and len(new_key)==67
        assert device.request.get(BASE+'/api/customer/me').status==401
        assert device.request.get(BASE+'/api/customer/library-history').status==401
        assert device.request.post(BASE+'/api/customer/login',data={'access_key':key},headers=headers).status==401
        assert a.request.get(BASE+'/api/customer/me').status==200
        assert a.request.get(BASE+'/api/customer/library-history').json()['items']==history
        a.locator('#hideKey').click()
        expect(a.locator('#newKey')).to_have_text('')
        assert device.request.post(BASE+'/api/customer/login',data={'access_key':new_key},headers=headers).status==200
        device.close()
        key=new_key
        print('PASS private library history, wrong old key rejection, atomic key rotation and old device revocation')
        a.set_viewport_size({'width':1440,'height':1080})
        capture(a,'home-account-member-desktop.png')
        a.set_viewport_size({'width':390,'height':844})
        capture(a,'home-account-member-mobile.png')
        # Delete only the temporary test account created in this browser run.
        a.locator('.danger summary').click()
        a.locator('#deleteAccount [name=access_key]').fill(key)
        a.locator('#deleteAccount [name=confirm]').check()
        a.once('dialog',lambda dialog:dialog.accept())
        a.locator('#deleteAccount button').click()
        expect(a.locator('#notice')).to_contain_text('账号已删除')
        expect(a.locator('#accountBadge')).to_have_text('游客')
        assert a.request.get(BASE+'/api/customer/me').status==401
        assert a.request.get(BASE+'/api/customer/library-history').status==401
        expect(a.locator('#myLibraryRows')).to_be_empty()
        response=a.request.post(BASE+'/api/customer/login',data={'access_key':key},headers={'Origin':BASE})
        assert response.status==401
        print('PASS logout, login persistence, account deletion and deleted credential rejection')
        browser.close()
if __name__=='__main__':main()
))
        guest.locator('#benefitShareClose').click()
        expect(guest.locator('#benefitShare')).to_be_hidden()
        print('PASS share clipboard denial offers selectable fallback')
        guest.goto(BASE+'/insights')
        expect(guest.locator('#intelStorage')).to_contain_text('游客收藏')
        intel_save=guest.locator('#intel-1 [data-save]')
        expect(intel_save).to_be_enabled()
        guest.evaluate("() => { Storage.prototype.setItem = function(){throw new DOMException('CI storage denied','QuotaExceededError')}; }")
        intel_save.click()
        expect(guest.locator('#intelStorage')).to_contain_text('本机收藏未保存')
        expect(intel_save).to_have_attribute('aria-pressed','false')
        print('PASS guest favorites fail safely when browser storage rejects writes in all three views')
        guest.close()
        a.goto(BASE+'/search?q=装修预算')
        expect(a.locator('#exploreResults')).to_contain_text('装修预算差额表')
        a.locator('#exploreType').select_option('tool')
        a.locator('#exploreResults').get_by_role('link',name='查看详情 →').click()
        expect(a.locator('#toolSearch')).to_have_value('装修预算差额表')
        expect(a.locator('#cards')).to_contain_text('装修预算差额表')
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile'),(320,740,'small')]:
            a.set_viewport_size({'width':width,'height':height})
            a.goto(BASE+'/search')
            expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'unified-search-'+label+'.png')
        a.set_viewport_size({'width':390,'height':844})
        print('PASS unified search categories, deep links, synced favorites, guest isolation and responsive layout')

        # Withdraw while a separate visitor still holds a stale public page.
        stale=browser.new_page()
        stale.goto(BASE+'/benefits')
        stale_card=stale.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')
        expect(stale_card.get_by_role('link',name='前往领取',exact=True)).to_be_visible()
        stale_href=stale_card.get_by_role('link',name='前往领取',exact=True).get_attribute('href')
        assert stale_href.startswith('/benefits/go/')
        # Withdraw and verify private history still permits cleanup but no old claim links.
        page.locator('#benefitAdminList .benefit-card').filter(has_text='浏览器福利验收').get_by_role('button',name='撤回').click()
        expect(page.locator('#benefitAdminList')).to_contain_text('已撤回')
        with stale.expect_popup() as rejected_popup:
            stale_card.get_by_role('link',name='前往领取',exact=True).click()
        rejected=rejected_popup.value
        expect(rejected.get_by_role('heading',name='福利暂不可用')).to_be_visible()
        rejected.close()
        stale.close()
        print('PASS stale benefit link is rejected after administrator withdrawal')
        a.goto(BASE+'/benefits?view=marked')
        old=a.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')
        expect(old).to_contain_text('福利已撤回')
        expect(old.locator('a')).to_have_count(0)
        old.get_by_role('button',name='取消领取标记').click()
        expect(old).to_have_count(0)
        a.goto(BASE+'/account')
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        print('PASS withdrawn benefits remain in private history with no stale links and can be removed')

        # A second device of the same synthetic account, then atomic key rotation.
        device=browser.new_page()
        device.goto(BASE+'/account')
        expect(device.locator('#login button.primary')).to_be_enabled()
        device.locator('#loginKey').fill(key)
        device.locator('#login button.primary').click()
        expect(device.locator('#accountBadge')).to_have_text('已登录')
        assert device.request.get(BASE+'/api/customer/me').status==200
        headers={'Origin':BASE}
        assert a.request.post(BASE+'/api/customer/rotate-key',data={'access_key':'sf_'+'0'*64,'confirm':'ROTATE'},headers=headers).status==403
        assert a.request.get(BASE+'/api/customer/me').status==200
        assert device.request.get(BASE+'/api/customer/me').status==200
        a.locator('.sf-security summary').click()
        a.locator('#rotateKey [name=access_key]').fill(key)
        a.locator('#rotateKey [name=confirm]').check()
        a.once('dialog',lambda dialog:dialog.accept())
        a.locator('#rotateKey button').click()
        expect(a.locator('#notice')).to_contain_text('密钥已更新')
        expect(a.locator('#keyBox')).to_be_visible()
        new_key=a.locator('#newKey').inner_text()
        assert new_key!=key and len(new_key)==67
        assert device.request.get(BASE+'/api/customer/me').status==401
        assert device.request.get(BASE+'/api/customer/library-history').status==401
        assert device.request.post(BASE+'/api/customer/login',data={'access_key':key},headers=headers).status==401
        assert a.request.get(BASE+'/api/customer/me').status==200
        assert a.request.get(BASE+'/api/customer/library-history').json()['items']==history
        a.locator('#hideKey').click()
        expect(a.locator('#newKey')).to_have_text('')
        assert device.request.post(BASE+'/api/customer/login',data={'access_key':new_key},headers=headers).status==200
        device.close()
        key=new_key
        print('PASS private library history, wrong old key rejection, atomic key rotation and old device revocation')
        a.set_viewport_size({'width':1440,'height':1080})
        capture(a,'home-account-member-desktop.png')
        a.set_viewport_size({'width':390,'height':844})
        capture(a,'home-account-member-mobile.png')
        # Delete only the temporary test account created in this browser run.
        a.locator('.danger summary').click()
        a.locator('#deleteAccount [name=access_key]').fill(key)
        a.locator('#deleteAccount [name=confirm]').check()
        a.once('dialog',lambda dialog:dialog.accept())
        a.locator('#deleteAccount button').click()
        expect(a.locator('#notice')).to_contain_text('账号已删除')
        expect(a.locator('#accountBadge')).to_have_text('游客')
        assert a.request.get(BASE+'/api/customer/me').status==401
        assert a.request.get(BASE+'/api/customer/library-history').status==401
        expect(a.locator('#myLibraryRows')).to_be_empty()
        response=a.request.post(BASE+'/api/customer/login',data={'access_key':key},headers={'Origin':BASE})
        assert response.status==401
        print('PASS logout, login persistence, account deletion and deleted credential rejection')
        browser.close()
if __name__=='__main__':main()
