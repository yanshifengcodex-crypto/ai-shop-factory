import datetime as dt
import tempfile
import unittest
from pathlib import Path
from demand_research import load, plan, normalize, run

DAY=dt.date(2026,12,6)

class DemandResearchTests(unittest.TestCase):
    def test_current_event_priority_and_expiry(self):
        categories=load()
        self.assertEqual(plan(DAY,categories)[0]["id"],"graduate-exam-2027")
        after=plan(dt.date(2026,12,21),categories)
        self.assertNotIn("graduate-exam-2027",[x["id"] for x in after])
        self.assertEqual(after[0]["id"],"graduate-employment")
    def test_no_population_claim_for_supply_or_hypothesis(self):
        ranks={r["id"]:r for r in plan(DAY,load())}
        self.assertEqual(ranks["university-courses"]["fresh_population_signals"],0)
        self.assertEqual(ranks["office-practice"]["fresh_population_signals"],0)
    def test_candidates_only_public_catalog_links(self):
        rows=normalize([{"title":"Calculus","url":"https://open.umn.edu/opentextbooks/textbooks/calculus"},
                        {"title":"Duplicate","url":"https://open.umn.edu/opentextbooks/textbooks/calculus"},
                        {"title":"Untrusted","url":"https://example.org/textbooks/1"}])
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["rights"],"link-only")
        self.assertEqual(rows[0]["state"],"metadata-candidate")
    def test_provider_failure_and_no_revenue_claim(self):
        def fail(q):raise OSError("offline")
        with tempfile.TemporaryDirectory() as tmp:
            r=run(DAY,tmp,fetch=fail)
            self.assertEqual(r["textbook_status"],"provider-unavailable")
            self.assertEqual(r["textbook_candidates"],[])
            self.assertIsNone(r["verified_revenue"])
            self.assertTrue((Path(tmp)/"demand-research.json").is_file())


    def test_selected_demand_pack_is_real_and_readable(self):
        import hashlib, json, csv, io
        from zipfile import ZipFile
        def offline(q):raise OSError("offline fixture")
        with tempfile.TemporaryDirectory() as tmp:
            a=run(DAY,Path(tmp)/"a",fetch=offline)
            b=run(DAY,Path(tmp)/"b",fetch=offline)
            pack=a["demand_pack"]
            self.assertEqual(pack["state"],"review-required")
            self.assertFalse(pack["published"])
            self.assertFalse(pack["source_links_rechecked"])
            self.assertIsNone(pack["verified_revenue"])
            self.assertEqual(pack["third_party_files_copied"],0)
            self.assertEqual(pack["sha256"],b["demand_pack"]["sha256"])
            p=Path(tmp)/"a"/pack["file"]
            self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(),pack["sha256"])
            with ZipFile(p) as z:
                self.assertIsNone(z.testzip())
                m=json.loads(z.read("manifest.json"))
                self.assertEqual(m["topic"],a["selected"])
                self.assertEqual(set(z.namelist()),set(m["sha256"])|{"manifest.json"})
                for name,digest in m["sha256"].items():
                    self.assertEqual(hashlib.sha256(z.read(name)).hexdigest(),digest)
                guide=z.read("原创操作指南.md").decode()
                self.assertIn("准考证",guide)
                self.assertIn("未重新核实",guide)
                rows=list(csv.reader(io.StringIO(z.read("行动记录表.csv").decode("utf-8-sig"))))
                self.assertEqual(len(rows),pack["tasks"]+1)
                self.assertTrue(all(r[5]=="待核对" for r in rows[1:]))
    def test_pack_changes_with_expired_exam_topic(self):
        from zipfile import ZipFile
        with tempfile.TemporaryDirectory() as tmp:
            r=run(dt.date(2026,12,21),tmp,fetch=lambda q:[])
            self.assertEqual(r["selected"],"graduate-employment")
            with ZipFile(Path(tmp)/r["demand_pack"]["file"]) as z:
                guide=z.read("原创操作指南.md").decode()
                self.assertIn("投递",guide)
                self.assertNotIn("准考证",guide)
    def test_every_supported_topic_has_distinct_action_sheet(self):
        from demand_research import make_demand_pack
        from zipfile import ZipFile
        with tempfile.TemporaryDirectory() as tmp:
            sheets=set()
            for c in load():
                result=make_demand_pack(DAY,tmp,c)
                self.assertEqual(result["state"],"review-required")
                with ZipFile(Path(tmp)/result["file"]) as z:
                    sheets.add(z.read("行动记录表.csv"))
            self.assertEqual(len(sheets),len(load()))
            self.assertEqual(make_demand_pack(DAY,tmp,{"id":"unknown"})["state"],"unsupported-topic")

if __name__=="__main__":
    unittest.main()
