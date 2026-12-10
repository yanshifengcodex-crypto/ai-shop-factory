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
