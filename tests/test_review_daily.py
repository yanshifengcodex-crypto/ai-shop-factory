import json,tempfile,unittest
from pathlib import Path
from ops_agent.review_daily import run

class ReviewDailyTests(unittest.TestCase):
    def test_missing_review_never_calls_api(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/"inbox").mkdir()
            (root/"inbox"/"2026-12-10.json").write_text("{}")
            def never(*args):self.fail("unexpected API call")
            self.assertEqual(run(root,["2026-12-10"],"x"*64,never),[{"day":"2026-12-10","track":"editorial","state":"review-missing"}])
    def test_invalid_review_never_calls_api(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/"inbox").mkdir();(root/"independent-reviews").mkdir()
            (root/"inbox"/"2026-12-10.json").write_text("{}")
            (root/"independent-reviews"/"2026-12-10-editorial.json").write_text("{}")
            def never(*args):self.fail("unexpected API call")
            self.assertEqual(run(root,["2026-12-10"],"x"*64,never)[0]["state"],"release-unverified")

    def test_historical_requires_exact_manifest_marker_and_complete_body(self):
        from ops_agent.review_daily import reconcile_historical
        from ops_agent.independent_review import sha
        raw=b"exact historical manifest"
        result={"state":"release-incomplete","approved":1,"database_published":0,"public_verified":0,"blocked":[{"kind":"material","index":0,"state":"stale-or-ineligible"}],"existing_public":[{"kind":"material","index":0,"scope":"full-material-body","public_id":"real-id"}]}
        marker={"id":"2026-12-10-reviewed-daily-v1","day":"2026-12-10","mode":"historical-operator-document-review","independent_receipt":False,"manifest_sha256":{"material":sha(raw)},"created":1}
        read=lambda path:{"historical_daily_release":marker}
        r=reconcile_historical("2026-12-10","material",raw,result,read)
        self.assertEqual(r["state"],"historical-operator-public-verified")
        self.assertEqual(r["public_verified"],0)
        self.assertEqual(r["historical_public_verified"],1)
        self.assertEqual(reconcile_historical("2026-12-10","material",raw+b" ",result,read)["state"],"release-incomplete")
        result["existing_public"][0]["scope"]="catalog-metadata-only"
        self.assertEqual(reconcile_historical("2026-12-10","material",raw,result,read)["state"],"release-incomplete")

    def test_material_revision_preserves_original_and_adds_exact_missing_evidence(self):
        import hashlib
        from ops_agent.independent_review import digest_item,sha
        from ops_agent.review_daily import select_review
        day="2026-12-10"
        urls=["https://example.com/s"+str(i) for i in range(9)]
        item={"sources":urls}
        raw=json.dumps({"day":day,"state":"review-required","published":False,"materials":[item],"sources":[],"collections":[]}).encode()
        ev=[{"url":u,"finding":"Source reviewed with concrete finding.","checked_day":day} for u in urls]
        row={"kind":"material","index":0,"item_sha256":digest_item(item),"decision":"recommend-approve","note":"Review source evidence.","checks":dict.fromkeys(("source","claims","rights","quality"),True),"evidence":ev[:8],"unresolved":[]}
        initial={"schema_version":1,"day":day,"track":"material","manifest_sha256":sha(raw),"reviewer_role":"independent-reviewer","published":False,"items":[row]}
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"review.json"
            original=json.dumps(initial).encode()
            p.write_bytes(original)
            r=json.loads(original)
            r.update(review_revision=2,supersedes_review_git_blob=hashlib.sha1(("blob "+str(len(original))+"\0").encode()+original).hexdigest())
            r["items"][0]["evidence"]=ev
            revision=p.with_name("review-r2.json")
            revision.write_text(json.dumps(r))
            self.assertEqual(len(select_review(p,raw,"material")["items"][0]["evidence"]),9)
            r["items"][0]["decision"]="hold"
            revision.write_text(json.dumps(r))
            with self.assertRaises(ValueError):select_review(p,raw,"material")
            self.assertEqual(p.read_bytes(),original)

    def test_empty_legacy_queue_not_confused_with_missing_reviews(self):
        from ops_agent.review_daily import outcome
        self.assertEqual(outcome([]),"no-manifest")
        self.assertEqual(outcome([{"state":"review-missing"}]),"no-review")
        self.assertEqual(outcome([{"state":"processed"},{"state":"review-missing"}]),"incomplete")
        self.assertEqual(outcome([{"state":"processed"}]),"verified")
