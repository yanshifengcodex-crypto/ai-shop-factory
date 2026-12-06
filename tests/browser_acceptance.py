"""Real Chromium UI flow; all records are synthetic CI data, not commercial results."""
import os,threading,tempfile,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import app
def main():
    with tempfile.TemporaryDirectory() as d:
        app.DB=Path(d)/'test.db'
        os.environ.update(SHOP_REQUIRE_AUTH='1',SHOP_PASSWORD='ci-browser-only')
        server=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        output=Path('browser-artifact');output.mkdir(exist_ok=True)
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch()
                context=browser.new_context(http_credentials={'username':'shop','password':'ci-browser-only'},viewport={'width':1440,'height':1000},accept_downloads=True)
                page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                page.goto('http://127.0.0.1:'+str(server.server_port))
                expect(page.locator('#health')).to_have_text('离线模式')
                page.locator('#pilot').click()
                expect(page.locator('#title')).to_have_text('收房问题整改台账')
                expect(page.locator('#plan')).to_contain_text('经营者录入')
                page.screenshot(path=str(output/'workbench.png'),full_page=True)
                page.locator('[data-tab=review]').click()
                for k in ('original','quality','claims','platform'):page.locator('#approve [name='+k+']').check()
                page.locator('#approve button').click()
                expect(page.locator('#download')).to_be_visible()
                with page.expect_download() as dl:page.locator('#download').click()
                bundle=Path(d)/'product.zip';dl.value.save_as(bundle)
                with zipfile.ZipFile(bundle) as z:
                    assert 'defect_tracker.html' in z.namelist() and 'guide.pdf' in z.namelist()
                    z.extract('defect_tracker.html',d)
                page.locator('[data-tab=metrics]').click()
                page.locator('#importCommissions textarea').fill('platform,settlement_id,status,amount\n夸克,CI-001,pending,12.50\n')
                page.locator('#importCommissions [name=confirmed]').check();page.locator('#importCommissions button').click()
                expect(page.locator('#commissionResult')).to_contain_text('待结算 ¥12.5')
                page.set_viewport_size({'width':390,'height':844})
                page.screenshot(path=str(output/'mobile-workbench.png'),full_page=True)
                # Local file is the actual exported customer asset.
                tracker=context.new_page();tracker.on('pageerror',lambda e:errors.append(str(e)))
                tracker.goto((Path(d)/'defect_tracker.html').as_uri())
                tracker.locator('[name=room]').fill('测试卧室');tracker.locator('[name=location]').fill('测试窗框')
                tracker.locator('[name=description]').fill('CI 合成记录，不是实际房屋数据')
                tracker.locator('#entry button').first.click()
                expect(tracker.locator('#all')).to_have_text('1')
                tracker.reload();expect(tracker.locator('#all')).to_have_text('1')
                tracker.get_by_role('button',name='编辑',exact=True).click()
                tracker.locator('[name=status]').select_option('已关闭');tracker.locator('#entry button').first.click()
                expect(tracker.locator('#closed')).to_have_text('1')
                tracker.locator('#filter').select_option('待反馈');expect(tracker.locator('#list')).to_contain_text('暂无')
                tracker.locator('#filter').select_option('')
                with tracker.expect_download() as dl:tracker.locator('#json').click()
                backup=Path(d)/'backup.json';dl.value.save_as(backup)
                assert 'CI 合成记录' in backup.read_text(encoding='utf-8')
                tracker.screenshot(path=str(output/'customer-tool.png'),full_page=True)
                assert not errors,errors
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join(3)
if __name__=='__main__':main()
