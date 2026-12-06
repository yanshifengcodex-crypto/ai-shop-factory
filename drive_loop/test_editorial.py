import unittest
from editorial import prepare

class EditorialTests(unittest.TestCase):
    def test_public_leads_are_deduped_and_not_published(self):
        e={"title":"Public workflow discussion","url":"https://news.ycombinator.com/item?id=123"}
        state={"date":"2026-12-07","opportunity":{"title":"Small business workflow","state":"public-leads","experiment_proposal":"Build one local example","evidence":[e,e,{"title":"bad","url":"https://example.org/"}],"verified_revenue":500}}
        r=prepare(state)
        self.assertFalse(r["published"])
        self.assertEqual(len(r["items"]),1)
        self.assertEqual(len(r["items"][0]["evidence"]),1)
        self.assertIsNone(r["items"][0]["verified_revenue"])
    def test_no_evidence_does_not_invent_news(self):
        r=prepare({"date":"2026-12-07","opportunity":{"title":"Example","state":"research-unavailable","experiment_proposal":"Try a thing","evidence":[]}})
        self.assertEqual(r["state"],"no-supported-candidate")
        self.assertEqual(r["items"],[])

if __name__=="__main__":unittest.main()
