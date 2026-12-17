"""Exercise actual Chromium form POST, cookie, API write, refresh and logout."""
import re
import json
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
        # Actual authenticated review workspace with empty real local inventory.
        page.get_by_role('link',name='AI 图文审核 ↗').click()
        expect(page.get_by_role('heading',name='AI 图文审核')).to_be_visible()
        expect(page.locator('#reviewStatus')).to_contain_text('共 0 条')
        assert page.request.get(BASE+'/api/admin/experience/inventory?state=pending').status==200
        page.locator('#reviewState').select_option('all')
        expect(page.locator('#reviewStatus')).to_contain_text('共 0 条')
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            page.set_viewport_size({'width':width,'height':height})
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(page,'operator-experience-'+label+'.png')
        page.set_viewport_size({'width':1440,'height':1080})
        # Actual served script, client validation and request/response handling.
        # Network fixtures do not send real mail.
        page.goto(BASE+'/admin/email-check')
        expect(page.locator('#emailCheckStatus')).to_contain_text('准备就绪')
        expect(page.locator('link[href^="/design-v1.css"],link[href^="/store.css"]')).to_have_count(0)
        expect(page.locator('link[href="/v8-core.css?v=8.6.3"]')).to_have_count(1)
        for width,height in [(320,740),(390,844),(1440,1080)]:
            page.set_viewport_size({'width':width,'height':height})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            expect(page.locator('[data-op="email-register"]')).to_be_visible()
        send=page.locator('[data-op="email-register"]')
        expect(send).to_be_enabled()
        send.click()
        expect(page.locator('#emailCheckStatus')).to_contain_text('有效的测试邮箱')
        page.locator('#emailCheck [name=email]').fill('browser-fixture@example.com')
        send.click()
        expect(page.locator('#emailCheckStatus')).to_contain_text('请先勾选')
        page.locator('#emailCheck [name=agree]').check()
        send.click()
        expect(page.locator('#emailCheckStatus')).to_contain_text('12至128位')
        page.locator('#emailCheck [name=password]').fill('synthetic-test-password-123')
        requests=[]
        def simulate_email(route):
            requests.append(route.request.post_data_json)
            route.fulfill(status=202,content_type='application/json',body='{"accepted":true}')
        endpoint=BASE+'/api/admin/email-check/email-register'
        page.route(endpoint,simulate_email)
        send.click()
        expect(page.locator('#emailCheckStatus')).to_contain_text('尚未确认投递')
        assert len(requests)==1 and requests[0]['agree'] is True
        page.unroute(endpoint)
        page.route(endpoint,lambda r:r.fulfill(status=400,content_type='application/json',body='{"error":"邮件请求未被认证服务接受","provider_code":"email_address_invalid"}'))
        send.click()
        expect(page.locator('#emailCheckStatus')).to_contain_text('email_address_invalid')
        page.unroute(endpoint)
        expect(send).to_be_enabled()
        print('PASS email acceptance browser script and explicit validation and response')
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
        expect(page.locator('.sf-ops-hero-title h2')).to_have_text('双循环经营')
        expect(page.locator('link[href^="/design-v1.css"],link[href^="/store.css"]')).to_have_count(0)
        expect(page.locator('link[href="/operations.css?v=8.6.2"]')).to_have_count(1)
        assert page.locator('.ops-shell .ops-sidebar').evaluate("n=>getComputedStyle(n).backgroundColor")=='rgb(250, 250, 252)'
        assert page.locator('.ops-sidebar .sf-nav-icon').first.evaluate("n=>getComputedStyle(n).color")=='rgb(105, 69, 165)'
        expect(page.locator('.sf-step-icon svg')).to_have_count(12)
        expect(page.locator('.sf-metric-icon svg')).to_have_count(4)
        expect(page.locator('.v2-ops-status-title')).to_have_text('运行状态')
        expect(page.locator('.ops-hero .sf-ops-history')).to_be_visible()
        import hashlib
        from pathlib import Path
        # Verify the actual V8 assets against their checked-out bytes; retired files must not be served.
        for asset in ('waikuai-v8-art.svg','waikuai-ribbon.svg','waikuai-icon.svg','sidedo-wordmark.svg','duoyu.svg'):
            resp=page.request.get(BASE+'/'+asset)
            assert resp.status==200 and 'image/svg+xml' in resp.headers.get('content-type',''),asset
            assert hashlib.sha256(resp.body()).digest()==hashlib.sha256((Path(__file__).with_name('public')/asset).read_bytes()).digest(),asset
        for asset in ["design-v1.css","design-v4.css","store.css","desk-illustration.svg","approved-hero.webp","approved-ops-hero.webp","approved-thumbs.webp","v4-book.webp","v4-brand.webp","v4-hero.webp","v4-video.webp","v4-workflow.webp","waikuai-art-crop.webp","waikuai-hero.svg","awesome.js","awesome.css"]:
            assert not (Path(__file__).with_name('public')/asset).exists(),asset
            resp=page.request.get(BASE+'/'+asset,max_redirects=0)
            assert resp.status==404 and 'location' not in resp.headers,asset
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
                label_text=page.locator('[data-nav="'+section+'"]').inner_text().strip()
                expect(view.get_by_role('heading',level=1)).to_have_text(label_text)
                expect(page).to_have_title(label_text+' · 外快 · 经营工作台')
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
        for label in ('AI 图文审核 ↗','福利管理 ↗','邮箱验收 ↗','用户商城 ↗'):
            expect(page.get_by_role('link',name=label,exact=True)).to_be_visible()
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
        cross_site=page.request.post(BASE+'/api/admin/editorial/publish',data={'id':article_id,'source_checked':True,'claims_checked':True,'rights_checked':True,'quality_checked':True},headers={'Origin':'https://example.org'})
        assert cross_site.status==403 and cross_site.json()['error']=='来源验证失败'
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
        visitor.locator('#edition-'+article_id+' .sf-editorial-title').click()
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
        expect(a.locator('.nav .brand')).to_have_accessible_name('外快首页')
        expect(a.locator('.nav .brand img[src="/waikuai-ribbon.svg?v=7"]')).to_be_visible()
        expect(a.locator('.sf-wordmark')).to_have_attribute('alt','外快')
        expect(a.locator('.sd-rail')).to_be_hidden()
        expect(a.locator('.wk-v8-feature-link')).to_have_attribute('href','/research')
        expect(a.locator('.sf-duoyu-hero h1')).to_have_text('今天，有什么值得做？')
        assert a.locator('.wk-v9-intro').evaluate("n=>n.getBoundingClientRect().height<300")
        assert a.locator('#homeResearch').evaluate("n=>!!(n.compareDocumentPosition(document.querySelector('.wk-v9-brand-note')) & Node.DOCUMENT_POSITION_FOLLOWING)")
        assert a.locator('.sf-duoyu-copy > p').evaluate('(el) => getComputedStyle(el).color') == 'rgb(98, 98, 103)'
        assert a.locator('.nav .brand img[src="/waikuai-ribbon.svg?v=7"]').evaluate('(el) => getComputedStyle(el).filter') == 'none'
        expect(a.locator('link[rel=icon]')).to_have_attribute('href','/waikuai-icon.svg?v=7')
        icon=a.request.get(BASE+'/waikuai-icon.svg')
        assert icon.ok and 'image/svg+xml' in icon.headers.get('content-type','') and '外快 WAIKUAI' in icon.text()
        assert a.locator('.v4-hero-actions .primary').evaluate('(el) => getComputedStyle(el).backgroundColor') == 'rgb(29, 29, 31)'
        assert a.locator('.nav .brand img[src="/waikuai-ribbon.svg?v=7"]').evaluate("n=>n.complete && n.naturalWidth>0")
        a.locator('#duoyuHello').scroll_into_view_if_needed()
        expect(a.locator('#duoyuHello img')).to_be_visible()
        a.wait_for_function("document.querySelector('#duoyuHello img')?.naturalWidth > 0")
        expect(a.locator('.nav nav a')).to_have_text(['发现', '副业库', '免费领', '学点啥', '资料库'])
        assert a.locator('.nav nav [aria-current=page]').count()==0
        assert a.locator('.sf-nav-account').evaluate("n=>n.getBoundingClientRect().height>=40")
        a.locator('#duoyuHello').click()
        expect(a.locator('#duoyuMessage')).to_contain_text('我是外快')
        a.locator('.sf-skip-link').focus()
        a.keyboard.press('Enter')
        assert a.evaluate("document.activeElement.id==='sf-main'")
        a.goto(BASE+'/')
        action=a.locator('.sf-home-search button.primary')
        box=action.bounding_box()
        a.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
        a.mouse.down()
        a.wait_for_function("getComputedStyle(document.querySelector('.sf-home-search button.primary')).transform !== 'none'")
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
        assert a.locator('#homeResearch').evaluate("n=>n.getBoundingClientRect().top<innerHeight*.70")
        print('PASS V9 content-first mobile layout')
        print('PASS V1.1 sticky navigation, current page, 44px touch target, keyboard skip link, press feedback, reduced motion and 320px layout')
        expect(a.locator('.intel-home-item')).to_have_count(6)
        expect(a.locator('.intel-home-item .sf-illustration svg')).to_have_count(6)
        expect(a.locator('.intel-home-item .sf-illustration[data-art]')).to_have_count(6)
        assert a.locator('.intel-home-item .sf-illustration').first.evaluate("n=>getComputedStyle(n).display==='none'")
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
        expect(a.locator('.sf-home-quicklinks a')).to_have_text(['副业库', '免费领', '学点啥', '实用工具', '我的收藏'])
        expect(a.locator('.sf-home-quicklinks a svg')).to_have_count(5)
        assert a.locator('.sf-home-quicklinks').evaluate('n=>n.scrollWidth<=n.clientWidth+1')
        assert a.locator('.sf-home-quicklinks a').evaluate_all("links=>links.map(x=>x.getAttribute('href'))")==['/source-links','/benefits','/insights?category=guide','/tools','/favorites']
        expect(a.locator('#homeSearchQuery')).to_be_visible()
        a.locator('#duoyuHello').scroll_into_view_if_needed()
        a.wait_for_function("document.querySelector('#duoyuHello img')?.naturalWidth > 0")
        assert a.locator('#duoyuHello img').evaluate("n=>n.naturalWidth>0 && n.getAttribute('src')==='/waikuai-v8-art.svg?v=8.1'")
        expect(a.locator('.nav nav a[href="/orders"]')).to_have_count(0)
        expect(a.locator('.nav nav a[href="/admin"]')).to_have_count(0)
        assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        # Locator.evaluate uses DevTools evaluation rather than unsafe-eval in the page.
        hero = a.locator('#duoyuHello img')
        def expect_hero_source(suffix, width=None):
            for _ in range(60):
                state = hero.evaluate("n => ({src:n.currentSrc, complete:n.complete, width:n.naturalWidth})")
                if state['src'].endswith(suffix) and state['complete'] and state['width'] > 0 and (width is None or state['width'] == width):
                    return
                a.wait_for_timeout(100)
            raise AssertionError(f'Hero image did not decode expected {suffix}: {state}')
        expect_hero_source('/waikuai-v8-art.svg?v=8.1')
        a.evaluate('window.scrollTo(0,0)')
        capture(a,'home-mobile.png')
        a.set_viewport_size({'width':1440,'height':1080})
        expect_hero_source('/waikuai-v8-art.svg?v=8.1', 760)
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
        a.set_viewport_size({'width':390,'height':844})
        a.goto(BASE+'/resources')
        expect(a).to_have_url(BASE+'/resources')
        expect(a.locator('.sf-resource-tabs a[href="/benefits"]')).to_be_visible()
        a.goto(BASE+'/')
        a.locator('.sf-home-quicklinks a[href="/source-links"]').click()
        expect(a).to_have_url(BASE+'/source-links')
        expect(a.get_by_role('heading',name='副业库',exact=True)).to_be_visible()
        for path in ('/handbook.js','/handbook.css'):
            assert a.request.get(BASE+path).ok, ('public handbook asset',path)
        expect(a.locator('#handbookStatus')).not_to_have_text('正在读取来源目录…',timeout=12000)
        a.goto(BASE+'/insights')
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
        a.route('**/api/customer/catalog?identity=1',lambda route:route.fulfill(status=503,content_type='application/json',body='{"error":"本地故障注入"}'))
        a.goto(BASE+'/account')
        expect(a.locator('#accountRetry')).to_be_visible()
        expect(a.locator('#catalogConnection')).to_be_visible()
        expect(a.locator('#register button.primary')).to_be_disabled()
        expect(a.locator('#login button.primary')).to_be_disabled()
        a.unroute('**/api/customer/catalog?identity=1')
        requests=[]
        a.on('request',lambda r:requests.append(r.url) if r.url==BASE+'/api/customer/catalog?identity=1' else None)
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
        assert a.locator('#guest').evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length===2")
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
        a.set_viewport_size({'width':1440,'height':1080})
        first.get_by_role('button',name='查看资料详情').click()
        expect(a.locator('.sd-material-index')).to_be_visible()
        expect(a.locator('.sd-material-index [aria-current=page]')).to_be_visible()
        expect(a.locator('#goodsCards .card')).to_have_count(1)
        assert a.evaluate("new URL(location.href).searchParams.get('kit')")==kit
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
        capture(a,'v5-material-detail-desktop.png')
        a.set_viewport_size({'width':390,'height':844})
        expect(a.locator('.sd-material-index')).to_be_hidden()
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
        first.get_by_role('link',name='免费阅读完整指南').click()
        expect(a.locator('h1')).to_be_visible()
        expect(a.get_by_role('heading',name='完整实操指南')).to_be_visible()
        expect(a.locator('link[href^="/v8-core.css"]')).to_have_count(1)
        expect(a.locator('link[href^="/design-v1.css"],link[href^="/design-v4.css"],link[href^="/store.css"]')).to_have_count(0)
        assert a.locator('.sf-product-section').count() >= 4
        assert a.locator('.sf-product-limits tbody tr').count() >= 4
        expect(a.get_by_role('heading',name='可直接使用的行动表')).to_be_visible()
        expect(a.locator('.nav nav a')).to_have_count(5)
        expect(a.locator('.nav nav a[href="/resources"]')).to_be_visible()
        expect(a.locator('.nav a[href="/search"]')).to_be_visible()
        expect(a.locator('.nav .brand')).to_have_accessible_name('外快首页')
        expect(a.locator('.nav nav [aria-current=page]')).to_have_attribute('href','/resources')
        expect(a.locator('.sf-nav-account')).to_be_visible()
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile')]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(a,'home-product-'+label+'.png')
        a.get_by_role('link',name='领取可保存的资料包').click()
        expect(a.locator('#goodsClearFocus')).to_be_visible()
        expect(a.locator('#goodsCards .card')).to_have_count(1)
        assert a.locator('#goodsCards .card').first.get_attribute('data-kit')==kit
        a.locator('#goodsCards .card').first.get_by_role('button',name='免费领取').click()
        expect(a.locator('#my')).to_be_visible()
        expect(a.locator('#notice')).to_contain_text('继续领取资料')
        assert a.evaluate("new URL(location.href).searchParams.get('kit')") == kit
        a.reload(wait_until='domcontentloaded')
        expect(a.locator('#my')).to_be_visible()
        expect(a.locator('#accountBadge')).to_have_text('游客')
        for width in (320,390):
            a.set_viewport_size({'width':width,'height':844})
            emblem=a.locator('.sf-account-intro .duoyu-kicker img')
            expect(emblem).to_be_visible()
            assert emblem.evaluate("(img)=>Math.abs(img.getBoundingClientRect().width-32)<1")
            assert a.locator('.sf-account-intro .duoyu-kicker').evaluate("(el)=>el.getBoundingClientRect().height<80")
            assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
        a.set_viewport_size({'width':390,'height':844})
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
        bookmark_device.goto(BASE+'/insights?category=saved',wait_until='domcontentloaded')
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
        expect(a.locator('#goodsCards .card')).to_have_count(1)
        card=a.locator('#goodsCards .card').first
        expect(card).to_have_attribute('data-kit',kit)
        expect(card.get_by_role('button',name='免费领取')).to_be_visible()
        card.get_by_role('button',name='免费领取').click()
        expect(a.locator('#goodsMsg')).to_contain_text('领取成功')
        expect(a.locator('#myGoodsCount')).to_have_text('1')
        a.locator('#goodsClearFocus').click()
        a.locator('[data-goods-filter="claimed"]').click()
        expect(a.locator('#goodsCards .card')).to_have_count(1)
        expect(a.locator('#goodsCards .sf-kit-state')).to_have_text('已领取')
        # V1.2 exposes online reader plus MD, CSV and versioned ZIP.
        expect(a.locator('#goodsCards .sf-kit-downloads button')).to_have_count(4)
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
        # Verify the actual browser download using Python's independent ZIP implementation.
        import zipfile, json
        with a.expect_download() as zip_download:
            card.get_by_role('button',name='下载完整资料包 (.zip)',exact=True).click()
        assert zip_download.value.suggested_filename.endswith('.zip')
        with zipfile.ZipFile(zip_download.value.path()) as archive:
            assert archive.testzip() is None
            assert set(archive.namelist())=={'guide.md','actions.csv','manifest.json'}
            assert archive.read('guide.md')==guide_download.value.path().read_bytes()
            assert archive.read('actions.csv')==csv_download.value.path().read_bytes()
            assert json.loads(archive.read('manifest.json'))['id']==kit
        expect(a.locator('#goodsMsg')).to_contain_text('完整资料包')
        print('PASS original kit actual ZIP download and independent unzip/CRC validation')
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
        a.locator('#cards .card').filter(has_text='收房整改清单').locator('button').click()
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
        trial=browser.new_page(viewport={'width':320,'height':740})
        trial.goto(BASE+'/tools')
        expect(trial.locator('#quickBudget')).to_have_count(0)
        expect(trial.locator('#cards .card').first).to_be_visible()
        assert trial.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        trial.close()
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
        expect(a.locator('#myOrderRows')).to_have_count(0)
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
        detail_url=card.get_by_role('link',name='查看详情').get_attribute('href')
        benefit_detail=a.context.new_page(viewport={'width':320,'height':740},reduced_motion='reduce')
        benefit_detail.goto(BASE+detail_url)
        expect(benefit_detail.locator('#benefitList .benefit-detail-card .wk-benefit-facts')).to_contain_text('仅供本地验收')
        expect(benefit_detail.locator('.wk-benefit-detail-action a')).to_have_text('前往领取')
        expect(benefit_detail.locator('.benefit-catalog-toolbar')).to_be_hidden()
        expect(benefit_detail.locator('#benefitShowAll')).to_be_visible()
        assert benefit_detail.evaluate('document.documentElement.scrollWidth<=innerWidth')
        capture(benefit_detail,'benefits-v93-detail-mobile.png')
        benefit_detail.close()
        card.get_by_role('button',name='收藏',exact=True).click()
        expect(card.get_by_role('button',name='取消收藏')).to_be_visible()
        card.get_by_role('button',name='我已领取（自行标记）').click()
        expect(card.get_by_role('button',name='取消领取标记')).to_be_visible()
        a.reload()
        expect(card.get_by_role('button',name='取消收藏')).to_be_visible()
        a.locator('#benefitSearch').fill('no-matching-fixture')
        expect(a.locator('#benefitEmptyHelp')).to_be_visible()
        expect(a.locator('#benefitClearFilters')).to_be_visible()
        expect(a.locator('#benefitEmptyHelp a[href^="/tools"]')).to_be_visible()
        expect(a.locator('#benefitList .benefit-card')).to_have_count(0)
        a.locator('#benefitSearch').clear()
        a.locator('#benefitSearch').fill('浏览器 验收')
        expect(a.locator('#benefitList .benefit-card').filter(has_text='浏览器福利验收')).to_be_visible()
        a.locator('#benefitSearch').clear()
        for width,height,label in [(1440,1080,'desktop'),(390,844,'mobile'),(320,740,'small')]:
            a.set_viewport_size({'width':width,'height':height})
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            assert a.locator('.benefit-search-field').evaluate("n=>{const a=n.querySelector('svg').getBoundingClientRect(),b=n.querySelector('input').getBoundingClientRect();return getComputedStyle(n).display==='flex'&&Math.abs((a.top+a.bottom)/2-(b.top+b.bottom)/2)<=2&&a.right<=b.left&&b.width>=80}")
            capture(a,'benefits-'+label+'.png')
        a.set_viewport_size({'width':390,'height':844})
        a.goto(BASE+'/account')
        expect(a.locator('#accountBadge')).to_have_text('已登录')
        a.locator('[data-account-jump="sd-account-settings"]').click()
        expect(a.locator('#sd-account-settings')).to_be_focused()
        expect(a.locator('#member')).to_be_visible()
        assert a.evaluate("document.body.dataset.storeView")=='my'
        print('PASS benefits operator publication, customer bookmarks, claim notes, search, reload and responsive layout')

        # All public sections expose the same primary navigation and a search shortcut.
        nav_paths=['/','/source-links','/benefits','/insights?category=guide','/resources']
        for route in ['/','/benefits','/insights','/resources','/tools','/account','/orders','/search','/favorites']:
            a.set_viewport_size({'width':320,'height':740})
            a.goto(BASE+route)
            assert a.locator('.nav nav a').evaluate_all("(links) => links.map(a=>a.getAttribute('href'))")==nav_paths
            expect(a.locator('.nav a[href="/search"]')).to_be_visible()
            assert a.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        a.set_viewport_size({'width':390,'height':844})
        print('PASS consistent navigation across all nine public routes at 320px')
        # Check the actual loaded CSS even when the local upstream fixture has no catalog rows.
        # An isolated temporary DOM probe measures the same selectors; no production data is written.
        for route, selector, klass in [('/source-links','#handbookDirectory','handbook-card'),('/insights','#learnLibrary','learn-card')]:
            a.set_viewport_size({'width':320,'height':740})
            a.goto(BASE+route)
            spacing=a.locator(selector).evaluate("(root,klass)=>{const probe=document.createElement('article');probe.className=klass;root.append(probe);const n=parseFloat(getComputedStyle(probe).paddingLeft);probe.remove();return n}",klass)
            assert spacing>=18,(route,spacing)
        a.set_viewport_size({'width':390,'height':844})
        print('PASS mobile catalog card padding in loaded production styles')
        # V9.2: isolated catalog data exercises evidence filters and real source fields.
        opportunity=browser.new_page(viewport={'width':320,'height':740},reduced_motion='reduce')
        source={'name':'ch0001.md','title':'验收原文','category':'tech','summary':'来源摘要','audience':'开发者','risk':'需核对许可'}
        reviewed={'name':'ch0002.md','title':'验收分析','category':'service','summary':'来源摘要','experience':{'title':'审核导读','editorial_version':1,'audience':'小团队','deliverable':'可编辑台账','cost':'先用免费功能试做'}}
        requests=[]
        def opportunity_catalog(route):
            requests.append(route.request.url)
            route.fulfill(status=200,content_type='application/json',body=json.dumps({'items':[source,reviewed],'total':2,'next_offset':None,'status':{'full_articles':2,'synced':1}}))
        opportunity.route('**/api/handbook?*',opportunity_catalog)
        opportunity.goto(BASE+'/source-links')
        expect(opportunity.locator('.handbook-card')).to_have_count(2)
        expect(opportunity.locator('[data-article="ch0001.md"]')).to_contain_text('未独立核验')
        expect(opportunity.locator('[data-article="ch0002.md"]')).to_contain_text('可编辑台账')
        opportunity.locator('[data-evidence-filter=reviewed]').click()
        expect(opportunity.locator('.handbook-card:visible')).to_have_count(1)
        expect(opportunity.locator('#handbookMatches')).to_contain_text('当前显示 1 篇')
        assert len(requests)==1
        opportunity.reload()
        expect(opportunity.locator('[data-evidence-filter=reviewed]')).to_have_attribute('aria-pressed','true')
        expect(opportunity.locator('.handbook-card:visible')).to_have_count(1)
        opportunity.locator('[data-evidence-filter=source]').click()
        expect(opportunity.locator('.handbook-card:visible')).to_contain_text('验收原文')
        opportunity.locator('[data-evidence-filter=all]').click()
        assert opportunity.evaluate('document.documentElement.scrollWidth<=innerWidth')
        capture(opportunity,'home-v92-opportunities-mobile.png')
        opportunity.set_viewport_size({'width':1440,'height':1080})
        capture(opportunity,'home-v92-opportunities-desktop.png')
        opportunity.close()
        print('PASS V9.2 opportunity evidence filters, field display and URL recovery')

        # Unified search and favorites use actual published catalogs and existing account stores.
        a.goto(BASE+'/search')
        expect(a.locator('#exploreAccount')).to_have_text('账号福利与手记已同步；副业原文和教程为本机收藏')
        expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
        a.locator('#exploreQuery').fill('浏览器福利验收')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(1)
        a.locator('#exploreType').select_option('editorial')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(0)
        a.reload()
        expect(a.locator('#exploreQuery')).to_have_value('浏览器福利验收')
        expect(a.locator('#exploreType')).to_have_value('editorial')
        expect(a.locator('#exploreAccount')).to_have_text('账号福利与手记已同步；副业原文和教程为本机收藏')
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
        a.set_viewport_size({'width':1440,'height':1080})
        a.locator('#exploreResults .benefit-card').filter(has_text='可测量的工作流').get_by_role('button',name='预览摘要').click()
        expect(a.locator('.sd-preview')).to_be_visible()
        expect(a.locator('.sd-preview h2')).to_contain_text('可测量的工作流')
        expect(a.locator('.sd-preview').get_by_role('link',name='打开完整内容 →')).to_be_visible()
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
        capture(a,'v5-favorites-preview-desktop.png')
        a.locator('.sd-preview').get_by_role('button',name='关闭预览').click()
        expect(a.locator('.sd-preview')).to_be_hidden()
        a.set_viewport_size({'width':390,'height':844})
        a.reload()
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(2)
        a.locator('#exploreType').select_option('editorial')
        a.locator('#exploreResults').get_by_role('button',name='取消收藏').click()
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(0)
        a.locator('#exploreType').select_option('')
        expect(a.locator('#exploreResults .benefit-card')).to_have_count(1)
        # A failed editorial API must not hide an authenticated benefit category.
        fail_bookmarks=BASE+'/api/customer/editorial-bookmarks'
        a.route(fail_bookmarks,lambda route:route.fulfill(status=503,content_type='application/json',body='{"error":"CI outage"}'))
        a.goto(BASE+'/favorites')
        expect(a.locator('#exploreAccount')).to_contain_text('部分账号收藏暂不可用')
        expect(a.locator('#exploreResults')).to_contain_text('浏览器福利验收')
        expect(a.locator('#exploreResults').get_by_role('button',name='取消收藏')).to_be_enabled()
        expect(a.locator('#exploreRetry')).to_be_enabled()
        a.unroute(fail_bookmarks)
        a.locator('#exploreRetry').click()
        expect(a.locator('#exploreAccount')).to_have_text('账号福利与手记已同步；副业原文和教程为本机收藏',timeout=15000)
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
        share_value=guest.locator('#benefitShare input').input_value()
        assert share_value.startswith(BASE+'/benefits?item=') and len(share_value.rsplit('=',1)[-1])==36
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
        # Actual bundled Chinese lesson; device bookmark stays separate from account stores.
        learner=browser.new_page(viewport={'width':1440,'height':900})
        learner.goto(BASE+'/search?type=learn&q=用%20AI%20写出能交付的商品文案')
        lesson=learner.locator('#exploreResults .benefit-card').filter(has_text='用 AI 写出能交付的商品文案')
        expect(lesson).to_have_count(1)
        lesson.get_by_role('button',name='收藏',exact=True).click()
        expect(lesson.get_by_role('button',name='取消收藏')).to_be_visible()
        learner.goto(BASE+'/favorites?type=learn')
        expect(learner.locator('#exploreResults .benefit-card')).to_have_count(1)
        learner.locator('#exploreResults').get_by_role('button',name='取消收藏').click()
        expect(learner.locator('#exploreResults .benefit-card')).to_have_count(0)
        learner.close()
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
        assert a.locator('.sf-member-links').evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length===2")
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
        page.goto(BASE+'/admin/evolution#production',wait_until='domcontentloaded')
        expect(page.locator('#factoryReviewCount')).to_contain_text('已加载：',timeout=20000)
        page.get_by_text('新建原创资料',exact=True).click()
        create=page.locator('#factoryCreate')
        create.locator('[name=title]').fill('浏览器验收资料')
        create.locator('[name=summary]').fill('用于验证人工创建资料入库和审核发布。')
        create.locator('[name=limitations]').fill('仅在隔离的验收环境使用。')
        create.locator('[name=steps]').fill('目标｜写出本次要完成的步骤和验收标准。\n成本｜登记计划用时、费用和可以接受的上限。\n执行｜记录实际完成的步骤及遇到的问题。\n复盘｜核对实际结果与目标并记录下一步。')
        with page.expect_response(lambda r:r.url==BASE+'/api/admin/goods/draft' and r.request.method=='POST',timeout=20000) as draft_response:
            create.get_by_role('button',name='保存待审草稿').click()
        assert draft_response.value.ok, draft_response.value.text()
        expect(page.locator('#factoryMsg')).to_contain_text('已保存待审草稿',timeout=20000)
        page.locator('#factoryReviewFilter').select_option('draft')
        card=page.locator('#factoryGoods article').filter(has_text='浏览器验收资料')
        expect(card).to_have_attribute('data-goods-state','draft')
        expect(card.locator('.sf-review-table table tbody tr').first).to_be_visible()
        expect(page.locator('#factoryReviewCount')).to_contain_text('待审核')
        page.locator('#factoryReviewFilter').select_option('')
        expect(card).to_contain_text('待审核')
        for checkbox in card.get_by_role('checkbox').all():
            checkbox.check()
        card.get_by_role('button',name='审核并发布').click()
        expect(card).to_contain_text('已发布')
        card.get_by_role('checkbox').check()
        card.get_by_role('button',name='停止新领取').click()
        expect(card).to_contain_text('已停止新领取')
        print('PASS operator browser creates, reviews, publishes and withdraws original material')
        # V8 research UI fixture: intercept only this isolated browser, never create public records.
        research=browser.new_page(viewport={'width':390,'height':844})
        item={'id':'opp-ci-visual-reader','title':'验收用研究：从问题到可交付成果','summary':'仅用于本地浏览器布局及反馈测试，不代表真实副业机会。','editorial_version':1,'markdown':'## 实操过程\n\n第一步：核对需求。\n\n## 使用边界\n\n此内容仅为测试。','images':[]}
        research.route('**/api/opportunities?offset=*',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps({'items':[item],'next_offset':None})))
        research.route('**/api/experience/public?id=opp-ci-visual-reader',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps({'experience':item})))
        research.route('**/api/opportunities/feedback',lambda route:route.fulfill(status=503,content_type='application/json',body='{}'))
        research.goto(BASE+'/research')
        expect(research.locator('.wk-research-card')).to_have_count(1)
        expect(research.locator('.wk-research-card .wk-editorial-type')).to_be_visible()
        expect(research.locator('.wk-research-card .wk-editorial-cover img')).to_have_count(0)
        capture(research,'research-list-mobile.png')
        research.locator('.wk-research-card').click()
        expect(research.locator('#researchReader h1')).to_have_text(item['title'])
        expect(research.locator('link[href^="/handbook.css"]')).to_have_count(0)
        expect(research.locator('#researchProgress')).to_be_visible()
        expect(research.locator('.wk-article-header h1')).to_have_text(item['title'])
        expect(research.locator('.wk-reader-layout .handbook-markdown')).to_have_count(1)
        toc=research.locator('.wk-reader-toc')
        expect(toc).to_be_visible()
        assert not toc.evaluate('n=>n.open')
        toc.locator('summary').click()
        expect(toc.locator('nav a')).to_have_count(2)
        toc.locator('nav a').last.click()
        expect(research.locator('#wk-analysis-section-2')).to_be_focused()
        research.set_viewport_size({'width':1440,'height':1080})
        research.wait_for_function("document.querySelector('.wk-reader-toc')?.open && getComputedStyle(document.querySelector('.wk-reader-toc')).position==='sticky'")
        assert research.evaluate('document.documentElement.scrollWidth<=innerWidth')
        research.set_viewport_size({'width':390,'height':844})
        research.wait_for_function("!document.querySelector('.wk-reader-toc')?.open")
        vote=research.locator('[data-vote=useful]')
        vote.click()
        expect(research.locator('.wk-research-feedback [role=status]')).to_contain_text('暂未提交成功')
        expect(vote).to_have_attribute('aria-pressed','false')
        expect(vote).to_be_enabled()
        research.unroute('**/api/opportunities/feedback')
        research.route('**/api/opportunities/feedback',lambda route:route.fulfill(status=200,content_type='application/json',body='{"state":"recorded","vote":"useful"}'))
        vote.click()
        expect(vote).to_have_attribute('aria-pressed','true')
        expect(research.locator('.wk-research-feedback [role=status]')).to_contain_text('已记录')
        for width,height,label in [(390,844,'mobile'),(1440,1080,'desktop')]:
            research.set_viewport_size({'width':width,'height':height})
            assert research.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            capture(research,'research-reader-'+label+'.png')
        research.evaluate('window.scrollTo(0,0)')
        capture(research,'research-v91-reader-desktop-top.png')
        research.reload()
        expect(vote).to_have_attribute('aria-pressed','true')
        research.close()
        print('PASS V8 research reader and feedback failure/retry/receipt with isolated mocked network')
        # Article retry preserves the public-only boundary, with isolated GET responses.
        retry_reader=browser.new_page(viewport={'width':320,'height':740},reduced_motion='reduce')
        read_calls=[]
        def article_retry(route):
            read_calls.append(route.request.url)
            if len(read_calls)==1:
                route.fulfill(status=503,content_type='application/json',body='{}')
            else:
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'experience':item}))
        retry_reader.route('**/api/experience/public?id=opp-ci-visual-reader',article_retry)
        retry_reader.goto(BASE+'/research?id=opp-ci-visual-reader')
        expect(retry_reader.locator('#researchRetry')).to_be_visible()
        expect(retry_reader.locator('#researchReader')).to_be_hidden()
        retry_reader.locator('#researchRetry').click()
        expect(retry_reader.locator('#researchReader h1')).to_have_text(item['title'])
        expect(retry_reader.locator('#researchRetry')).to_be_hidden()
        expect(retry_reader.locator('.wk-research-feedback')).to_have_count(1)
        assert retry_reader.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert len(read_calls)==2
        retry_reader.close()
        # Catalog failure/recovery, loaded-only filtering, duplicate IDs and pagination.
        directory=browser.new_page(viewport={'width':320,'height':740})
        calls=[]
        second=dict(item,id='opp-ci-second-page',title='表格整理实操',summary='仅隔离测试')
        def catalog_retry(route):
            calls.append(route.request.url)
            if len(calls)==1:
                route.fulfill(status=503,content_type='application/json',body='{}')
            elif 'offset=0' in route.request.url:
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'items':[item,item,{'id':'invalid','title':'非法编号'}],'next_offset':20}))
            else:
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'items':[item,second],'next_offset':None}))
        directory.route('**/api/opportunities?offset=*',catalog_retry)
        directory.goto(BASE+'/research')
        expect(directory.locator('#researchStatus')).to_contain_text('读取失败')
        expect(directory.locator('#researchMore')).to_have_text('重试加载')
        directory.locator('#researchMore').click()
        expect(directory.locator('.wk-research-card')).to_have_count(1)
        expect(directory.locator('#researchMore')).to_have_text('加载更多')
        directory.locator('#researchSearch').fill('表格')
        expect(directory.locator('.wk-research-card:visible')).to_have_count(0)
        expect(directory.locator('#researchStatus')).to_contain_text('仅搜索已加载')
        directory.locator('#researchMore').click()
        expect(directory.locator('.wk-research-card')).to_have_count(2)
        expect(directory.locator('.wk-research-card:visible')).to_have_count(1)
        expect(directory.locator('#researchMore')).to_be_hidden()
        directory.locator('#researchClear').click()
        expect(directory.locator('.wk-research-card:visible')).to_have_count(2)
        expect(directory.locator('#researchSearch')).to_be_focused()
        assert directory.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert len(calls)==3
        capture(directory,'research-search-small.png')
        directory.close()
        print('PASS research catalog retry, dedup, loaded search and 320px controls')
        # Isolated mock of the public catalog: no writes, no fake production article.
        shelf=browser.new_page(viewport={'width':320,'height':740},reduced_motion='reduce')
        shelf_item={'id':'opp-ci-shelf-test','title':'测试用原创研究','summary':'仅用于首页展示验收。','editorial_version':1}
        good=dict(shelf_item,id='opp-ci-cover-good',title='测试用实图封面',cover={'url':'/api/experience/image/opp-ci-cover-good/1/'+'a'*64,'alt':'隔离测试图'})
        bad=dict(shelf_item,id='opp-ci-cover-bad',title='测试用失效封面',cover={'url':'/api/experience/image/opp-ci-cover-bad/1/'+'b'*64,'alt':'隔离失效测试图'})
        shelf.route('**/api/experience/image/opp-ci-cover-good/1/*',lambda route:route.fulfill(status=200,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#dddddd"/></svg>'))
        shelf.route('**/api/experience/image/opp-ci-cover-bad/1/*',lambda route:route.fulfill(status=404,body='not found'))
        shelf_calls=[]
        def shelf_catalog(route):
            shelf_calls.append(route.request.url)
            if len(shelf_calls)==1:
                route.fulfill(status=503,content_type='application/json',body='{}')
            else:
                route.fulfill(status=200,content_type='application/json',body=json.dumps({'items':[shelf_item,None,shelf_item,good,bad,{'id':'invalid','title':'不应显示'}],'next_offset':None}))
        shelf.route('**/api/opportunities?offset=0',shelf_catalog)
        shelf.goto(BASE+'/')
        expect(shelf.locator('#homeResearchRetry')).to_be_visible()
        expect(shelf.locator('#homeResearchStatus')).to_contain_text('暂时无法连接')
        shelf.locator('#homeResearchRetry').click()
        expect(shelf.locator('#homeResearchRetry')).to_be_hidden()
        assert len(shelf_calls)==2
        expect(shelf.locator('#homeResearchCards .wk-home-research-card')).to_have_count(3)
        expect(shelf.locator('#homeResearchCards a').first).to_have_attribute('href','/research?id=opp-ci-shelf-test')
        expect(shelf.locator('#homeResearchCards h3').first).to_have_text(shelf_item['title'])
        assert shelf.locator('.sf-home-quicklinks').evaluate('n=>n.scrollWidth<=n.clientWidth+1')
        assert shelf.evaluate('document.documentElement.scrollWidth<=innerWidth')
        expect(shelf.locator('.wk-home-research-card').first.locator('.wk-editorial-type')).to_be_visible()
        expect(shelf.locator('.wk-home-research-card').first.locator('img')).to_have_count(0)
        goodcard=shelf.locator('.wk-home-research-card').nth(1)
        goodcard.scroll_into_view_if_needed()
        expect(goodcard.locator('img')).to_be_visible()
        expect(goodcard.locator('img')).not_to_have_attribute('data-pending','true')
        assert goodcard.locator('img').evaluate('n=>n.complete&&n.naturalWidth>0')
        expect(goodcard.locator('.wk-editorial-type')).to_be_hidden()
        badcard=shelf.locator('.wk-home-research-card').nth(2)
        badcard.scroll_into_view_if_needed()
        expect(badcard.locator('img')).to_have_count(0)
        expect(badcard.locator('.wk-editorial-type')).to_be_visible()
        # Missing cover is a compact typographic strip; verified evidence remains 16:9.
        assert shelf.locator('.wk-home-research-card .wk-editorial-cover').first.evaluate("n=>n.clientWidth/n.clientHeight>2")
        assert goodcard.locator('.wk-editorial-cover').evaluate("n=>Math.abs(n.clientWidth/n.clientHeight-16/9)<.05")
        assert shelf.locator('.wk-home-research-card').first.evaluate("n=>n.querySelector('h3').getBoundingClientRect().top<n.querySelector('.wk-editorial-cover').getBoundingClientRect().top")
        assert shelf.locator('.wk-research-shelf .section-head').evaluate("n=>getComputedStyle(n).flexDirection==='row'")
        shelf.evaluate('window.scrollTo(0,0)')
        capture(shelf,'home-v9-research-shelf-mobile.png')
        shelf.set_viewport_size({'width':1440,'height':1080})
        assert shelf.evaluate('document.documentElement.scrollWidth<=innerWidth')
        capture(shelf,'home-v9-research-shelf-desktop.png')
        shelf.close()
        empty_shelf=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
        empty_shelf.route('**/api/opportunities?offset=0',lambda route:route.fulfill(status=200,content_type='application/json',body='{"items":[],"next_offset":null}'))
        empty_shelf.goto(BASE+'/')
        expect(empty_shelf.locator('#homeResearchStatus')).to_have_text('暂无已审核发布的原创研究。')
        expect(empty_shelf.locator('#homeResearchCards .wk-home-research-card')).to_have_count(0)
        expect(empty_shelf.locator('#homeResearchRetry')).to_be_hidden()
        empty_shelf.close()
        print('PASS V8.4 published research shelf, ID filtering and compact 320px shortcuts with isolated mock')
        # Reproducible cold-context lab measurements. No user telemetry, real feedback, or production writes.
        # A fixed post-load observation window is not a field Web Vitals measurement or an INP estimate.
        perf=[]
        for width,height,device in [(390,844,'mobile-viewport'),(1440,1080,'desktop-viewport')]:
            for path in ('/','/resources','/research'):
                context=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
                lab=context.new_page()
                lab.add_init_script("""(() => {
                    const m=window.__wkLab={lcp:null,cls:0,longTasks:0,types:[]};
                    for(const type of ['largest-contentful-paint','layout-shift','longtask']){
                        if(!window.PerformanceObserver?.supportedEntryTypes?.includes(type))continue;
                        m.types.push(type);
                        new PerformanceObserver(list=>{for(const e of list.getEntries()){
                            if(type==='largest-contentful-paint')m.lcp=e.startTime;
                            else if(type==='layout-shift'&&!e.hadRecentInput)m.cls+=e.value;
                            else if(type==='longtask')m.longTasks++;
                        }}).observe({type,buffered:true});
                    }
                })()""")
                response=lab.goto(BASE+path,wait_until='load',timeout=15000)
                assert response and response.ok,(path,device)
                lab.evaluate('document.fonts.ready')
                lab.wait_for_timeout(600)
                values=lab.evaluate("""() => {
                    const n=performance.getEntriesByType('navigation')[0],p=performance.getEntriesByName('first-contentful-paint')[0],r=performance.getEntriesByType('resource'),m=window.__wkLab;
                    return {dom_content_loaded_ms:Math.round(n.domContentLoadedEventEnd),load_ms:Math.round(n.loadEventEnd),fcp_ms:p?Math.round(p.startTime):null,lcp_observed_ms:m.lcp===null?null:Math.round(m.lcp),layout_shift_observed:m.types.includes('layout-shift')?Number(m.cls.toFixed(4)):null,long_tasks_observed:m.types.includes('longtask')?m.longTasks:null,resource_requests:r.length,transfer_bytes:n.transferSize+r.reduce((sum,x)=>sum+x.transferSize,0),viewport_width:innerWidth,document_width:document.documentElement.scrollWidth}
                }""")
                assert values['document_width']<=values['viewport_width'],(path,device,values)
                perf.append({'route':path,'device':device,**values})
                context.close()
        print('WAIKUAI LOCAL PERFORMANCE '+json.dumps({'environment':'isolated Chromium, cold browser context, local worker, no throttling, reduced motion','observation_ms_after_load_and_fonts':600,'field_metrics':False,'measurements':perf},ensure_ascii=False),flush=True)
        browser.close()
if __name__=='__main__':main()
