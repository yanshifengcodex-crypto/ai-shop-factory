import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from ops_agent.autonomous_release import run, verify_public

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
