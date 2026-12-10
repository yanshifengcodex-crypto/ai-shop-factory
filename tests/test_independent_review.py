import json,unittest
from ops_agent.independent_review import validate_review,digest_item,sha

class IndependentReviewTests(unittest.TestCase):
    def test_exact_snapshot_and_fail_closed(self):
        item={"title":"example"};raw=json.dumps({"day":"2026-12-10","state":"review-required","published":False,"editorial":[item],"benefits":[],"material":None}).encode()
        row={"kind":"editorial","index":0,"item_sha256":digest_item(item),"decision":"recommend-approve","note":"Independent evidence reviewed, scope bounded.","checks":dict.fromkeys(("source","claims","rights","quality"),True),"evidence":[{"url":"https://example.com/terms","finding":"Verified original source and scope.","checked_day":"2026-12-10"}],"unresolved":[]}
        review={"schema_version":1,"day":"2026-12-10","track":"editorial","manifest_sha256":sha(raw),"reviewer_role":"independent-reviewer","published":False,"items":[row]}
        self.assertFalse(validate_review(raw,review,"editorial")["published"])
        with self.assertRaises(ValueError):validate_review(raw+b" ",review,"editorial")
        del row["unresolved"]
        with self.assertRaises(ValueError):validate_review(raw,review,"editorial")
        row["unresolved"]=[]
        row["evidence"][0]["checked_day"]="2026-02-30"
        with self.assertRaises(ValueError):validate_review(raw,review,"editorial")
        row["evidence"][0]["checked_day"]="2026-12-10"
        row["note"]="x"*1001
        with self.assertRaises(ValueError):validate_review(raw,review,"editorial")
        row["note"]="Independent evidence reviewed, scope bounded."
        row["checks"]["rights"]=False
        with self.assertRaises(ValueError):validate_review(raw,review,"editorial")
        row["decision"]="hold";self.assertEqual(validate_review(raw,review,"editorial")["counts"]["hold"],1)
        review["items"]=[]
        with self.assertRaises(ValueError):validate_review(raw,review,"editorial")
