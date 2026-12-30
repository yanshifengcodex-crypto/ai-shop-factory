"""Isolated actual browser search + SEO regression. Synthetic fixtures only."""
import os, subprocess, tempfile, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
port=18473
with tempfile.TemporaryDirectory(prefix='wk-search-') as temp:
    db=str(Path(temp)/'local.sqlite')
    code=r"""
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {openDB} from './domestic/sqlite.mjs';
const DB=openDB(process.argv[1]),url='http://127.0.0.1:18473',research='isolated-research-token-123456789012',review='isolated-review-token-12345678901234',env={DB,SHOP_PASSWORD:'isolated-local-password-123456',SHOP_RESEARCH_TOKEN:research,SHOP_INDEPENDENT_REVIEW_TOKEN:review,SHOP_INDEPENDENT_REVIEW:'1'};
const send=(path,data,token)=>worker.fetch(new Request(url+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)}),env);
const primary='https://example.org/synthetic-source';
for(const [id,title,body,status] of [
 ...Array.from({length:24},(_,i)=>['opp-aa-fixture-'+String(i).padStart(2,'0'),'普通合成练习'+i,'仅供本地合成测试，非经营数据。','approved']),
 ['opp-zz-target-old','合成测试：薄荷便签，独特标题','合成测试内容。独特正文词语星河边界。<script>alert(1)</script>','approved'],
 ['opp-private-draft','隐藏草稿独特关键词','仅供本地未审核测试。','draft'],
 ['opp-revoked-review','隐藏撤回独特关键词','仅供本地撤回测试。','revoked']
]){
 const register=await send('/api/research/opportunity-source',{schema_version:1,id,title,primary_url:primary,discovered_day:new Date().toISOString().slice(0,10),evidence_urls:[primary,'https://example.net/synthetic'],research_summary:'Synthetic isolated local browser acceptance fixture, no real demand.'},research);
 const r=await register.json();assert.equal(r.state,'stored-private-source',JSON.stringify(r));
 const draft={schema_version:3,kind:'opportunity',source_id:id,source_sha:r.source_sha,source_url:primary,editorial_version:1,title,markdown:'## 本地测试\n\n'+body+'\n\n本段明确为测试环境的合成内容，不包含实际用户或交易。'};
 const saved=await(await send('/api/research/experience',draft,research)).json();assert.equal(saved.state,'stored-draft',id+' '+JSON.stringify(saved));
 if(status==='draft')continue;
 const packet={id,version:1,digest:saved.digest,decision:'approve',note:'Synthetic isolated local fixture review',checks:{source:true,claims:true,rights:true,quality:true}};
 assert.equal((await send('/api/review/experience',packet,review)).status,200);
 if(id==='opp-zz-target-old')await DB.prepare("UPDATE sf_experience_reviews SET reviewed=1 WHERE id=?").bind(id).run();
 if(status==='revoked')assert.equal((await send('/api/review/experience',{...packet,decision:'revoke'},review)).status,200);
}
DB.close();
"""
    subprocess.run(['node','--input-type=module','-e',code,db],cwd=root,check=True)
    env={"PATH":os.environ["PATH"],"HOME":temp,"PORT":str(port),"SHOP_PASSWORD":"isolated-local-password-123456","SHOP_DB":db,"SHOP_MARKET_SCAN":"off","SHOP_COLD_RESEARCH":"off","SHOP_COLD_START":"off","SHOP_CRON":"off"}
    server=subprocess.Popen(['node',str(root/'domestic/server.mjs')],cwd=root,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    base=f'http://127.0.0.1:{port}'
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(**({"executable_path":os.environ["CHROMIUM"]} if os.getenv("CHROMIUM") else {}),args=['--no-sandbox'])
            context=browser.new_context(viewport={'width':390,'height':844})
            request=context.request
            for i in range(40):
                try:
                    if request.get(base+'/health',timeout=1000).ok:break
                except Exception:time.sleep(.2)
            page=context.new_page()
            page.goto(base+'/research')
            expect(page.locator('#researchList a')).to_have_count(20)
            assert page.get_by_text('合成测试：薄荷便签，独特标题').count()==0
            page.locator('#researchSearch').fill('薄荷便签')
            expect(page.get_by_text('合成测试：薄荷便签，独特标题')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.screenshot(path=str(root/'research-growth-search-mobile.png'))
            page.get_by_text('合成测试：薄荷便签，独特标题').click()
            expect(page.locator('#researchReader h1')).to_have_text('合成测试：薄荷便签，独特标题')
            expect(page.locator('#researchReader')).to_contain_text('独特正文词语星河边界')
            assert page.locator('script').filter(has_text='alert(1)').count()==0
            assert page.locator('link[rel=canonical]').get_attribute('href')==base+'/research?id=opp-zz-target-old'
            expect(page.get_by_text('开始免费首单练习')).to_have_count(1)
            page.goto(base+'/search?q='+ '星河边界'+'&type=research')
            expect(page.get_by_text('合成测试：薄荷便签，独特标题')).to_be_visible(timeout=30000)
            page.locator('#exploreQuery').fill('隐藏草稿独特关键词')
            expect(page.locator('#exploreStatus')).not_to_contain_text('正在搜索',timeout=30000)
            assert page.get_by_text('隐藏草稿独特关键词',exact=True).count()==0
            page.locator('#exploreQuery').fill('隐藏撤回独特关键词')
            expect(page.locator('#exploreStatus')).not_to_contain_text('正在搜索',timeout=30000)
            assert page.get_by_text('隐藏撤回独特关键词',exact=True).count()==0
            page.set_viewport_size({'width':1440,'height':1000})
            page.locator('#exploreQuery').fill('合成测试:薄荷便签,独特标题')
            expect(page.get_by_text('合成测试：薄荷便签，独特标题',exact=True)).to_be_visible(timeout=30000)
            page.screenshot(path=str(root/'research-growth-search-desktop.png'))
            assert request.get(base+'/research?id=opp-private-draft').status==404
            assert request.get(base+'/research?id=opp-revoked-review').status==404
            sitemap=request.get(base+'/sitemap.xml').text()
            assert 'opp-zz-target-old' in sitemap and 'opp-private-draft' not in sitemap and 'opp-revoked-review' not in sitemap
            browser.close()
            print('PASS real local browser: low-ranked article search, body matches, desktop/mobile, SSR, link to guest practice, draft/revoke isolation, sitemap')
    finally:
        server.terminate()
        try:server.wait(timeout=5)
        except subprocess.TimeoutExpired:server.kill()
