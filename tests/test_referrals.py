import unittest
from datetime import date
from ops_agent.referrals import signals, choose
from ops_agent.github_index import extract

class ReferralTests(unittest.TestCase):
    def setUp(self):
        self.offer={"provider_id":"provider-a","offer_id":"free-tier","provider":"Example","title":"Free tier","conditions":"Synthetic conditions","source":"https://github.com/example/list","official_claim_url":"https://example.org/start","campaign":"free-tier","reviewed":True}
        self.record={"provider_id":"provider-a","offer_id":"free-tier","state":"active","checked_on":"2026-12-09","valid_until":"2026-12-31","ownership_verified":True,"terms_verified":True,"user_terms_verified":True,"channel_verified":True,"user_no_worse_than_official":True,"terms_url":"https://example.org/terms","evidence":"Synthetic authorized account record","url":"https://example.org/start?ref=owned-fixture","official_referral_hosts":["example.org"]}
    def route(self,records):
        return choose(self.offer,{"schema_version":1,"programs":records},"https://sidedo.example.org",date(2026,12,9))
    def test_detect_before_tracking_cleanup(self):
        self.assertIn("query:ref",signals("https://example.org/start?ref=someone"))
        self.assertIn("referral-like-path",signals("https://example.org/invite/other"))
        self.assertIn("referral-like-text",signals("https://example.org/start","邀请好友获得福利"))
        self.assertEqual(signals("https://example.org/start?utm_source=blog"),[])
        rows=extract("# 福利\n- [资源](https://example.org/start?ref=someone)","a/b","README.md","a"*40,"福利")
        self.assertEqual(rows[0]["url"],"https://example.org/start")
        self.assertIn("query:ref",rows[0]["referral_hints"])
        self.assertEqual(rows[0]["referral_status"],"needs-program-review")
    def test_owned_link_only_after_exact_match_and_verification(self):
        result=self.route([self.record])
        self.assertEqual(result["benefit"]["claim"],self.record["url"])
        self.assertTrue(result["benefit"]["promoted"])
        self.assertFalse(result["published"])
        self.assertIsNone(result["commission_verified"])
        for patch in [{"provider_id":"other"},{"offer_id":"other"},{"valid_until":"2026-12-08"},{"checked_on":"2026-10-01"},{"ownership_verified":False},{"channel_verified":False},{"user_no_worse_than_official":False},{"url":"https://other.example.org/invite/owned"}]:
            fallback=self.route([{**self.record,**patch}])
            self.assertEqual(fallback["benefit"]["claim"],self.offer["official_claim_url"])
            self.assertFalse(fallback["benefit"]["promoted"])
        self.assertFalse(self.route([])["benefit"]["promoted"])
        with self.assertRaises(ValueError): self.route([self.record,self.record])
    def test_no_third_party_fallback(self):
        self.offer["official_claim_url"]="https://example.org/start?ref=someone"
        with self.assertRaises(ValueError): self.route([])
