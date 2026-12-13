import hashlib,json,tempfile,unittest
from pathlib import Path
from ops_agent.content_sync import sync,acceptance

class ContentSyncTests(unittest.TestCase):
    def test_empty_code_push_does_not_claim_ingestion(self):
        self.assertEqual(acceptance([],True),("no-eligible-manifests",1))
        self.assertEqual(acceptance([],True,True),("no-eligible-manifests",0))
        self.assertEqual(acceptance([{"state":"stored-draft","evidence_path":"public-d1-receipt"}],True,True),("direct-evidence-missing",1))
        self.assertEqual(acceptance([{"state":"sync-failed"}],False,True),("incomplete",1))
        self.assertEqual(acceptance([{"state":"stored-draft","evidence_path":"direct-api"}],True,True),("verified",0))

    def test_exact_bytes_and_blocked_without_token(self):
        day="2026-12-10"
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);(root/"inbox").mkdir()
            raw=(json.dumps({"day":day,"state":"review-required","published":False,"editorial":[],"benefits":[],"material":None},indent=2)+"\n").encode()
            (root/"inbox"/(day+".json")).write_bytes(raw)
            def never(*args):self.fail("must not call unconfigured transport")
            self.assertEqual(sync(root,"",[day],never)[0]["state"],"blocked-unconfigured")
            def send(token,track,data):
                self.assertEqual(data,raw)
                return {"track":track,"day":day,"request_sha256":hashlib.sha256(data).hexdigest(),"database_verified":True,"published":False,"skipped":0,"editorial":0,"benefits":0,"materials":0,"state":"no-qualified-content"}
            self.assertEqual(sync(root,"x"*32,[day],send)[0]["state"],"no-qualified-content")
            self.assertEqual(sync(root,"x"*32,[day],lambda *args:{"state":"stored-draft"})[0]["state"],"sync-failed")

    def test_sanitized_edge_diagnosis(self):
        from ops_agent.content_sync import SyncHTTPError
        e=SyncHTTPError(403,{"content-type":"text/html","cf-mitigated":"challenge","cf-ray":"private","authorization":"Bearer private"})
        self.assertEqual(e.diagnostic["layer_hint"],"edge-challenge")
        self.assertNotIn("private",str(e.diagnostic))
        self.assertEqual(SyncHTTPError(403,{"content-type":"application/json"}).diagnostic["layer_hint"],"undetermined")

    def test_recovery_requires_exact_digest_counts_and_fresh_receipt(self):
        from ops_agent.content_sync import reconcile
        from datetime import datetime
        day="2026-12-10";now=int(datetime.fromisoformat(day+"T09:00:00+08:00").timestamp())
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);(root/"inbox").mkdir()
            raw=json.dumps({"day":day,"state":"review-required","published":False,"editorial":[{}],"benefits":[],"material":None}).encode()
            (root/"inbox"/(day+".json")).write_bytes(raw)
            rec={"day":day,"state":"stored-draft","digest":hashlib.sha256(raw).hexdigest(),"checked":now,"editorial":1,"benefits":0,"materials":0,"skipped":0}
            def failed():return [{"day":day,"track":"editorial","state":"sync-failed"}]
            for patch in ({"digest":"0"*64},{"editorial":2},{"checked":now-86400},{"skipped":1}):
                self.assertFalse(reconcile(root,failed(),lambda _:{"runs":[{**rec,**patch}]},now)[0]["recovery_verified"])
            got=reconcile(root,failed(),lambda _:{"runs":[rec]},now)[0]
            self.assertTrue(got["database_verified"]);self.assertEqual(got["direct_state"],"sync-failed")
            self.assertEqual(got["evidence_path"],"public-d1-receipt");self.assertFalse(got["published"])
