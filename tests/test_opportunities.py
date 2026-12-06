import tempfile,unittest
from pathlib import Path
from datetime import date
import app,opportunities as op
class OpportunityTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'test.db'
    def tearDown(self):app.DB=self.old;self.tmp.cleanup()
    def test_catalog(self):
        self.assertEqual(len(op.catalog()),3)
        self.assertTrue(all(x['paid_orders_verified']==0 for x in op.catalog()))
        p=app.create_opportunity({'id':'renovation-change-20261206'})
        self.assertEqual(len(p['evidence']),5);self.assertIsNone(p['product'])
        self.assertFalse(any(e['verified'] for e in p['evidence']))
        self.assertEqual(app.create_opportunity({'id':'renovation-change-20261206'})['id'],p['id'])
    def test_experiment(self):
        p=app.create_opportunity({'id':'job-tracker-20261206'})
        d=dict(date=date.today().isoformat(),channel='测试',variant='A',notes='合成测试数据',visits=100,trials=5,orders=1,price=9.9,budget=10,spend=2,revenue=9.9,refund=0)
        p=app.add_experiment(p,d);self.assertEqual(op.review(p['experiments'])['net'],7.9)
        self.assertEqual(app.report(p)['sales'],0)
        with self.assertRaises(ValueError):app.add_experiment(p,d)
        p=app.add_experiment(p,{**d,'variant':'B','spend':11})
        self.assertEqual(op.review(p['experiments'])['decision'],'暂停投入')
    def test_invalid(self):
        with self.assertRaises(ValueError):op.experiment(dict(date=date.today().isoformat(),channel='x',variant='a',notes='x',visits=2,orders=3))
