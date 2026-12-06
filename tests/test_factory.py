import base64, io, tempfile, unittest, zipfile
from pathlib import Path
import app, factory
class FactoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.old=app.DB; app.DB=Path(self.tmp.name)/'test.sqlite'
        self.p=app.new(dict(topic='测试',audience='用户',problem='实际问题',price=19.9))
    def tearDown(self): app.DB=self.old; self.tmp.cleanup()
    def test_templates(self):
        for key in factory.TEMPLATES:
            p=app.generate(self.p,{'mode':key})
            self.assertGreaterEqual(len(p['product']['sections']),4)
            p=app.approve(p,dict(original=True,quality=True,claims=True,platform=True))
            with zipfile.ZipFile(io.BytesIO(app.export(p))) as z: self.assertIn('cover.svg',z.namelist())
    def test_evidence(self):
        p=app.evidence(self.p,dict(url='https://example.com/a',kind='用户需求',note='测试样本',verified=True,observed_price=19.9))
        r=app.research(p); self.assertEqual(r['verified_count'],1); self.assertEqual(r['price_range'],[19.9,19.9])
        self.assertEqual(r['decision'],'继续收集并人工核验')
    def test_promotion(self):
        with self.assertRaises(ValueError): app.promotion(self.p,dict(platform='夸克',url='https://example.com/a'))
        p=app.promotion(self.p,dict(platform='夸克',url='https://example.com/a',authorized=True));self.assertEqual(len(p['promotions']),1)
    def test_auth(self):
        self.assertTrue(factory.authorized(None,{}))
        self.assertFalse(factory.authorized(None,{'SHOP_REQUIRE_AUTH':'1'}))
        env={'SHOP_PASSWORD':'test-secret','SHOP_REQUIRE_AUTH':'1'}
        self.assertFalse(factory.authorized('Basic xxx',env))
        self.assertTrue(factory.authorized('Basic '+base64.b64encode(b'shop:test-secret').decode(),env))
        self.assertFalse(factory.authorized(None,env))
