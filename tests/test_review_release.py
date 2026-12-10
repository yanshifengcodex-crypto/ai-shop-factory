import unittest,json
from ops_agent.independent_review import digest_item,sha
from ops_agent.review_release import release

class ReviewReleaseTests(unittest.TestCase):
    def test_no_token_or_dry_run_never_requests_and_readback_checks_exact_content(self):
        day="2026-12-10"
        e=dict(category="guide",title="title",summary="summary",action="action",risk="risk",source="https://example.org/guide")
        raw=json.dumps(dict(day=day,state="review-required",published=False,editorial=[e],benefits=[],material=None)).encode()
        row=dict(kind="editorial",index=0,item_sha256=digest_item(e),decision="recommend-approve",note="Verified for local testing only",checks=dict.fromkeys(("source","claims","rights","quality"),True),evidence=[dict(url=e["source"],finding="Synthetic evidence for local test",checked_day=day)],unresolved=[])
        review=dict(schema_version=1,track="editorial",day=day,manifest_sha256=sha(raw),reviewer_role="independent-reviewer",published=False,items=[row])
        def never(*args):self.fail("unexpected request")
        self.assertEqual(release(raw,review,"editorial",request=never)["state"],"dry-run")
        self.assertEqual(release(raw,review,"editorial",apply=True,request=never)["state"],"blocked-unconfigured")
        def fake(path,token=None,payload=None):
            if path=="/health":return {"independent_review_enabled":True}
            if path=="/api/review/content":
                self.assertEqual(token,"x"*32);self.assertEqual(json.loads(payload)["manifest"].encode(),raw)
                return {"state":"review-processed","published":1,"results":[dict(kind="editorial",index=0,state="published",public_id="id",review_id="receipt")]}
            self.assertIsNone(token)
            return {"items":[{**e,"day":day,"id":"id","summary":"different"}]}
        result=release(raw,review,"editorial","x"*32,True,fake)
        self.assertEqual(result["database_published"],1);self.assertEqual(result["public_verified"],0)
        self.assertEqual(result["state"],"release-incomplete")
        def exact(path,*args):
            if path=="/api/editorial":return {"items":[{**e,"day":day,"id":"id"}]}
            return fake(path,*args)
        self.assertEqual(release(raw,review,"editorial","x"*32,True,exact)["public_verified"],1)
        def replay(path,*args):
            if path=="/api/review/content":return {"state":"review-processed","published":0,"results":[dict(kind="editorial",index=0,state="already-published",public_id="id",review_id="receipt")]}
            return exact(path,*args)
        rr=release(raw,review,"editorial","x"*32,True,replay)
        self.assertEqual((rr["state"],rr["newly_published"],rr["public_verified"]),("processed",0,1))
        def blocked(path,*args):
            if path=="/api/review/content":return {"state":"review-processed","published":0,"results":[dict(kind="editorial",index=0,state="stale-or-ineligible")]}
            return fake(path,*args)
        result=release(raw,review,"editorial","x"*32,True,blocked)
        self.assertEqual(result["state"],"release-incomplete")
        self.assertEqual(result["approved"],1)
        self.assertEqual(len(result["blocked"]),1)
        self.assertEqual(result["existing_public"],[])
        def blocked_but_public(path,*args):
            if path=="/api/editorial":return exact(path,*args)
            return blocked(path,*args)
        result=release(raw,review,"editorial","x"*32,True,blocked_but_public)
        self.assertEqual(result["state"],"release-incomplete")
        self.assertEqual(result["database_published"],0)
        self.assertEqual(result["existing_public"][0]["state"],"existing-public-no-independent-receipt")

        row["decision"]="hold"
        def held(path,*args):
            if path=="/api/review/content":return {"state":"review-processed","published":0,"results":[dict(kind="editorial",index=0,state="hold")]}
            return fake(path,*args)
        self.assertEqual(release(raw,review,"editorial","x"*32,True,held)["state"],"review-only")

    def test_benefit_public_readback_never_counts_promoted_as_official(self):
        from ops_agent.review_release import verify_public
        b=dict(title="title",provider="provider",summary="summary",conditions="conditions",category="software",source="https://example.org/pricing",claim="https://example.org/start",expires=None)
        rows=[dict(kind="benefit",index=0,state="published",public_id="id")]
        for promoted in (0,1):
            result=verify_public({"benefits":[b]},"editorial",rows,lambda path:{"items":[{**b,"id":"id","promoted":promoted}]})
            self.assertEqual(result[0]["state"],"public-readback-verified" if promoted==0 else "public-readback-unverified")

    def test_material_full_public_body_not_catalog_metadata_only(self):
        from ops_agent.review_release import verify_public
        pid="11111111-1111-4111-8111-111111111111"
        kit={"title":"Fixture","summary":"Synthetic summary","sections":[{"heading":"one","body":"example"}],"rows":[["a","b","c","d"]],"limitations":"Local fixture"}
        pack={"materials":[{"id":pid,"kit":kit}]};rows=[{"kind":"material","index":0,"state":"published","public_id":pid}]
        def read(path):
            if path=="/api/customer/catalog":return {"goods":[{"id":pid,"title":kit["title"],"summary":kit["summary"],"version":1,"state":"published"}]}
            return {"id":pid,"version":1,"kit":kit}
        self.assertEqual(verify_public(pack,"material",rows,read)[0]["state"],"public-readback-verified")
        def changed(path):
            if path=="/api/materials/detail/"+pid:return {"id":pid,"version":1,"kit":{**kit,"rows":[]}}
            return read(path)
        self.assertEqual(verify_public(pack,"material",rows,changed)[0]["state"],"public-readback-unverified")
