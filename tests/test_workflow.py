import tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import app,workflow
class Workflows(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'test.db'
        self.p=app.new(dict(topic='资料',audience='用户',problem='记录',price=19.9))
    def tearDown(self):app.DB=self.old;self.tmp.cleanup()
    def test_offline_workflow(self):
        p=app.business_run(self.p,{'generate':True,'mode':'office'})
        self.assertIsNotNone(p['product']);self.assertFalse(p['approved'])
        r=app.get(p['id'])['runs'][-1];self.assertEqual(r['status'],'completed')
        self.assertEqual(r['quality']['fingerprint'],workflow.fingerprint(p['product']))
        self.assertEqual(len(r['plan']['steps']),4)
        with self.assertRaises(ValueError):app.export(p)
    def test_external_opt_in(self):
        for d in ({'search':True,'query':'test'},{'generate':True,'mode':'ai'}):
            with self.assertRaises(ValueError):app.business_run(self.p,d)
        self.assertNotIn('runs',app.get(self.p['id']))
    def test_failure_prevents_downstream(self):
        with patch('app.radar.search',side_effect=ValueError('搜索失败')),patch('app.generate') as make:
            p=app.business_run(self.p,{'search':True,'query':'测试','generate':True,'mode':'ai','allow_external':True})
            make.assert_not_called()
        self.assertEqual(p['runs'][-1]['status'],'partial');self.assertIsNone(p['product'])
    def test_existing_preserved(self):
        p=app.generate(self.p,{'mode':'office'})
        with self.assertRaises(ValueError):app.business_run(p,{'generate':True,'mode':'home'})
        self.assertEqual(app.get(p['id'])['product'],p['product'])
    def test_audit_limit_and_readonly_review(self):
        p=self.p
        for _ in range(32):p=app.business_run(p,{})
        self.assertEqual(len(p['runs']),30)
        self.assertIsNone(p['product'])
    def test_quality_does_not_approve(self):
        p=app.generate(self.p,{'mode':'office'})
        p['product']['sections'][0]['body']='太短'
        self.assertEqual(workflow.quality(p['product'])['status'],'需修订')
        self.assertFalse(p['approved'])
