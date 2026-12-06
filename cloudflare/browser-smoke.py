"""Exercise actual Chromium form POST, cookie, API write, refresh and logout."""
from playwright.sync_api import sync_playwright,expect
BASE='http://127.0.0.1:18765'
def main():
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page()
        page.goto(BASE+'/')
        expect(page.get_by_role('heading',name='登录商品工厂')).to_be_visible()
        page.locator('input[name=password]').fill('ci-local-test-password-123')
        with page.expect_response(lambda r:r.url==BASE+'/login' and r.request.method=='POST') as login:
            page.get_by_role('button',name='登录',exact=True).click()
        assert login.value.status==303,login.value.status
        expect(page.locator('#new')).to_be_visible()
        page.locator('#new [name=topic]').fill('浏览器验收（合成数据）')
        page.locator('#new [name=audience]').fill('测试用户')
        page.locator('#new [name=problem]').fill('验证登录和数据库写入')
        page.locator('#new button').click()
        expect(page.locator('#topic')).to_have_text('浏览器验收（合成数据）')
        page.reload()
        expect(page.locator('#projects')).to_contain_text('浏览器验收（合成数据）')
        page.get_by_role('button',name='退出登录').click()
        expect(page.get_by_role('heading',name='登录商品工厂')).to_be_visible()
        assert page.request.get(BASE+'/api/projects').status==401
        browser.close()
if __name__=='__main__':main()
