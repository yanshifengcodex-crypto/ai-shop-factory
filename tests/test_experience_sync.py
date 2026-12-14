import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from ops_agent.experience_sync import sync

class ExperienceRelay(unittest.TestCase):
    def test_private_image_then_exact_draft(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);(root/"experience-drafts").mkdir();(root/"experience-assets").mkdir()
            sha="a"*64
            (root/"experience-assets"/(sha+".json")).write_text(json.dumps({"sha256":sha}))
            draft={"kind":"handbook","source_id":"ch0001.md","editorial_version":2,"review_status":"review-required","presentation":{"cover":{"asset_sha":sha},"blocks":[]}}
            (root/"experience-drafts"/"ch0001-v2.json").write_text(json.dumps(draft))
            calls=[]
            def send(token,track,raw):
                calls.append(track)
                if track=="experience-image":return {"state":"stored-private-image","sha256":sha,"database_verified":True,"published":False}
                return {"state":"stored-draft","id":"ch0001.md","version":2,"request_sha256":hashlib.sha256(raw).hexdigest(),"digest":"b"*64,"database_verified":True,"published":False}
            result=sync(root,"",send)
            self.assertEqual(calls,["experience-image","experience"])
            self.assertEqual(result[0]["state"],"stored-draft")
            self.assertFalse(result[0]["published"])
            self.assertEqual(sync(root,"",lambda *_:{"published":True})[0]["state"],"sync-failed")
