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

if __name__=="__main__":
    unittest.main()
