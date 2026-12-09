import copy
import unittest
from pathlib import Path
from ops_agent.knowledge_plan import read, validate_plan, validate_result

PLAN=Path(__file__).resolve().parents[1]/"docs/ops-agent/plans/2026-12-10.json"

class KnowledgePlanTests(unittest.TestCase):
    def test_actual_proposed_plan_covers_both_tracks_and_review(self):
        p=read(PLAN)
        self.assertEqual(validate_plan(p)["tasks"],len(p["tasks"]))
        self.assertTrue(3<=len(p["tasks"])<=8)
        self.assertIn("persona-coverage",{t["id"] for t in p["tasks"]})
        self.assertEqual(set(validate_plan(p)["tracks"]),{"benefit","material","review"})
        for patch in ({"delivery":"none"},{"track":"benefit"},{"sources":["https://example.org/?token=secret"]}):
            q=copy.deepcopy(p);q["tasks"][2].update(patch)
            with self.assertRaises(ValueError):validate_plan(q)
    def test_result_requires_coverage_and_revenue_evidence(self):
        p=read(PLAN)
        r={"schema_version":1,"day":p["day"],"state":"review-required","published":False,
           "results":[{"id":t["id"],"state":"blocked","evidence":[],"observed":"Synthetic test fixture; no actual execution","next_action":"Check access before proceeding"} for t in p["tasks"]],
           "metrics":{"benefit_confirmed_new_users":None,"drive_confirmed_new_users":None,"settled_revenue_fen":None},"verified_receipt_refs":[],"next_plan_inputs":["Synthetic test fixture only"]}
        self.assertFalse(validate_result(r,p)["truth_verified"])
        r["metrics"]["settled_revenue_fen"]=100
        with self.assertRaises(ValueError):validate_result(r,p)
        r["metrics"]["settled_revenue_fen"]=None
        r["results"].pop()
        with self.assertRaises(ValueError):validate_result(r,p)
