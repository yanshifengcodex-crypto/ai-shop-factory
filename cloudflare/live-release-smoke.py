"""Public release verification. Read-only guest plus one isolated, cleaned-up legacy test account."""
import json
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from content_acceptance import evaluate_day, due_days, evaluate_operating_records
from playwright.sync_api import sync_playwright, expect

BASE = 'https://ai-shop-factory.yanshifengcodex.workers.dev'
RELEASE = re.search(r"ui_release:'([^']+)'", Path('cloudflare/worker.mjs').read_text()).group(1)
EMAIL_ACCEPTANCE_REVISION = int(re.search(r'email_acceptance_revision:(\d+)', Path('cloudflare/worker.mjs').read_text()).group(1))
EXPECTED_SKILL_RELEASE = json.loads(Path('cloudflare/wrangler.jsonc').read_text())['vars'].get('SHOP_SKILL_RELEASE')
EXPECT_MATERIAL_INBOX = json.loads(Path('cloudflare/wrangler.jsonc').read_text())['vars'].get('SHOP_SKILL_MATERIAL_INBOX') == '1'
EXPECT_RADAR = json.loads(Path('cloudflare/wrangler.jsonc').read_text())['vars'].get('SHOP_RADAR_BENEFITS') == '1'
EXPECT_PDF_REVIEW = json.loads(Path('cloudflare/wrangler.jsonc').read_text())['vars'].get('SHOP_PUBLISHER_PDF_REVIEW') == '1'
DEST = Path('live-release-evidence')
DEST.mkdir(exist_ok=True)
report = {'release': RELEASE, 'pages': [], 'checks': [], 'provider_flags': {}}

def record(name, result='pass'):
    report['checks'].append({'name': name, 'result': result})
    print(name, result, flush=True)

