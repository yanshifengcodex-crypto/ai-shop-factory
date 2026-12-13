import unittest,json
from ops_agent.independent_review import digest_item,sha
from ops_agent.review_supplement import sync,report_state

class SupplementTests(unittest.TestCase):
    def test_empty_is_not_verified_and_strict_by_default(self):
        self.assertEqual(report_state([]),("no-eligible-batches",1))
        self.assertEqual(report_state([],True),("no-eligible-batches",0))
        self.assertEqual(report_state([{"state":"pair-missing"}],True),("incomplete",1))
        self.assertEqual(report_state([{"release":{"state":"processed"}}],True),("verified",0))

    def test_exact_ingest_required_before_release(self):
        day="2026-12-10";e=dict(category="guide",title="title",summary="summary",action="action",risk="risk",source="https://example.org/guide")
        raw=json.dumps(dict(day=day,batch_id="extra-1",state="review-required",published=False,editorial=[e],benefits=[],material=None)).encode()
        review=dict(schema_version=1,track="editorial",day=day,batch_id="extra-1",manifest_sha256=sha(raw),reviewer_role="independent-reviewer",published=False,items=[dict(kind="editorial",index=0,item_sha256=digest_item(e),decision="recommend-approve",note="Local synthetic regression only",checks=dict.fromkeys(("source","claims","rights","quality"),True),evidence=[dict(url=e["source"],finding="Synthetic local evidence only",checked_day=day)],unresolved=[])])
        def wrong(path,*args):
            self.assertEqual(path,"/api/research/inbox")
            return {}
        with self.assertRaises(ValueError):sync(raw,review,"x"*64,"x"*64,wrong)
        def exact(path,*args):
            if path=="/api/research/inbox":return dict(day=day,batch_id="extra-1",state="stored-draft",database_verified=True,published=False,duplicate=False,request_sha256=sha(raw),editorial=1,benefits=0,materials=0,skipped=0)
            if path=="/health":return {"independent_review_enabled":True}
            if path=="/api/review/content":return {"state":"review-processed","published":1,"results":[dict(kind="editorial",index=0,state="published",public_id="id",review_id="receipt")]}
            return {"items":[{**e,"day":day,"id":"id"}]}
        rr=sync(raw,review,"x"*64,"x"*64,exact)
        self.assertEqual(rr["release"]["public_verified"],1)
        self.assertFalse(rr["ingest"]["duplicate"])
