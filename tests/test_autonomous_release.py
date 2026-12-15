import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from ops_agent.autonomous_release import run, verify_public, ReleaseHTTPError, post_with_retry

class AutonomousReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.id="learn-example"
        self.d={"source_id":self.id,"kind":"learn","editorial_version":1,"title":"Example guide","markdown":"Exact body","images":[]}
        self.p={"id":self.id,"version":1,"mode":"ai-policy-review","decision":"publish","digest":"a"*64}
        for folder in ("experience-drafts","autonomous-reviews"):
            (self.root/folder).mkdir()
        raw=json.dumps(self.d).encode()
        self.p["request_sha256"]=hashlib.sha256(raw).hexdigest()
        (self.root/"experience-drafts/learn-example-v1.json").write_bytes(raw)
        (self.root/"autonomous-reviews/learn-example-v1.json").write_text(json.dumps(self.p))
        self.calls=[]
        self.published=False
    def request(self,path,token=None,body=None):
        self.calls.append((path,token))
        if path=="/health":return {"autonomous_publication_enabled":True}
        if path.startswith("/api/experience/public"):
            return {"experience":self.d if self.published else None}
        if path=="/api/review/experience/auto":
            self.assertEqual(token,"x"*40)
            self.published=True
            return {"state":"approved","mode":"ai-policy-review","id":self.id,"version":1,"digest":self.p["digest"],"score":90}
        raise AssertionError(path)
    def test_no_fallback(self):
        result=run(self.root,"",self.request)
        self.assertEqual(result["state"],"blocked-review-credential")
        self.assertEqual(self.calls,[])
    def test_exact_release_and_anonymous_readback(self):
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["records"][0]["state"],"public-readback-verified")
        self.assertTrue(result["records"][0]["published"])
        self.assertTrue(all(token is None for path,token in self.calls if path.startswith("/api/experience/public")))
    def test_mutated_archive_never_sends_approval(self):
        (self.root/"experience-drafts/learn-example-v1.json").write_text("{}")
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["state"],"incomplete")
        self.assertFalse(any(path=="/api/review/experience/auto" for path,token in self.calls))
    def test_public_body_mismatch(self):
        self.assertFalse(verify_public(self.d,lambda path:{"experience":{**self.d,"markdown":"other"}}))
    def test_existing_public_not_new_release(self):
        self.published=True
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["records"][0]["state"],"existing-public-verified")
        self.assertFalse(any(path=="/api/review/experience/auto" for path,token in self.calls))

    def test_transient_publish_retry_exact_payload(self):
        calls=[];delays=[]
        def request(path,token,raw):
            calls.append((path,token,raw))
            if len(calls)<3:raise ReleaseHTTPError(503,"jwks-transport-dns")
            return {"state":"approved"}
        self.assertEqual(post_with_retry(request,"x"*40,b"exact",delays.append)["state"],"approved")
        self.assertEqual(calls,[("/api/review/experience/auto","x"*40,b"exact")]*3)
        self.assertEqual(delays,[2,4])
    def test_never_retry_policy_denial_or_expose_raw_error(self):
        calls=[]
        def request(*args):
            calls.append(args)
            raise ReleaseHTTPError(401,"not-an-allowed-diagnostic")
        with self.assertRaises(ReleaseHTTPError) as c:
            post_with_retry(request,"x"*40,b"exact",lambda _:self.fail("retried denied request"))
        self.assertEqual(len(calls),1)
        self.assertIsNone(c.exception.diagnostic)

    def test_oidc_refuses_stale_deployment(self):
        token="a"*40+"."+"b"*40+"."+"c"*40
        def request(path,token=None,body=None):
            self.assertEqual(path,"/health")
            return {"autonomous_publication_enabled":True,"autonomous_publication_oidc_enabled":True,"publication_transport_revision":2}
        result=run(self.root,token,request)
        self.assertEqual(result["state"],"blocked-deployment-version")
        self.assertEqual(result["observed"],2)

    def test_disallowed_redirect_is_not_retried(self):
        calls=[]
        def request(*args):
            calls.append(args)
            raise ReleaseHTTPError(503,"jwks-redirect-target-disallowed")
        with self.assertRaises(ReleaseHTTPError) as c:
            post_with_retry(request,"x"*40,b"exact",lambda _:self.fail("retried disallowed redirect"))
        self.assertEqual(len(calls),1)
        self.assertEqual(c.exception.diagnostic,"jwks-redirect-target-disallowed")

    def test_direct_d1_review_needs_no_archived_body_and_verifies_exact_public_fingerprint(self):
        (self.root/"experience-drafts/learn-example-v1.json").unlink()
        self.p.update(transport="d1-direct",kind="learn")
        (self.root/"autonomous-reviews/learn-example-v1.json").write_text(json.dumps(self.p))
        value=json.dumps([self.d["title"],1,self.d["markdown"],[]],ensure_ascii=False,separators=(",",":")).encode()
        def request(path,token=None,body=None):
            if path=="/health":return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            data=self.request(path,token,body)
            if path=="/api/review/experience/auto":data.update(public_readback_sha256=hashlib.sha256(value).hexdigest(),public_image_sha256=[])
            return data
        result=run(self.root,"x"*40,request)
        self.assertEqual(result["records"][0]["state"],"public-readback-verified")
        self.d["markdown"]="unexpected public edit"
        result=run(self.root,"x"*40,request)
        self.assertEqual(result["records"][0]["state"],"approved-readback-unverified")

    def test_direct_d1_review_blocked_on_legacy_server(self):
        self.p.update(transport="d1-direct",kind="learn")
        (self.root/"autonomous-reviews/learn-example-v1.json").write_text(json.dumps(self.p))
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["records"][0]["state"],"blocked-direct-publication")
        self.assertFalse(any(path=="/api/review/experience/auto" for path,token in self.calls))
