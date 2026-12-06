import io,tempfile,unittest,zipfile
from pathlib import Path
from pptx import Presentation
from pypdf import PdfReader
import app,ledger,document_export
HEAD='platform,order_id,paid,refund,fee\n'
class V05(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'test.db'
        self.p=app.new(dict(topic='测试',audience='用户',problem='任务记录',price=19.9))
    def tearDown(self):app.DB=self.old;self.tmp.cleanup()
    def test_ledger_idempotent_and_correction(self):
        raw=HEAD+'闲鱼,A1,19.90,0,1.10\n'
        p=app.import_orders(self.p,{'csv':raw});p=app.import_orders(p,{'csv':raw})
        self.assertEqual(p['last_order_import']['skipped'],1)
        self.assertEqual(app.report(p)['net'],18.8)
        update=HEAD+'闲鱼,A1,19.90,5,1.10\n'
        with self.assertRaises(ValueError):app.import_orders(p,{'csv':update})
        p=app.import_orders(p,{'csv':update,'replace':True})
        p=app.metric(p,dict(views=50,leads=10,commission=2,cost=3))
        r=app.report(p);self.assertEqual(r['orders'],1);self.assertEqual(r['net'],12.8)
        with self.assertRaises(ValueError):app.metric(p,dict(views=10,orders=1,sales=10))
    def test_invalid_atomic(self):
        with self.assertRaises(ValueError):app.import_orders(self.p,{'csv':HEAD+'闲鱼,A1,19.90,0,1\n闲鱼,A2,9,10,0\n'})
        self.assertFalse(app.get(self.p['id']).get('order_mode',False))
    def test_manual_overlap_rejected(self):
        p=app.metric(self.p,dict(views=50,orders=1,sales=10))
        with self.assertRaises(ValueError):app.import_orders(p,{'csv':HEAD+'闲鱼,A1,10,0,1\n'})
    def test_export_files(self):
        p=app.generate(self.p,{'mode':'office'})
        with zipfile.ZipFile(io.BytesIO(app.export(p,True))) as z:
            self.assertNotIn('guide.pdf',z.namelist());self.assertNotIn('slides.pptx',z.namelist())
        p=app.approve(p,dict(original=True,quality=True,claims=True,platform=True))
        with zipfile.ZipFile(io.BytesIO(app.export(p))) as z:
            self.assertGreaterEqual(len(PdfReader(io.BytesIO(z.read('guide.pdf'))).pages),2)
            self.assertGreaterEqual(len(Presentation(io.BytesIO(z.read('slides.pptx'))).slides),6)
    def test_long_content(self):
        item={'title':'中文测试','summary':'说明','sections':[{'heading':'测试','body':'中文内容&<测试>'*500}],'limitations':'限制'}
        self.assertGreater(len(PdfReader(io.BytesIO(document_export.pdf(item))).pages),2)
        self.assertGreater(len(Presentation(io.BytesIO(document_export.pptx(item))).slides),6)
