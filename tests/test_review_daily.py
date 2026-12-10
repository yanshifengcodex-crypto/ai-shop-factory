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
