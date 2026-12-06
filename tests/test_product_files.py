import io, tempfile, unittest, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
import app, product_files as pf
class ProductFilesTests(unittest.TestCase):
    def test_xlsx_structure_and_formula_safety(self):
        data=pf.xlsx([['任务<&','待办','=2+2','备注']], '测试')
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            self.assertIsNone(z.testzip())
            self.assertEqual(len(z.namelist()),6)
            for name in z.namelist(): ET.fromstring(z.read(name))
            sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
            ns={'x':pf.MAIN}
            self.assertEqual(sheet.find(".//x:c[@r='C2']/x:is/x:t",ns).text,'=2+2')
            self.assertEqual(sheet.find(".//x:c[@r='C2']",ns).get('t'),'inlineStr')
            self.assertIsNone(sheet.find('.//x:f',ns))
            self.assertEqual(sheet.find('.//x:autoFilter',ns).get('ref'),'A1:D2')
    def test_pack_files_and_preview_boundary(self):
        with tempfile.TemporaryDirectory() as d:
            old=app.DB;app.DB=Path(d)/'test.sqlite'
            try:
                p=app.new(dict(topic='资料',audience='用户',problem='需求',price=19.9))
                p=app.generate(p,{'mode':'office'})
                with zipfile.ZipFile(io.BytesIO(app.export(p,preview=True))) as z:
                    self.assertNotIn('worksheet.xlsx',z.namelist())
                    self.assertNotIn('checklist.html',z.namelist())
                p=app.approve(p,dict(original=True,quality=True,claims=True,platform=True))
                with zipfile.ZipFile(io.BytesIO(app.export(p))) as z:
                    for n in ('worksheet.xlsx','checklist.html','listing.html','cover.svg'):self.assertIn(n,z.namelist())
                    self.assertIn('progress',z.read('checklist.html').decode())
                    self.assertIn('cover.svg',z.read('listing.html').decode())
            finally:app.DB=old
    def test_escape(self):
        item={'title':'<script>alert(1)</script>','summary':'测试','rows':[['<img src=x>','"','<x>','</textarea>']],'sections':[{'heading':'<b>'}],'marketing':'<a>','limitations':'<x>'}
        page=pf.checklist(item)
        self.assertNotIn('<script>alert(1)</script>',page)
        self.assertIn('&lt;/textarea&gt;',page)
        self.assertNotIn('<img src=x>',page)
        self.assertNotIn('<script>alert(1)</script>',pf.listing(item))
