import io, tempfile, unittest, zipfile, json
from pathlib import Path
from unittest.mock import patch
import app
class Flow(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'db.sqlite3'
        self.p=app.new(dict(topic='验房',audience='业主',problem='记录问题',price=19.9))
    def tearDown(self): app.DB=self.old;self.tmp.cleanup()
    def test_full_flow(self):
        p=app.evidence(self.p,dict(url='https://example.com/item',kind='同类商品',note='待核实样本'))
        self.assertEqual(app.research(p)['count'],1); self.assertFalse(p['evidence'][0]['verified'])
        p=app.generate(p,dict(mode='offline')); self.assertFalse(p['approved'])
        with self.assertRaises(ValueError): app.export(p)
        with zipfile.ZipFile(io.BytesIO(app.export(p,True))) as z: self.assertEqual(set(z.namelist()),{'guide.html','guide.md'})
        p=app.approve(p,dict(original=True,quality=True,claims=True,platform=True))
        with zipfile.ZipFile(io.BytesIO(app.export(p))) as z: self.assertIn('worksheet.csv',z.namelist())
        p=app.metric(p,dict(views=100,leads=20,orders=3,sales=59.7,refunds=0,commission=5,cost=10));self.assertEqual(app.report(p)['net'],54.7)
        self.assertEqual(app.get(p['id'])['metrics'][0]['orders'],3)
        p=app.edit(p,{'product':p['product']});self.assertFalse(p['approved'])
    def test_invalid_evidence(self):
        with self.assertRaises(ValueError): app.evidence(self.p,dict(url='javascript:alert(1)',kind='同类商品',note='x'))
    def test_invalid_metrics(self):
        for d in [dict(views=-1),dict(views=1,orders=2),dict(sales=2,refunds=3),dict(sales='NaN')]:
            with self.assertRaises(ValueError): app.metric(self.p,d)
    def test_model_unconfigured(self):
        with patch.dict('os.environ',{'SHOP_AI_KEY':'','SHOP_AI_BASE':'','SHOP_AI_MODEL':''}):
            with self.assertRaises(ValueError): app.generate(self.p,{'mode':'ai'})
    def test_export_escapes_html(self):
        p=app.generate(self.p,{'mode':'offline'});p['product']['title']='<script>alert(1)</script>'
        with zipfile.ZipFile(io.BytesIO(app.export(p,True))) as z: self.assertNotIn('<script>',z.read('guide.html').decode())
    def test_approval(self):
        p=app.generate(self.p,{'mode':'offline'})
        with self.assertRaises(ValueError): app.approve(p,{'original':True})
if __name__=='__main__': unittest.main()
