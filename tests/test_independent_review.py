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

    def test_general_editorial_types_and_quality(self):
        from ops_agent.independent_review import validate_editorial_quality,ROLES,EDITORIAL_QUALITY
        for category,roles in ROLES.items():
            with self.subTest(category=category):
                item={"category":category,"detail":{"version":2,"sections":[{"heading":"Section "+role,"role":role,"body":("Synthetic local test of role "+role+"; no real article. ")*5} for role in roles],"related_kits":[],"attachment_notes":[]}}
                row={"editorial_quality":dict.fromkeys(EDITORIAL_QUALITY,True)}
                validate_editorial_quality(item,row)
                item["detail"]["sections"][0]["role"]="risk"
                with self.assertRaises(ValueError):validate_editorial_quality(item,row)
                item["detail"]["sections"][0]["role"]=roles[0]
                row["editorial_quality"]["title_match"]=False
                with self.assertRaises(ValueError):validate_editorial_quality(item,row)

    def test_assessment_requires_specific_body_evidence_and_no_low_dimension(self):
        from ops_agent.independent_review import validate_editorial_assessment,ASSESSMENT_KEYS
        detail={"sections":[{"body":"A concrete synthetic excerpt for local tests only."}]}
        review={"editorial_assessment":{"version":1,"dimensions":{k:{"score":4,"excerpt":"concrete synthetic excerpt","finding":"Local regression checks the distinct dimension "+k} for k in ASSESSMENT_KEYS},"improvement":"Replace synthetic fixtures with real evidence in production."}}
        self.assertEqual(validate_editorial_assessment(detail,review),24)
        review["editorial_assessment"]["dimensions"]["readability"]["score"]=2
        with self.assertRaises(ValueError):validate_editorial_assessment(detail,review)
        review["editorial_assessment"]["dimensions"]["readability"]["score"]=4
        review["editorial_assessment"]["dimensions"]["expression"]["excerpt"]="not in article"
        with self.assertRaises(ValueError):validate_editorial_assessment(detail,review)
