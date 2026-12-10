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

    def test_resource_assessment_applies_to_materials_and_benefits(self):
        from ops_agent.independent_review import validate_resource_assessment,ASSESSMENT_KEYS
        text="Synthetic local assessment evidence for regression only."
        def review(keys):return {"resource_quality":dict.fromkeys(keys,True),"editorial_assessment":{"version":1,"dimensions":{k:{"score":4,"excerpt":text,"finding":"Distinct synthetic regression dimension "+k} for k in ASSESSMENT_KEYS},"improvement":"Local fixture; replace with actual reviewed evidence."}}
        k={"summary":text,"sections":[{"heading":str(i),"body":(text+" "+str(i)+" ")*4} for i in range(4)],"rows":[["phase",str(i),"pending","fixture"] for i in range(4)],"limitations":"Synthetic only"}
        m={"kit":k};r=review(("usable_example","task_specific","acceptance","rights_delivery"))
        self.assertEqual(validate_resource_assessment("material",m,r),24)
        r["resource_quality"]["acceptance"]=False
        with self.assertRaises(ValueError):validate_resource_assessment("material",m,r)
        labels=("领取步骤","适用资格","免费范围","绑卡与续费","超额费用","期限与地区")
        b={"summary":text,"conditions":"\n".join(x+"："+text for x in labels),"missing":[],"promoted":False}
        r=review(("eligibility","claim_steps","billing","expiry_region","official_entry"))
        self.assertEqual(validate_resource_assessment("benefit",b,r),24)
        b["conditions"]=b["conditions"].replace("绑卡与续费：","")
        with self.assertRaises(ValueError):validate_resource_assessment("benefit",b,r)
