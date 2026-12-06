import io,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import app,radar
class RadarTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'test.db'
        self.p=app.new(dict(topic='资料',audience='用户',problem='需求',price=19.9))
    def tearDown(self):app.DB=self.old;self.tmp.cleanup()
    def test_import_dedupe_unverified(self):
        r=dict(url='https://example.com/a#section',kind='同类商品',note='价格样本',observed_price='9.90',verified=True)
        p=app.import_evidence(self.p,{'rows':[r,{**r,'url':'https://example.com/a'}]})
        self.assertEqual(p['last_import_count'],1);self.assertFalse(p['evidence'][0]['verified'])
        self.assertEqual(p['evidence'][0]['observed_price'],9.9)
        p=app.import_evidence(p,{'rows':[r]});self.assertEqual(p['last_import_count'],0)
    def test_atomic_invalid(self):
        with self.assertRaises(ValueError):app.import_evidence(self.p,{'rows':[dict(url='https://example.com',kind='用户需求',note='ok'),dict(url='javascript:bad',kind='用户需求',note='bad')]})
        self.assertEqual(app.get(self.p['id'])['evidence'],[])
    def test_csv(self):
        p=app.import_evidence(self.p,{'csv':'url,kind,note,observed_price\nhttps://example.com/a,价格证据,"价格,需核实",19.90\n'})
        self.assertEqual(p['evidence'][0]['note'],'价格,需核实')
    def test_review(self):
        p=app.import_evidence(self.p,{'rows':[dict(url='https://example.com/a',kind='搜索线索',note='线索')]})
        with self.assertRaises(ValueError):app.verify_evidence(p,{'index':0})
        p=app.verify_evidence(p,{'index':0,'kind':'用户需求','note':'实际核实的测试记录','confirmed':True})
        self.assertTrue(p['evidence'][0]['verified']);self.assertEqual(app.research(p)['verified_count'],1)
    def test_search_mock(self):
        data={'results':[{'url':'https://example.com/a','title':'样本','content':'测试'}]}
        def fake(req,timeout):
            self.assertEqual(req.full_url,'https://api.tavily.com/search');self.assertEqual(timeout,20)
            self.assertEqual(json.loads(req.data)['max_results'],5)
            return io.BytesIO(json.dumps(data).encode())
        r=radar.search('测试',key='mock-key',opener=fake);self.assertEqual(r[0]['kind'],'搜索线索')
    def test_search_missing_key(self):
        with patch.dict('os.environ',{'SHOP_SEARCH_KEY':''}):
            with self.assertRaises(ValueError):radar.search('测试')
    def test_decision(self):
        self.assertEqual(app.report(self.p)['decision']['status'],'证据不足')
        p=app.metric(self.p,dict(views=100,leads=5,orders=2,sales=39.8,cost=3))
        self.assertEqual(app.report(p)['decision']['status'],'初步盈利')