with sync_playwright() as p:
    req = p.request.new_context(base_url=BASE, timeout=12000)
    for attempt in range(24):
        try:
            health = req.get('/health')
            assert health.ok
            h = health.json()
            assert h['ui_release'] == RELEASE and h['revision'] == 'dual-v9', h
            assert h.get('email_acceptance_revision') == EMAIL_ACCEPTANCE_REVISION, h
            assert h.get('public_experience_revision') == 3, h
            assert h.get('chatgpt_collection_mode')=='chatgpt-only' and h.get('legacy_catalog_autonomous_enabled') is False, 'ChatGPT-only deployment not verified'
            assert h.get('content_ingest_revision',0) >= 3 and h.get('content_batch_review_revision') == 1, h
            if EXPECT_RADAR:
                assert h.get('radar_benefits_revision', 0) >= 12 and h.get('radar_benefits_enabled') is True, h
            if EXPECT_MATERIAL_INBOX:
                assert h.get('material_inbox_revision') == 2, h
            if EXPECT_PDF_REVIEW:
                assert h.get('pdf_delivery_revision') == 1, h
                assert h.get('publisher_pdf_review_enabled') is True, h
            if EXPECTED_SKILL_RELEASE:
                assert h.get('skill_release') == EXPECTED_SKILL_RELEASE, h
            assert all(h.get(k) is True for k in ('ok', 'configured', 'db_bound', 'assets_bound'))
            break
        except Exception as e:
            print('Release probe', attempt+1, str(e)[:200], flush=True)
            if attempt == 23:
                raise
            time.sleep(8)
    record(f'deployed release {RELEASE}, email acceptance revision {EMAIL_ACCEPTANCE_REVISION}')
    control_response=req.get('/api/collection/status')
    assert control_response.ok
    control=control_response.json()
    assert control.get('collection_mode')=='chatgpt-only' and control.get('legacy_autonomous_enabled') is False
    assert control.get('interval_seconds')==36000
    assert {x['target'] for x in control['targets']}=={'radar','handbook','learn:first-order','learn:virtual-product','learn:video-workflow','learn:xhs-handbook'}
    assert all(x['enabled'] for x in control['targets'])
    report['chatgpt_collection']=control
    (DEST/'chatgpt-collection.json').write_text(json.dumps(control,ensure_ascii=False,indent=2),encoding='utf-8')
    print('CHATGPT ONLY PRODUCTION STATUS',json.dumps(control,ensure_ascii=False),flush=True)
    record('ChatGPT-only production mode and six targets')
    assert req.post('/api/research/catalog-refresh',data={}).status==401
    record('anonymous catalog refresh rejected')
    for path in ['/api/customer/me', '/api/admin/benefits', '/api/customer/entries?product=sidebudget']:
        assert req.get(path).status == 401, path
    record('anonymous private API rejected')
    for path in ('/api/research/inbox','/api/research/material-inbox','/api/admin/content/review','/api/review/content'):
        assert req.post(path,data={},headers={'Origin':BASE}).status==401,path
    assert req.get('/api/admin/content/queue').status==401
    record('new content ingestion and batch review reject anonymous access')
    assert req.get('/orders', max_redirects=0).headers.get('location') == '/account'
    for path in ('login', 'register', 'email-link', 'rotate-key'):
        assert req.post('/api/customer/' + path, data={}, headers={'Origin': BASE}).status == 403, path
    record('legacy login and orders removed from the live user journeys')
    # This file was uploaded and downloaded through the live operator console.
    pdf_hash = '9bb2838c0aca1f8b5386136bb61235e8705585076468b5fc8dd1561f6d9208a6'
    private_file = req.get('/api/admin/library/file/' + pdf_hash, max_redirects=0)
    assert private_file.status == 401, private_file.status
    record('anonymous Worker PDF download rejected (HTTP 401)')

    storage_origin = 'https://aedntklzkqaltjgbysxz.supabase.co'
    object_path = '/sidedo-private-materials/review/' + pdf_hash + '.pdf'
    for access in ('public', 'authenticated'):
        direct_file = req.get(storage_origin + '/storage/v1/object/' + access + object_path, max_redirects=0)
        assert direct_file.status in (400, 401, 403, 404), (access, direct_file.status)
        assert not direct_file.body().startswith(b'%PDF-'), access
        record(f'anonymous Supabase {access} PDF download rejected (HTTP {direct_file.status})')
    timings = {}
    for path in ('/api/customer/catalog?identity=1', '/api/editorial', '/api/benefits'):
        samples = []
        for _ in range(3):
            start = time.perf_counter()
            assert req.get(path).ok, path
            samples.append(round((time.perf_counter() - start) * 1000))
        timings[path] = sorted(samples)
    report['public_api_milliseconds'] = timings
    print('Real public API latency, 3 requests in ms', timings, flush=True)
    cat = req.get('/api/customer/catalog').json()
    assert {'sidebudget', 'sidecheck', 'home', 'renovation'} <= {x['id'] for x in cat['products']}
    for path in ['/api/benefits', '/api/editorial']:
        assert isinstance(req.get(path).json()['items'], list), path
    published_editorial = req.get('/api/editorial').json()['items'][:1]
    report['provider_flags'] = {k: cat.get(k) for k in ('auth_mode','email_auth_ready','email_delete_ready','registration_open','checkout_configured')}
    if json.loads(Path('cloudflare/wrangler.jsonc').read_text())['vars'].get('SHOP_AUTH_MODE') == 'email':
        assert cat.get('auth_mode') == 'email'
        assert all(cat.get(flag) is True for flag in ('email_auth_ready', 'email_delete_ready', 'registration_open'))
    print('Actual provider flags', report['provider_flags'], flush=True)
    record('public catalog and API')
    # Production Skill acceptance: never count local database tests or GitHub files as live ingestion.
    inbox = json.loads(Path('docs/ops-agent/inbox/2026-12-09.json').read_text(encoding='utf-8'))
    target_day = inbox['day']
    skill = {'day': target_day, 'status_http': None, 'receipt': None, 'expected': {}, 'public_matches': {}}
    try:
        status = req.get('/api/editorial/skill-status', max_redirects=0)
        skill['status_http'] = status.status
        if status.ok:
            payload = status.json()
            skill['enabled'] = payload.get('enabled') is True
            skill['schedule_utc'] = payload.get('schedule_utc')
            skill['reviewed_release'] = payload.get('reviewed_release')
            skill['receipt'] = next((r for r in payload.get('runs', []) if r.get('day') == target_day), None)
    except Exception as error:
        skill['status_error'] = type(error).__name__
    editorial_items = req.get('/api/editorial').json()['items']
    benefits = req.get('/api/benefits').json()
    if EXPECT_RADAR:
        radar = {}
        for _ in range(30):
            req.get('/api/benefits?limit=1') # ordinary read triggers due refresh, not a write endpoint
            status = req.get('/api/benefits/sync-status')
            if status.ok:
                radar = status.json()
                if radar.get('synced') and radar.get('reset_completed'):
                    break
            time.sleep(3)
        benefits = req.get('/api/benefits').json()
        report['radar_benefits'] = radar
        (DEST/'radar-sync.json').write_text(json.dumps({'status':radar,'public_count':len(benefits.get('items',[])),'catalog_source':benefits.get('catalog_source')},ensure_ascii=False,indent=2),encoding='utf-8')
        assert radar.get('enabled') is True and radar.get('synced'), ('Freebie Radar sync', radar)
        assert radar.get('reset_revision') == 11 and radar.get('reset_completed',0)>0, ('Radar reset not yet committed',radar)
        assert radar['reset_removed'] >= 0 and radar['reset_retained'] >= 0
        assert radar.get('arrival_tracking_revision') == 1 and isinstance(radar.get('new_today'),int) and radar['new_today'] >= 0
        assert all(x['category'] in ('ai','cloud','software') for x in benefits['items'])
        record('One-time focused Radar inventory rebuild receipt')
        assert radar['platform_entries'] + radar['pending_entries'] == radar['available']
        assert radar.get('mode') == 'incremental' and radar['stored'] >= radar['available'] >= len(benefits['items']) > 0
        assert radar['imported'] <= radar['fetched'] <= radar['reported']
        assert benefits['catalog_source'] == radar['source']
        assert all(item['source'] == radar['source'] for item in benefits['items'])
        record('Freebie Radar public snapshot and D1 sync receipt')
        discovery = req.get('/api/benefits?limit=24').json()
        assert discovery['total'] >= len(discovery['items']) > 0 and len(discovery['items']) <= 24
        if discovery['next_offset'] is not None:
            next_page = req.get('/api/benefits?limit=24&offset='+str(discovery['next_offset'])).json()
            assert not {x['id'] for x in discovery['items']} & {x['id'] for x in next_page['items']}
        for kind, prefix in [('free','上游标为直接免费。'),('conditional','上游标为有条件免费。')]:
            result = req.get('/api/benefits?kind='+kind+'&limit=24').json()
            assert all(x['conditions'].startswith(prefix) for x in result['items'])
        today = req.get('/api/benefits?period=today&limit=24').json()
        midnight = int((time.time()+28800)//86400)*86400-28800
        assert all(x['reviewed'] >= midnight for x in today['items'])
        expiry = req.get('/api/benefits?period=expiring&limit=24').json()
        assert all(x['expires'] and time.time() < x['expires'] <= time.time()+7*86400 for x in expiry['items'])
        record('Freebie Radar discovery filters and database pagination')
        ranked = req.get('/api/benefits?sort=popular&limit=24').json()
        counts = [x['clicks_7d'] for x in ranked['items']]
        assert all(x > 0 for x in counts) and counts == sorted(counts,reverse=True)
        assert ranked['total'] >= len(counts)
        record('Freebie Radar real-click popularity ranking (zero traffic allowed)')
        saved_sample = benefits['items'][-1]['id']
        lookup = req.get('/api/benefits?ids='+saved_sample).json()
        assert [x['id'] for x in lookup['items']] == [saved_sample] and lookup['unavailable'] == []
        record('Cross-page guest favorite lookup')
        for channel, cats in [('ai',{'ai'}),('side',{'cloud','software'})]:
            scoped=req.get('/api/benefits?channel='+channel+'&limit=24').json()
            assert all(x['category'] in cats for x in scoped['items'])
        assert radar['schedule_utc'] is None and radar['retry_schedule_utc'] is None and radar['legacy_autonomous_enabled'] is False
        record('Focused AI and side-business channels and ChatGPT-only schedule configuration')
    if h.get('handbook_enabled'):
        assert h.get('handbook_revision',0)>=5, h
        handbook = {}
        for _ in range(30):
            resp = req.get('/api/handbook')
            if resp.ok:
                handbook = resp.json()
                if handbook.get('items') and handbook.get('status',{}).get('transport')=='archive':
                    break
            time.sleep(3)
        (DEST/'handbook-sync.json').write_text(json.dumps(handbook,ensure_ascii=False,indent=2),encoding='utf-8')
        assert handbook.get('items'), ('Handbook real source catalog not yet populated', handbook.get('status'))
        hs=handbook['status']
        assert hs['indexed'] >= hs['available'] >= len(handbook['items']) > 0
        assert all(x['url'].startswith('https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/') for x in handbook['items'])
        first=handbook['items'][0]
        filtered=req.get('/api/handbook?category='+first['category']).json()
        assert filtered['total']>0 and all(x['category']==first['category'] for x in filtered['items'])
        assert hs.get('transport')=='archive' and hs.get('full_articles',0)>0, hs
        detail=req.get('/api/handbook?id='+first['name']).json()['items'][0]
        assert isinstance(detail.get('markdown'),str) and len(detail['markdown'])>len(first['summary'])
        rights=req.get('/api/handbook?license=1').json()
        assert 'Apache License' in rights['license'] and 'Version 2.0' in rights['license']
        hand_control=req.get('/api/handbook/status').json()
        assert hand_control['schedule_utc'] is None and hand_control['legacy_autonomous_enabled'] is False
        print('Handbook real sync receipt',json.dumps(hs,ensure_ascii=False),flush=True)
        record('Handbook real database-backed source directory')
    if h.get('learn_revision',0)>=2:
        lesson_response=req.get('/learn-lessons-v1.json')
        assert lesson_response.ok
        lessons=lesson_response.json()
        assert lessons['language']=='zh-CN' and len(lessons['lessons'])==4
        for lesson in lessons['lessons']:
            assert len(lesson['sections'])>=5 and sum(len(s['body']) for s in lesson['sections'])>=650
            assert len(lesson['sources'])>=2 and lesson['output']
        print('Four complete Chinese tutorial bodies read back from production',flush=True)
    if h.get('learn_revision',0)>=3 and h.get('awesome_enabled'):
        learned={}
        for _ in range(45):
            response=req.get('/api/learn')
            if response.ok:
                learned=response.json()
                if len(learned.get('lessons',[]))>=15 and sum(len(x.get('templates',[])) for x in learned['lessons'])>=20 and all(x.get('synced',0)>0 and x.get('manifest_current') for x in learned.get('status',{}).get('sources',[])):
                    break
            time.sleep(3)
        (DEST/'learn-source-sync.json').write_text(json.dumps(learned.get('status',{}),ensure_ascii=False,indent=2),encoding='utf-8')
        assert req.get('/api/learn/status').json()['legacy_autonomous_enabled'] is False
        print('Learn real source receipt',json.dumps(learned.get('status',{}),ensure_ascii=False),flush=True)
        assert len(learned.get('lessons',[]))>=15, learned.get('status')
        assert all(x.get('markdown') and x.get('author') and x.get('license') for x in learned['lessons'])
        assert {x['id'] for x in learned['lessons']}>={'first-order-start','content-package','virtual-selection','video-storyboard','video-edit','xhs-30days'}
        assert sum(len(x.get('templates',[])) for x in learned['lessons'])>=20, learned.get('status')
        assert all(x.get('synced',0)>0 and x.get('manifest_current') and not x.get('error') and x.get('pending')==0 for x in learned['status']['sources']), learned.get('status')
        print('Fifteen licensed original Chinese side-business articles and twenty companion templates read back from D1',flush=True)
    if h.get('awesome_enabled'):
        assert h.get('awesome_revision',0)>=1,h
        awesome={}
        for _ in range(35):
            response=req.get('/api/awesome')
            if response.ok:
                awesome=response.json()
                sources=awesome.get('status',{}).get('sources',[])
                if any(s['id']=='root' and s['count']>0 for s in sources) and any(s['id']!='root' and s['count']>0 for s in sources):
                    break
            time.sleep(3)
        (DEST/'awesome-sync.json').write_text(json.dumps(awesome,ensure_ascii=False,indent=2),encoding='utf-8')
        sources=awesome.get('status',{}).get('sources',[])
        assert any(s['id']=='root' and s['count']>0 for s in sources), ('Awesome root not synced',sources)
        assert any(s['id']!='root' and s['count']>0 for s in sources), ('Awesome child not synced',sources)
        assert awesome['items'] and awesome['total']>0
        assert all(x['url'].startswith('https://') for x in awesome['items'])
        child=next(s for s in sources if s['id']!='root' and s['count']>0)
        selected=req.get('/api/awesome?source='+child['id']).json()
        assert selected['total']==child['count'] and all(x['source']==child['id'] for x in selected['items'])
        rights=req.get('/api/awesome?source='+child['id']+'&license=1').json()
        assert rights.get('license')
        assert req.get('/api/awesome/status').json()['legacy_autonomous_enabled'] is False
        print('Awesome real sync receipt',json.dumps(awesome['status'],ensure_ascii=False),flush=True)
        record('Awesome real source directory and child resources')
    benefit_items = benefits['items']
    goods_items = cat['goods']
    skill['public_counts'] = {'editorial':len(editorial_items),'benefits':len(benefit_items),'materials':len(goods_items)}
    skill['expected'] = {'editorial':len(inbox['editorial']),'benefits':len(inbox['benefits']),'materials':int(inbox['material'] is not None)}
    skill['public_matches'] = {
        'editorial': [x['title'] for x in inbox['editorial'] if any(y['title']==x['title'] and y['source']==x['source'] for y in editorial_items)],
        'benefits': [x['title'] for x in inbox['benefits'] if any(y['title']==x['title'] and y['source']==x['source'] for y in benefit_items)],
        'materials': [x['title'] for x in goods_items if inbox['material'] and x['id']==inbox['material']['id'] and x['title']==inbox['material']['kit']['title']],
    }
    receipt = skill['receipt'] or {}
    skill['database_verified'] = (skill['status_http']==200 and skill.get('enabled') is True and receipt.get('state')=='stored-draft' and all(receipt.get(k)==n for k,n in skill['expected'].items()))
    skill['public_verified'] = all(len(skill['public_matches'][k])==n for k,n in skill['expected'].items() if not (EXPECT_RADAR and k=='benefits'))
    if EXPECT_RADAR:
        skill['public_benefit_catalog']='freebie-radar'
    report['skill_production'] = skill
    (DEST/'skill-production.json').write_text(json.dumps(skill,ensure_ascii=False,indent=2),encoding='utf-8')
    print('SKILL PRODUCTION ACCEPTANCE',json.dumps(skill,ensure_ascii=False),flush=True)
    record('Skill production database receipt', 'pass' if skill['database_verified'] else 'not verified')
    record('Skill production published content', 'pass' if skill['public_verified'] else 'not verified')
    if EXPECTED_SKILL_RELEASE:
        assert (skill.get('reviewed_release') or {}).get('id') == EXPECTED_SKILL_RELEASE, 'approved release not read back from production'
        assert skill['database_verified'] and skill['public_verified'], 'Skill production acceptance incomplete; inspect skill-production.json'
        record('approved Skill release and applicable public records verified')

    if EXPECT_MATERIAL_INBOX:
        manifest = json.loads(Path('docs/ops-agent/material-inbox/2026-12-09.json').read_text(encoding='utf-8'))
        response = req.get('/api/editorial/material-status')
        assert response.ok, ('material status', response.status)
        status = response.json()
        assert status.get('enabled') is True and status.get('schema_version') == 2
        receipt = next((r for r in status['runs'] if r['day'] == manifest['day']), None)
        expected = {'sources':len(manifest['sources']), 'materials':len(manifest['materials']), 'awaiting_files':len(manifest['collections'])}
        v2 = {'receipt':receipt, 'expected':expected, 'database_verified':bool(receipt and receipt['state']=='stored-draft' and receipt.get('skipped')==0 and all(receipt.get(k)==v for k,v in expected.items())), 'public_titles':[g['title'] for g in cat['goods'] if g['id'] in {m['id'] for m in manifest['materials']}], 'note':'New V1.2 content remains draft until independent review; missing receipt is not a production import pass.'}
        # Read-only source probe from the CI runner, distinct from Worker-side transport.
        # Never log a response body or assume runner reachability proves Worker reachability.
        v2['diagnostics_revision'] = status.get('diagnostics_revision')
        v2['attempt_revision'] = status.get('attempt_revision')
        v2['bundled_recovery'] = status.get('bundled_recovery')
        v2['bundled_days'] = status.get('bundled_days',[])
        v2['attempts'] = status.get('attempts',[])
        v2['independent_schedule_utc'] = status.get('independent_schedule_utc')
        v2['diagnostics_deployed'] = (v2['diagnostics_revision'] == 2 and v2['independent_schedule_utc'] == '47 0-15 * * *')
        raw_source = 'https://raw.githubusercontent.com/yanshifengcodex-crypto/ai-shop-factory/main/docs/ops-agent/material-inbox/2026-12-09.json'
        try:
            probe = req.get(raw_source, max_redirects=0, timeout=12000)
            v2['runner_source'] = {'http': probe.status, 'manifest_matches': probe.ok and probe.json() == manifest}
        except Exception as error:
            v2['runner_source'] = {'error_type': type(error).__name__, 'manifest_matches': False}
        record('material diagnostics deployed', 'pass' if v2['diagnostics_deployed'] else 'not verified')
        record('material attempt tracking deployed', 'pass' if v2['attempt_revision']==1 else 'not verified')
        record('material deployment bundle configured', 'pass' if v2['bundled_recovery'] is True and manifest['day'] in v2['bundled_days'] else 'not verified')
        record('runner can read exact public material source', 'pass' if v2['runner_source']['manifest_matches'] else 'not verified')
        # Match approved public IDs AND titles, not merely the number of catalog entries.
        v2['public_verified'] = all(any(g['id']==m['id'] and g['title']==m['kit']['title'] for g in cat['goods']) for m in manifest['materials'])
        v2['business_state'] = ('not-ingested' if not v2['database_verified'] else 'awaiting-review-or-publication' if not v2['public_verified'] else 'diagnostics-not-verified' if not v2['diagnostics_deployed'] else 'passed')
        report['material_v2'] = v2
        (DEST/'material-production.json').write_text(json.dumps(v2,ensure_ascii=False,indent=2),encoding='utf-8')
        print('MATERIAL V1.2 PRODUCTION',json.dumps(v2,ensure_ascii=False),flush=True)
        record('material V1.2 sync receipt','pass' if v2['database_verified'] else 'not verified')
        assert req.post('/api/admin/material-inbox/sync',data={'confirm':True},headers={'Origin':BASE}).status == 401
        assert req.get('/api/admin/goods').status == 401
        record('material sync and draft review protected from guests')
        record('independent content acceptance',v2['business_state'])
        # Re-evaluate both independent inboxes on each due Beijing date, not just
        # the initial release. Missing input/receipt is never a successful zero.
        now = datetime.now(timezone(timedelta(hours=8)))
        skill_status = req.get('/api/editorial/skill-status').json()
        daily = []
        for day in due_days(now):
            packages = {}
            for key, folder in [('editorial','inbox'),('material','material-inbox')]:
                path = Path('docs/ops-agent')/folder/(day+'.json')
                packages[key] = json.loads(path.read_text(encoding='utf-8')) if path.exists() else None
            evidence = evaluate_day(day,packages,skill_status,status,editorial_items,benefit_items,cat['goods'],int(now.timestamp()),radar_catalog=EXPECT_RADAR)
            records=evaluate_operating_records(day,Path('docs/ops-agent'))
            evidence['operating_records']=records
            evidence['plan_saved']=records['plan_saved']
            evidence['daily_record_saved']=records['daily_record_saved']
            # The historical first package predates the structured result contract.
            if day!='2026-12-09' and not records['passed']:
                evidence['passed']=False
                evidence['record_state']=records['state']
            daily.append(evidence)
        report['daily_content_acceptance'] = daily
        (DEST/'daily-content-acceptance.json').write_text(json.dumps(daily,ensure_ascii=False,indent=2),encoding='utf-8')
        print('DAILY CONTENT ACCEPTANCE',json.dumps(daily,ensure_ascii=False),flush=True)
    if EXPECT_PDF_REVIEW:
        response = req.get('/api/editorial/pdf-status')
        assert response.ok, ('pdf collection status', response.status)
        pdf_status = response.json()
        assert pdf_status.get('enabled') is True, pdf_status
        assert pdf_status.get('pages') == 920 and pdf_status.get('bytes') == 27556393
        (DEST/'pdf-production.json').write_text(json.dumps(pdf_status,ensure_ascii=False,indent=2),encoding='utf-8')
        print('PUBLISHER PDF PRODUCTION',json.dumps(pdf_status,ensure_ascii=False),flush=True)
        record('publisher PDF actual private storage receipt','pass' if pdf_status.get('stored') is True and pdf_status.get('file_state') in ('stored-review','delivery-review-passed','delivery-revoked') else 'not verified')
        for path in ('library/pull-approved','library/attach','library/revoke'):
            assert req.post('/api/admin/'+path,data={'confirm':True},headers={'Origin':BASE}).status == 401
        record('publisher PDF collection, binding and revocation protected from guests')
    published_materials = cat['goods']
    # Compare actual public payloads with every section and action table on the public page.
    # No customer account, external referral click or private attachment is used here.
    from html.parser import HTMLParser
    class PublicText(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.parts=[]
        def handle_data(self,data):
            self.parts.append(data)
    full_materials=[]
    for material in published_materials:
        if material.get('state')!='published':continue
        mid=material['id']
        payload=req.get('/api/materials/detail/'+mid)
        assert payload.ok, ('material detail API',mid,payload.status)
        item=payload.json()
        assert item['id']==mid and item['version']==material['version']
        kit=item['kit']
        assert kit['title']==material['title'] and kit['summary']==material['summary']
        page_response=req.get('/p/'+mid)
        assert page_response.ok, ('material detail page',mid,page_response.status)
        parser=PublicText();parser.feed(page_response.text())
        public_text='\n'.join(parser.parts)
        assert all(x['heading'] in public_text and x['body'] in public_text for x in kit['sections']), ('missing section',mid)
        assert all(value in public_text for row in kit['rows'] for value in row), ('missing action table value',mid)
        assert kit['limitations'] in public_text, ('missing limits',mid)
        full_materials.append({'id':mid,'version':item['version'],'sections':len(kit['sections']),'rows':len(kit['rows'])})
    report['material_full_body_readback']=full_materials
    print('PUBLIC FULL MATERIAL READBACK '+json.dumps({'count':len(full_materials),'items':full_materials},ensure_ascii=False),flush=True)
    if published_materials:
        material = published_materials[0]
        detail = req.get('/p/' + material['id'])
        assert detail.ok and material['title'] in detail.text()
        assert '完整实操指南' in detail.text() and '可直接使用的行动表' in detail.text(), 'public guide not deployed'
        guest = p.request.new_context(
            base_url=BASE, timeout=12000, extra_http_headers={'Origin': BASE}
        )
        try:
            for options in ({}, {'format': 'md'}, {'format': 'csv'}, {'format': 'zip'}, {'format': 'pdf'}):
                download = guest.post('/api/customer/goods-download', data={
                    'id': material['id'], 'version': material['version'], **options
                })
                assert download.status == 401, (options, download.status)
        finally:
            guest.dispose()
        record('published material detail and guest denial for reading, Markdown and CSV')
    else:
        record('published material delivery boundary', 'skipped: catalog has no published material')
    req.dispose()
    # Exactly one disposable account. Do not log credentials, submit public content,
    # click external referral links or initiate payment. Always attempt deletion.
    if cat.get('auth_mode') == 'legacy' and cat.get('registration_open'):
        import secrets
        auth = p.request.new_context(base_url=BASE,timeout=12000,extra_http_headers={'Origin':BASE})
        key = None
        try:
            created=auth.post('/api/customer/register',data={'nickname':'release-check-'+secrets.token_hex(4),'agree':True})
            assert created.status==201, ('test registration',created.status)
            payload=created.json()
            key=payload['access_key']
            assert re.fullmatch(r'sf_[a-f0-9]{64}',key)
            uid=payload['user']['id']
            assert auth.get('/api/customer/me').json()['user']['id']==uid
            for product in ('sidebudget','sidecheck'):
                assert auth.post('/api/customer/claim',data={'product':product}).status==200
            assert auth.post('/api/customer/entry',data={'product':'sidebudget','label':'release-test','note':'disposable','planned':3550,'actual':2500}).status==201
            assert auth.post('/api/customer/entry',data={'product':'sidecheck','label':'release-test','note':'disposable','status':'待验证'}).status==201
            assert auth.post('/api/customer/logout',data={}).status==200
            assert auth.get('/api/customer/me').status==401
            assert auth.post('/api/customer/login',data={'access_key':key}).status==200
            money=auth.get('/api/customer/entries?product=sidebudget').json()
            tasks=auth.get('/api/customer/entries?product=sidecheck').json()
            assert len(money)==1 and money[0]['actual']==2500 and money[0]['planned']==3550
            assert len(tasks)==1 and tasks[0]['status']=='待验证'
            assert auth.post('/api/customer/remove-entry',data={'product':'sidebudget','id':money[0]['id']}).status==200
            assert auth.get('/api/customer/entries?product=sidebudget').json()==[]
            record('disposable legacy registration, tool persistence, logout/login and removal')
        finally:
            try:
                if key:
                    if auth.get('/api/customer/me').status==401:
                        assert auth.post('/api/customer/login',data={'access_key':key}).status==200, 'test cleanup login'
                    deleted=auth.post('/api/customer/delete-account',data={'access_key':key,'confirm':'DELETE'})
                    assert deleted.status==200, ('test account cleanup',deleted.status)
                    assert auth.post('/api/customer/login',data={'access_key':key}).status==401, 'deleted credential still accepted'
                    record('disposable test account permanently removed')
            finally:
                auth.dispose()
    else:
        record('legacy test account','not applicable: actual provider mode or registration closed')
    browser = p.chromium.launch()
    try:
        for width in (320,390,1440):
            ctx = browser.new_context(viewport={'width':width,'height':844},locale='zh-CN')
            ctx.route('**/*',lambda r:r.continue_() if r.request.method in ('GET','HEAD','OPTIONS') else r.abort())
            page = ctx.new_page()
            errors = []
            page.on('pageerror',lambda e:errors.append(str(e)[:180]))
            for path,selector in [('/','.intel-hero h1'),('/resources','#goods'),('/tools','#toolSearch'),('/account','#my'),('/request','#demand'),('/benefits','#benefitStatus'),('/source-links','#handbookStatus'),('/insights','#intelStorage'),('/search','#exploreQuery'),('/favorites','#exploreStatus')]:
                errors.clear()
                r = page.goto(BASE+path,wait_until='domcontentloaded',timeout=18000)
                assert r and r.ok, (path,r.status if r else None)
                expect(page.locator(selector)).to_be_visible(timeout=12000)
                if path in ('/','/resources','/tools','/account','/request'):
                    expect(page.locator('body')).to_have_attribute('data-catalog-state','ready',timeout=12000)
                    if path=='/resources':
                        actual=page.request.get(BASE+'/api/materials/detail/f0746a12-288f-4d37-a2d1-ace2769a6ced')
                        assert actual.ok, ('new ChatGPT published material missing',actual.status)
                        latest=actual.json()['kit']['title']
                        expect(page.get_by_text(latest,exact=True).first).to_be_visible(timeout=12000)
                        record('new ChatGPT material rendered in live resources '+str(width))
                elif path=='/benefits':
                    expect(page.locator('#benefitIdentity')).to_contain_text('访客模式',timeout=12000)
                    if EXPECT_RADAR:
                        expect(page.locator('#benefitDiscover')).to_be_visible(timeout=12000)
                        details = page.locator('#benefitList .benefit-detail-link').first
                        expect(details).to_be_visible(timeout=12000)
                        href = details.get_attribute('href')
                        page.goto(BASE+href,wait_until='domcontentloaded',timeout=18000)
                        expect(page.locator('.benefit-detail-facts')).to_be_visible(timeout=12000)
                        direct = page.locator('.benefit-detail-card').get_by_text('打开领取链接',exact=True)
                        reference = page.locator('.benefit-detail-card').get_by_text('查看原始信息',exact=True)
                        assert direct.count()+reference.count()==1
                        expect(direct if direct.count() else reference).to_be_visible()
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), ('benefit detail',width)
                        page.goto(BASE+path,wait_until='domcontentloaded',timeout=18000)
                        expect(page.locator('#benefitDiscover')).to_be_visible(timeout=12000)
                        expect(page.locator('#benefitAdvanced')).not_to_have_attribute('open','')
                        page.locator('#benefitAdvanced summary').click()
                        expect(page.locator('#benefitSort')).to_be_visible()
                        page.locator('#benefitSort').select_option('popular')
                        expect(page.locator('#benefitRankNote')).to_be_visible(timeout=12000)
                        page.locator('#benefitSort').select_option('')
                        page.locator('#benefitAdvanced summary').click()
                        expect(page.locator('#benefitSort')).to_be_hidden()
                        expect(page.locator('#benefitList .benefit-detail-link').first).to_be_visible(timeout=12000)
                        page.evaluate("(id)=>localStorage.setItem('sf-benefits-saved',JSON.stringify([id]))",saved_sample)
                        page.goto(BASE+'/benefits?view=saved',wait_until='domcontentloaded',timeout=18000)
                        expect(page.locator('body')).to_have_attribute('data-benefit-ui-revision','13',timeout=12000)
                        expect(page.locator('body')).to_have_attribute('data-benefit-view-state','ready',timeout=12000)
                        try:
                            expect(page.locator('#benefitList .benefit-detail-link')).to_have_count(1,timeout=12000)
                        except AssertionError:
                            print('SAVED VIEW DIAGNOSTIC',json.dumps({'identity':page.locator('#benefitIdentity').inner_text(),'status':page.locator('#benefitStatus').inner_text(),'missing':page.locator('#benefitGuestMissingText').inner_text(),'local_count':page.evaluate("JSON.parse(localStorage.getItem('sf-benefits-saved')||'[]').length"),'errors':errors},ensure_ascii=False),flush=True)
                            page.screenshot(path=str(DEST/('benefit-saved-failure-'+str(width)+'.png')),full_page=True)
                            raise
                        expect(page.locator('#benefitList .benefit-detail-link')).to_have_attribute('href','/benefits?item='+saved_sample)
                        expect(page.locator('#benefitMore')).to_be_hidden()
                        page.evaluate("localStorage.removeItem('sf-benefits-saved')")
                        page.goto(BASE+path,wait_until='domcontentloaded',timeout=18000)
                        expect(page.locator('#benefitDiscover')).to_be_visible(timeout=12000)
                elif path=='/source-links':
                    if h.get('handbook_enabled'):
                        expect(page.locator('body')).to_have_attribute('data-handbook-ui-revision','7')
                        article=page.locator('.handbook-card').first
                        expect(article).to_be_visible(timeout=12000)
                        title=article.locator('h3').inner_text()
                        article_id=article.get_attribute('data-article')
                        assert article.evaluate('(x)=>parseFloat(getComputedStyle(x).paddingLeft)')>=14
                        assert article.locator('.handbook-detail-button').evaluate("(x)=>getComputedStyle(x).color")=='rgb(255, 255, 255)'
                        if width==390:
                            page.screenshot(path=str(DEST/'handbook-list-mobile.png'),timeout=8000)
                            if handbook['total']>=48:
                                expect(page.locator('.handbook-card')).to_have_count(24)
                                page.locator('#handbookMore').click()
                                expect(page.locator('.handbook-card')).to_have_count(48)
                                last=page.locator('.handbook-card').last
                                last_id=last.get_attribute('data-article')
                                last.locator('.handbook-detail-button').click()
                                expect(page.locator('.handbook-markdown')).to_be_visible(timeout=12000)
                                assert 'article='+last_id in page.url
                                page.locator('#handbookBack').click()
                                expect(page.locator('.handbook-card')).to_have_count(48)
                                expect(page.locator('.handbook-card').last).to_have_attribute('data-article',last_id)
                            article.locator('.handbook-save').click()
                            expect(article.locator('.handbook-save')).to_have_attribute('aria-pressed','true')
                            page.locator('#handbookSaved').click()
                            expect(page.locator('.handbook-card')).to_have_count(1)
                            page.reload(wait_until='domcontentloaded')
                            expect(page.locator('.handbook-card')).to_have_count(1)
                            expect(page.locator('.handbook-card .handbook-save')).to_have_attribute('aria-pressed','true')
                        page.locator('.handbook-card').first.locator('.handbook-detail-button').click()
                        expect(page.locator('#handbookReader')).to_be_visible(timeout=12000)
                        expect(page.locator('#handbookArticle h1')).to_have_text(title)
                        expect(page.locator('.handbook-markdown')).to_be_visible(timeout=12000)
                        expect(page.locator('.handbook-toc')).to_be_visible(timeout=12000)
                        assert page.locator('.handbook-markdown').evaluate('(x)=>parseFloat(getComputedStyle(x).fontSize)')>=16
                        if width==390:
                            page.screenshot(path=str(DEST/'handbook-reader-mobile.png'),timeout=8000)
                            share=page.get_by_role('button',name='分享链接')
                            share.click()
                            expect(page.locator('#handbookArticle .handbook-reader-actions')).to_contain_text('链接',timeout=5000)
                            if page.get_by_role('textbox',name='文章分享链接').count():
                                expect(page.get_by_role('textbox',name='文章分享链接')).to_have_value(page.url)
                            else:
                                expect(page.get_by_role('button',name='已复制链接')).to_be_visible(timeout=1500)
                        toc=page.locator('.handbook-toc a').first
                        target=toc.get_attribute('href')
                        toc.click()
                        expect(page.locator(target)).to_be_focused()
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        expect(page.locator('.handbook-raw summary')).to_have_text('查看原始 Markdown')
                        assert 'article='+article_id in page.url
                        page.reload(wait_until='domcontentloaded')
                        expect(page.locator('#handbookArticle h1')).to_have_text(title,timeout=12000)
                        if width==390:
                            page.locator('#handbookArticle .handbook-save').first.click()
                            expect(page.locator('#handbookArticle .handbook-save').first).to_have_attribute('aria-pressed','false')
                        page.locator('#handbookBack').click()
                        expect(page.locator('#handbookFeed')).to_be_visible(timeout=12000)
                        if page.locator('#handbookSaved').get_attribute('aria-pressed')=='true':
                            page.locator('#handbookSaved').click()
                        page.locator('#handbookSearch').fill(title[:12])
                        expect(page.locator('.handbook-card').filter(has_text=title).first).to_be_visible(timeout=12000)
                        page.locator('#handbookSearch').fill('')
                        page.locator('#handbookCategories [data-category="tech"]').click()
                        expect(page.locator('#handbookCategories [data-category="tech"]')).to_have_attribute('aria-pressed','true')
                        expect(page.locator('.handbook-card').first).to_be_visible(timeout=12000)
                        expect(page.locator('.handbook-card .handbook-meta span').first).to_have_text('技术开发')
                elif path=='/insights':
                    expect(page.locator('#intelStorage')).to_contain_text('游客收藏',timeout=12000)
                    if h.get('learn_revision',0)>=2:
                        expect(page.locator('#learnLibrary')).to_be_visible()
                        expect(page.locator('#awesomeCatalog')).to_be_hidden()
                        expect(page.locator('.learn-card')).to_have_count(19 if h.get('learn_revision',0)>=3 and h.get('awesome_enabled') else 4,timeout=12000)
                        first=page.locator('.learn-card').first
                        assert first.locator('.learn-open').get_attribute('href').startswith('/insights?')
                        assert first.locator('.learn-open').evaluate('(x)=>getComputedStyle(x).color')=='rgb(255, 255, 255)'
                        if width==390:
                            page.screenshot(path=str(DEST/'learn-list-mobile.png'),timeout=8000)
                            first.locator('button').click()
                            expect(first.locator('button')).to_have_attribute('aria-pressed','true')
                            page.locator('#learnSaved').click()
                            expect(page.locator('.learn-card')).to_have_count(1)
                            page.reload(wait_until='domcontentloaded')
                            page.locator('#learnSaved').click()
                            expect(page.locator('.learn-card')).to_have_count(1)
                            page.locator('.learn-card button').click()
                            expect(page.locator('.learn-card')).to_have_count(0)
                            page.locator('#learnSaved').click()
                        if h.get('learn_revision',0)>=3 and h.get('awesome_enabled'):
                            page.locator('#learnCategories [data-learn-category="video"]').click()
                            expect(page.locator('.learn-card')).to_have_count(2)
                            page.locator('.learn-open').first.click()
                            expect(page.locator('.learn-md-markdown')).to_be_visible()
                            expect(page.locator('.learn-md-markdown')).to_contain_text('素材分镜表')
                            assert page.locator('.learn-md-markdown table').count()>=1
                            expect(page.locator('#learnReader')).to_contain_text('原作者：Catherine')
                            template=page.locator('.learn-templates details').first
                            expect(template.locator('summary')).to_have_text('素材分镜模板')
                            template.locator('summary').click()
                            expect(template.locator('pre')).to_be_visible()
                            expect(template.locator('pre')).to_contain_text('分镜表')
                            template.get_by_role('button',name='复制模板').click()
                            # Copy and download are independent actions; verify both, including clipboard fallback.
                            copy_result=template.get_by_role('button',name=re.compile(r'^(已复制|已选中，请手动复制)$'))
                            expect(copy_result).to_be_visible()
                            if copy_result.inner_text()=='已选中，请手动复制':
                                assert page.evaluate("window.getSelection().toString()")==template.locator('pre').inner_text()
                            download=template.get_by_role('button',name=re.compile(r'^保存 '))
                            expect(download).to_be_visible()
                            with page.expect_download(timeout=10000) as downloaded:
                                download.click()
                            file=downloaded.value
                            assert file.suggested_filename.endswith('.md')
                            assert Path(file.path()).read_text(encoding='utf-8')==template.locator('pre').inner_text()
                            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                            if width==390:
                                page.screenshot(path=str(DEST/'learn-sidebusiness-reader-mobile.png'),timeout=8000)
                            page.locator('.learn-back').click()
                            expect(page.locator('.learn-card')).to_have_count(2)
                        page.locator('#learnCategories [data-learn-category="code"]').click()
                        expect(page.locator('.learn-card')).to_have_count(2 if h.get('learn_revision',0)>=3 and h.get('awesome_enabled') else 1)
                        page.locator('#learnSearch').fill('Python')
                        expect(page.locator('.learn-card')).to_have_count(1)
                        page.locator('.learn-open').click()
                        expect(page.locator('#learnReader')).to_be_visible()
                        expect(page.locator('#learnReader h1')).to_contain_text('Python')
                        expect(page.locator('.learn-section')).to_have_count(6)
                        assert page.locator('.learn-section p').first.evaluate('(x)=>parseFloat(getComputedStyle(x).fontSize)')>=16
                        assert page.locator('.learn-section pre').count()>=2
                        page.locator('.learn-jump').first.click()
                        expect(page.locator('#learn-step-0')).to_be_focused()
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        if width==390:
                            page.screenshot(path=str(DEST/'learn-reader-mobile.png'),timeout=8000)
                        page.reload(wait_until='domcontentloaded')
                        expect(page.locator('#learnReader h1')).to_contain_text('Python',timeout=12000)
                        page.locator('.learn-back').click()
                        expect(page.locator('.learn-card')).to_have_count(19 if h.get('learn_revision',0)>=3 and h.get('awesome_enabled') else 4,timeout=12000)
                    elif h.get('awesome_enabled'):
                        expect(page.locator('#awesomeCatalog')).to_be_visible()

                else:
                    expect(page.locator('#exploreAccount')).to_contain_text('游客模式',timeout=12000)
                    expect(page.locator('#exploreStatus')).not_to_contain_text('正在连接目录',timeout=12000)
                    if path=='/favorites':
                        expect(page.locator('#exploreResults')).to_have_count(1)
                        expect(page.locator('#exploreResults article')).to_have_count(0)
                        expect(page.locator('#exploreStatus')).to_contain_text('还没有收藏')
                if EXPECTED_SKILL_RELEASE:
                    if path == '/insights':
                        for title in skill['public_matches']['editorial']:
                            expect(page.get_by_text(title,exact=True).first).to_be_visible(timeout=12000)
                    if path == '/benefits':
                        for title in skill['public_matches']['benefits']:
                            expect(page.get_by_text(title,exact=True).first).to_be_visible(timeout=12000)
                    if path == '/resources':
                        for title in skill['public_matches']['materials']:
                            expect(page.get_by_text(title,exact=True).first).to_be_visible(timeout=12000)
                if path in ('/', '/insights') and published_editorial:
                    article = published_editorial[0]
                    card = page.locator('#edition-' + article['id'])
                    expect(card).to_be_visible(timeout=12000)
                    expect(card).to_contain_text(article['title'])
                    if path == '/insights':
                        expect(card.locator('.intel-source a[href]').first).to_have_attribute('href', article['source'])
                if path == '/account' and cat.get('auth_mode') == 'email':
                    expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled()
                    page.locator('.v2-auth-tabs [data-email-view=register]').click()
                    expect(page.locator('#emailRegister button[type=submit]')).to_be_enabled()
                    expect(page.locator('#emailVerify input[name=code]')).to_have_attribute('maxlength', '10')
                assert page.locator('.sf-clean-nav nav a').evaluate_all("links=>links.map(a=>a.pathname)") == ['/','/source-links','/benefits','/insights','/resources']
                expect(page.locator('.sf-clean-nav nav a')).to_have_text(['发现', '副业库', '免费领', '学点啥', '资料库'])
                expect(page.locator('.sf-nav-account')).to_be_visible()
                expect(page.locator('.sf-wordmark')).to_have_js_property('complete', True)
                assert page.locator('.sf-wordmark').evaluate('(img)=>img.naturalWidth>0')
                assert '外快' in page.title(), (path,page.title())
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (path,width)
                assert not errors,(path,errors)
                report['pages'].append({'path':path,'width':width,'status':r.status})
                print('PASS page',width,path,flush=True)
                if width==390:
                    page.screenshot(path=str(DEST/(path.strip('/') or 'home'))+'.png',timeout=8000)
            if width==390:
                # Discover real rich articles from the catalog instead of hardcoding one article.
                rich_checked=0
                for article in published_editorial[:30]:
                    response=page.request.get(BASE+'/api/editorial/detail/'+article['id'])
                    assert response.ok, ('editorial detail endpoint',response.status)
                    payload=response.json()
                    if not payload.get('detail'):continue
                    page.goto(BASE+'/insights?article=edition-'+article['id'],wait_until='domcontentloaded')
                    card=page.locator('#edition-'+article['id'])
                    expect(card).to_be_visible(timeout=12000)
                    for section in payload['detail']['sections']:
                        expect(card.locator('.sf-reading-section h3').get_by_text(section['heading'],exact=True)).to_be_visible(timeout=12000)
                    expect(card.locator('.sf-reading-section p').first).to_contain_text(payload['detail']['sections'][0]['body'][:30])
                    for attachment in payload['attachments']:
                        expect(card.locator('.sf-reading-file a[href="/p/'+attachment['id']+'"]')).to_be_visible()
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    rich_checked+=1
                    if rich_checked>=4:break
                report['rich_editorial_browser_checked']=rich_checked
                page.goto(BASE+'/',wait_until='domcontentloaded')
                page.locator('#duoyuHello').click()
                expect(page.locator('#duoyuMessage')).to_contain_text('我是外快')
                page.emulate_media(reduced_motion='reduce')
                page.locator('#duoyuHello').click()
                expect(page.locator('#duoyuMessage')).to_contain_text('下次接着试')
                assert page.locator('#duoyuHello img').evaluate('x=>x.getAnimations().length') == 0
                page.emulate_media(reduced_motion='no-preference')
                page.goto(BASE+'/tools',wait_until='domcontentloaded')
                expect(page.locator('#quickBudget')).to_have_count(0)
                expect(page.locator('#cards .card').first).to_be_visible()
                record('Duoyu greeting, reduced motion and streamlined tool page')
                page.goto(BASE+'/insights',wait_until='domcontentloaded')
                save=page.locator('#intel-1 [data-save]')
                expect(save).to_be_enabled(timeout=12000)
                save.click()
                expect(save).to_have_attribute('aria-pressed','true')
                page.reload(wait_until='domcontentloaded')
                expect(save).to_have_attribute('aria-pressed','true',timeout=12000)
                page.goto(BASE+'/favorites',wait_until='domcontentloaded')
                expect(page.locator('#exploreResults')).to_contain_text('网盘 Skill',timeout=12000)
                page.locator('#exploreResults').get_by_role('button',name='取消收藏').click()
                expect(page.locator('#exploreResults article')).to_have_count(0)
                page.goto(BASE+'/search',wait_until='domcontentloaded')
                page.locator('#exploreQuery').fill('副业成本预算表')
                expect(page.locator('#exploreResults')).to_contain_text('副业成本预算表',timeout=12000)
                record('public guest save reload remove and search')
            ctx.close()
    finally:
        browser.close()
        (DEST/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
assert {(p['path'],p['width']) for p in report['pages']}=={(path,width) for width in (320,390,1440) for path in ('/','/resources','/tools','/account','/request','/benefits','/source-links','/insights','/search','/favorites')}
assert len(report['pages'])==30
print('PASS all 30 route observations; external email and payment not exercised.',flush=True)
# Availability and business acceptance are independent results. The default release
# gate fails closed after preserving the route evidence and screenshots.
if EXPECT_MATERIAL_INBOX:
    state=report.get('material_v2',{}).get('business_state','not-verified')
    print('CONTENT BUSINESS GATE',state,flush=True)
    daily_ok = bool(report.get('daily_content_acceptance')) and all(x['passed'] for x in report['daily_content_acceptance'])
    if (not daily_ok or not report.get('material_v2',{}).get('diagnostics_deployed')) and '--availability-only' not in sys.argv:
        raise SystemExit('Content acceptance not passed; inspect daily-content-acceptance.json and material-production.json')

))
                            expect(copy_result).to_be_visible()
                            if copy_result.inner_text()=='已选中，请手动复制':
                                assert page.evaluate("window.getSelection().toString()")==template.locator('pre').inner_text()
                            download=template.get_by_role('button',name=re.compile(r'^保存 '))
                            expect(download).to_be_visible()
                            with page.expect_download(timeout=10000) as downloaded:
                                download.click()
                            file=downloaded.value
                            assert file.suggested_filename.endswith('.md')
                            assert Path(file.path()).read_text(encoding='utf-8')==template.locator('pre').inner_text()
                            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                            if width==390:
                                page.screenshot(path=str(DEST/'learn-sidebusiness-reader-mobile.png'),timeout=8000)
                            page.locator('.learn-back').click()
                            expect(page.locator('.learn-card')).to_have_count(2)
                        page.locator('#learnCategories [data-learn-category="code"]').click()
                        expect(page.locator('.learn-card')).to_have_count(2 if h.get('learn_revision',0)>=3 and h.get('awesome_enabled') else 1)
                        page.locator('#learnSearch').fill('Python')
                        expect(page.locator('.learn-card')).to_have_count(1)
                        page.locator('.learn-open').click()
                        expect(page.locator('#learnReader')).to_be_visible()
                        expect(page.locator('#learnReader h1')).to_contain_text('Python')
                        expect(page.locator('.learn-section')).to_have_count(6)
                        assert page.locator('.learn-section p').first.evaluate('(x)=>parseFloat(getComputedStyle(x).fontSize)')>=16
                        assert page.locator('.learn-section pre').count()>=2
                        page.locator('.learn-jump').first.click()
                        expect(page.locator('#learn-step-0')).to_be_focused()
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        if width==390:
                            page.screenshot(path=str(DEST/'learn-reader-mobile.png'),timeout=8000)
                        page.reload(wait_until='domcontentloaded')
                        expect(page.locator('#learnReader h1')).to_contain_text('Python',timeout=12000)
                        page.locator('.learn-back').click()
                        expect(page.locator('.learn-card')).to_have_count(19 if h.get('learn_revision',0)>=3 and h.get('awesome_enabled') else 4,timeout=12000)
                    elif h.get('awesome_enabled'):
                        expect(page.locator('#awesomeCatalog')).to_be_visible()

                else:
                    expect(page.locator('#exploreAccount')).to_contain_text('游客模式',timeout=12000)
                    expect(page.locator('#exploreStatus')).not_to_contain_text('正在连接目录',timeout=12000)
                    if path=='/favorites':
                        expect(page.locator('#exploreResults')).to_have_count(1)
                        expect(page.locator('#exploreResults article')).to_have_count(0)
                        expect(page.locator('#exploreStatus')).to_contain_text('还没有收藏')
                if EXPECTED_SKILL_RELEASE:
                    if path == '/insights':
                        for title in skill['public_matches']['editorial']:
                            expect(page.get_by_text(title,exact=True).first).to_be_visible(timeout=12000)
                    if path == '/benefits':
                        for title in skill['public_matches']['benefits']:
                            expect(page.get_by_text(title,exact=True).first).to_be_visible(timeout=12000)
                    if path == '/resources':
                        for title in skill['public_matches']['materials']:
                            expect(page.get_by_text(title,exact=True).first).to_be_visible(timeout=12000)
                if path in ('/', '/insights') and published_editorial:
                    article = published_editorial[0]
                    card = page.locator('#edition-' + article['id'])
                    expect(card).to_be_visible(timeout=12000)
                    expect(card).to_contain_text(article['title'])
                    if path == '/insights':
                        expect(card.locator('.intel-source a[href]').first).to_have_attribute('href', article['source'])
                if path == '/account' and cat.get('auth_mode') == 'email':
                    expect(page.locator('#emailLogin button[type=submit]')).to_be_enabled()
                    page.locator('.v2-auth-tabs [data-email-view=register]').click()
                    expect(page.locator('#emailRegister button[type=submit]')).to_be_enabled()
                    expect(page.locator('#emailVerify input[name=code]')).to_have_attribute('maxlength', '10')
                assert page.locator('.sf-clean-nav nav a').evaluate_all("links=>links.map(a=>a.pathname)") == ['/','/source-links','/benefits','/insights','/resources']
                expect(page.locator('.sf-clean-nav nav a')).to_have_text(['发现', '副业库', '免费领', '学点啥', '资料库'])
                expect(page.locator('.sf-nav-account')).to_be_visible()
                expect(page.locator('.sf-wordmark')).to_have_js_property('complete', True)
                assert page.locator('.sf-wordmark').evaluate('(img)=>img.naturalWidth>0')
                assert '外快' in page.title(), (path,page.title())
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (path,width)
                assert not errors,(path,errors)
                report['pages'].append({'path':path,'width':width,'status':r.status})
                print('PASS page',width,path,flush=True)
                if width==390:
                    page.screenshot(path=str(DEST/(path.strip('/') or 'home'))+'.png',timeout=8000)
            if width==390:
                # Discover real rich articles from the catalog instead of hardcoding one article.
                rich_checked=0
                for article in published_editorial[:30]:
                    response=page.request.get(BASE+'/api/editorial/detail/'+article['id'])
                    assert response.ok, ('editorial detail endpoint',response.status)
                    payload=response.json()
                    if not payload.get('detail'):continue
                    page.goto(BASE+'/insights?article=edition-'+article['id'],wait_until='domcontentloaded')
                    card=page.locator('#edition-'+article['id'])
                    expect(card).to_be_visible(timeout=12000)
                    for section in payload['detail']['sections']:
                        expect(card.locator('.sf-reading-section h3').get_by_text(section['heading'],exact=True)).to_be_visible(timeout=12000)
                    expect(card.locator('.sf-reading-section p').first).to_contain_text(payload['detail']['sections'][0]['body'][:30])
                    for attachment in payload['attachments']:
                        expect(card.locator('.sf-reading-file a[href="/p/'+attachment['id']+'"]')).to_be_visible()
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    rich_checked+=1
                    if rich_checked>=4:break
                report['rich_editorial_browser_checked']=rich_checked
                page.goto(BASE+'/',wait_until='domcontentloaded')
                page.locator('#duoyuHello').click()
                expect(page.locator('#duoyuMessage')).to_contain_text('我是外快')
                page.emulate_media(reduced_motion='reduce')
                page.locator('#duoyuHello').click()
                expect(page.locator('#duoyuMessage')).to_contain_text('下次接着试')
                assert page.locator('#duoyuHello img').evaluate('x=>x.getAnimations().length') == 0
                page.emulate_media(reduced_motion='no-preference')
                page.goto(BASE+'/tools',wait_until='domcontentloaded')
                expect(page.locator('#quickBudget')).to_have_count(0)
                expect(page.locator('#cards .card').first).to_be_visible()
                record('Duoyu greeting, reduced motion and streamlined tool page')
                page.goto(BASE+'/insights',wait_until='domcontentloaded')
                save=page.locator('#intel-1 [data-save]')
                expect(save).to_be_enabled(timeout=12000)
                save.click()
                expect(save).to_have_attribute('aria-pressed','true')
                page.reload(wait_until='domcontentloaded')
                expect(save).to_have_attribute('aria-pressed','true',timeout=12000)
                page.goto(BASE+'/favorites',wait_until='domcontentloaded')
                expect(page.locator('#exploreResults')).to_contain_text('网盘 Skill',timeout=12000)
                page.locator('#exploreResults').get_by_role('button',name='取消收藏').click()
                expect(page.locator('#exploreResults article')).to_have_count(0)
                page.goto(BASE+'/search',wait_until='domcontentloaded')
                page.locator('#exploreQuery').fill('副业成本预算表')
                expect(page.locator('#exploreResults')).to_contain_text('副业成本预算表',timeout=12000)
                record('public guest save reload remove and search')
            ctx.close()
    finally:
        browser.close()
        (DEST/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
assert {(p['path'],p['width']) for p in report['pages']}=={(path,width) for width in (320,390,1440) for path in ('/','/resources','/tools','/account','/request','/benefits','/source-links','/insights','/search','/favorites')}
assert len(report['pages'])==30
print('PASS all 30 route observations; external email and payment not exercised.',flush=True)
# Availability and business acceptance are independent results. The default release
# gate fails closed after preserving the route evidence and screenshots.
if EXPECT_MATERIAL_INBOX:
    state=report.get('material_v2',{}).get('business_state','not-verified')
    print('CONTENT BUSINESS GATE',state,flush=True)
    daily_ok = bool(report.get('daily_content_acceptance')) and all(x['passed'] for x in report['daily_content_acceptance'])
    if (not daily_ok or not report.get('material_v2',{}).get('diagnostics_deployed')) and '--availability-only' not in sys.argv:
        raise SystemExit('Content acceptance not passed; inspect daily-content-acceptance.json and material-production.json')

