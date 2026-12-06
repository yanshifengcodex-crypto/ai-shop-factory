import tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import app,selection
HEAD='platform,settlement_id,status,amount\n'
class V09(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'test.db'
        self.p=app.new(dict(topic='测试',audience='用户',problem='任务',price=19.9))
    def tearDown(self):app.DB=self.old;self.tmp.cleanup()
    def test_pending_settled_and_duplicate(self):
        p=app.import_commissions(self.p,{'csv':HEAD+'夸克,Q1,pending,12.5\n','confirmed':True})
        self.assertEqual(app.report(p)['commission'],0)
        self.assertEqual(app.report(p)['commission_pending'],12.5)
        raw=HEAD+'夸克,Q1,settled,12.5\n'
        with self.assertRaises(ValueError):app.import_commissions(p,{'csv':raw,'confirmed':True})
        p=app.import_commissions(p,{'csv':raw,'confirmed':True,'replace':True})
        p=app.import_commissions(p,{'csv':raw,'confirmed':True})
        self.assertEqual(p['last_commission_import']['skipped'],1)
        self.assertEqual(app.report(p)['net'],12.5)
        with self.assertRaises(ValueError):app.metric(p,{'commission':12.5})
    def test_cross_project_and_manual(self):
        d={'csv':HEAD+'百度,B1,settled,3\n','confirmed':True}
        app.import_commissions(self.p,d)
        q=app.new(dict(topic='另一个',audience='用户',problem='任务',price=10))
        with self.assertRaises(ValueError):app.import_commissions(q,d)
        q=app.metric(q,{'commission':3})
        with self.assertRaises(ValueError):app.import_commissions(q,{'csv':HEAD+'百度,B2,settled,3\n','confirmed':True})
    def test_batch(self):
        d={'queries':['a','b','c'],'allow_external':True}
        rows=[dict(url='https://example.com/a',kind='搜索线索',note='模拟线索')]
        with patch('selection.radar.search',side_effect=[rows,ValueError('provider failed')]) as search:
            p=app.batch_search(self.p,d);self.assertEqual(search.call_count,2)
        self.assertEqual(p['last_batch_search']['status'],'partial')
        self.assertEqual(len(p['evidence']),1);self.assertFalse(p['evidence'][0]['verified'])
        with self.assertRaises(ValueError):app.batch_search(p,{'queries':['a']})
    def test_portfolio(self):
        result=selection.portfolio([self.p],app.research,app.report,app.opportunities.review)
        self.assertEqual(result[0]['priority'],1)
