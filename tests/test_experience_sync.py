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

    def test_receipts_advance_large_backlog(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);(root/"experience-drafts").mkdir()
            for i in range(1,15):
                key=f"ch{i:04d}"
                (root/"experience-drafts"/(key+"-v1.json")).write_text(json.dumps({"kind":"handbook","source_id":key+".md","editorial_version":1,"review_status":"research-only"}))
            saved={}
            def send(token,track,raw):
                d=json.loads(raw)
                if track=="experience-receipts":
                    return {"scope":"ingestion-only","items":[saved[x["id"]] for x in d["items"] if x["id"] in saved]}
                r={"state":"stored-draft","id":d["source_id"],"version":1,"request_sha256":hashlib.sha256(raw).hexdigest(),"digest":"b"*64,"database_verified":True,"published":False}
                saved[d["source_id"]]=r
                return r
            first=sync(root,"",send,check_receipts=True)
            self.assertEqual(len(saved),12);self.assertEqual(first[0]["deferred"],2)
            second=sync(root,"",send,check_receipts=True)
            self.assertEqual(len(saved),14);self.assertTrue(all(x["state"]=="stored-draft" for x in second))

    def test_benefit_markdown_relay(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);(root/"experience-drafts").mkdir()
            key="12345678-1234-1234-1234-123456789abc"
            (root/"experience-drafts"/("benefit-"+key+"-v1.json")).write_text(json.dumps({"schema_version":3,"kind":"benefit","source_id":key,"editorial_version":1,"markdown":"synthetic test"}))
            def send(token,track,raw):
                self.assertEqual(track,"experience")
                return {"state":"stored-draft","id":key,"version":1,"request_sha256":hashlib.sha256(raw).hexdigest(),"digest":"b"*64,"database_verified":True,"published":False}
            self.assertEqual(sync(root,"",send)[0]["state"],"stored-draft")

    def test_material_and_learn_relay(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);(root/"experience-drafts").mkdir()
            ids={"learn-first-order-start":"learn","material-12345678-1234-1234-1234-123456789abc":"material"}
            for key,kind in ids.items():
                (root/"experience-drafts"/(key+"-v1.json")).write_text(json.dumps({"schema_version":3,"kind":kind,"source_id":key,"editorial_version":1,"markdown":"synthetic test"}))
            def send(token,track,raw):
                d=json.loads(raw)
                return {"state":"stored-draft","id":d["source_id"],"version":1,"request_sha256":hashlib.sha256(raw).hexdigest(),"digest":"b"*64,"database_verified":True,"published":False}
            self.assertEqual({x["source_id"]:x["state"] for x in sync(root,"",send)},{k:"stored-draft" for k in ids})

    def test_independent_opportunity_source_precedes_draft(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            for folder in ("experience-drafts","opportunity-sources"):(root/folder).mkdir()
            key="opp-caption-quality"
            src={"id":key,"primary_url":"https://example.org/"}
            raw=json.dumps(src).encode()
            (root/"opportunity-sources"/(key+".json")).write_bytes(raw)
            sha=hashlib.sha256(raw).hexdigest()
            d={"schema_version":3,"kind":"opportunity","source_id":key,"source_sha":sha,"source_url":src["primary_url"],"editorial_version":1,"markdown":"synthetic test"}
            (root/"experience-drafts"/(key+"-v1.json")).write_text(json.dumps(d))
            calls=[]
            def send(token,track,raw):
                calls.append(track)
                if track=="opportunity-source":return {"state":"stored-private-source","source_id":key,"source_sha":sha,"source_url":src["primary_url"],"database_verified":True,"published":False}
                return {"state":"stored-draft","id":key,"version":1,"request_sha256":hashlib.sha256(raw).hexdigest(),"digest":"b"*64,"database_verified":True,"published":False}
            self.assertEqual(sync(root,"",send)[0]["state"],"stored-draft")
            self.assertEqual(calls,["opportunity-source","experience"])
            (root/"opportunity-sources"/(key+".json")).write_text("{}")
            calls.clear()
            self.assertEqual(sync(root,"",send)[0]["state"],"sync-failed")
            self.assertEqual(calls,[])
