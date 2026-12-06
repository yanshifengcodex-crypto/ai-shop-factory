import csv, io, json, hashlib, tempfile, unittest
from datetime import timedelta
from pathlib import Path
from zipfile import ZipFile
from build import START, ROOT, build, validate, csv_bytes

class DailyTests(unittest.TestCase):
    def test_all_topics(self):
        topics=json.loads((ROOT/'topics.json').read_text(encoding='utf-8'))
        self.assertEqual(len({t['id'] for t in topics}),7)
        with tempfile.TemporaryDirectory() as tmp:
            for i,t in enumerate(topics):
                validate(t)
                p=build(START+timedelta(days=i),tmp,topics)
                with ZipFile(p) as z:
                    self.assertIsNone(z.testzip())
                    m=json.loads(z.read('manifest.json'))
                    self.assertEqual(m['external_posts'],0)
                    self.assertIsNone(m['verified_revenue'])
                    for name,digest in m['sha256'].items():
                        self.assertEqual(hashlib.sha256(z.read(name)).hexdigest(),digest)
                    rows=list(csv.reader(io.StringIO(z.read('material/填写示例.csv').decode('utf-8-sig'))))
                    self.assertEqual(len(rows[0]),len(rows[1]))
            p=build(START+timedelta(days=7),tmp,topics)
            self.assertEqual(json.loads(p.read_text())['state'],'needs-new-topic')
    def test_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp:
            a=build(START,tmp).read_bytes()
            self.assertEqual(a,build(START,tmp).read_bytes())
    def test_formula(self):
        self.assertEqual(list(csv.reader(io.StringIO(csv_bytes([['=1+1','normal']]).decode('utf-8-sig'))))[0],["'=1+1",'normal'])

class ExtendedQueueTests(unittest.TestCase):
    def test_delivery_candidates(self):
        from build import load_topics
        from prepare import prepare
        topics=load_topics()
        self.assertEqual(len(topics),14)
        with tempfile.TemporaryDirectory() as tmp:
            for i,t in enumerate(topics):
                p=build(START+timedelta(days=i),tmp)
                report=prepare(p,Path(tmp)/'review')
                self.assertEqual(report['automated_checks'],'passed')
                self.assertEqual(report['state'],'review-required')
                self.assertEqual(report['cloud_uploads'],0)
                with ZipFile(Path(tmp)/'review'/report['delivery_file']) as z:
                    self.assertEqual(len(z.namelist()),5)
                    self.assertNotIn('manifest.json',z.namelist())
                    self.assertFalse(any(n.startswith('promotion/') for n in z.namelist()))
            p=build(START+timedelta(days=14),tmp)
            self.assertEqual(json.loads(p.read_text())['state'],'needs-new-topic')
    def test_corrupt_manifest(self):
        from prepare import prepare
        with tempfile.TemporaryDirectory() as tmp:
            p=build(START,tmp)
            with ZipFile(p) as z:
                files={n:z.read(n) for n in z.namelist()}
            files['material/使用指南.md']+=b'changed'
            q=Path(tmp)/'changed.zip'
            with ZipFile(q,'w') as z:
                for n,b in files.items():
                    z.writestr(n,b)
            with self.assertRaises(ValueError):
                prepare(q,Path(tmp)/'review')
