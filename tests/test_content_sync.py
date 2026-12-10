import hashlib,json,tempfile,unittest
from pathlib import Path
from ops_agent.content_sync import sync

class ContentSyncTests(unittest.TestCase):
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
