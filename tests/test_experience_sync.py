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


class DirectDomainTests(unittest.TestCase):
    def test_direct_origin_rejects_unknown_host_and_missing_identity(self):
        from ops_agent.content_sync import send_with_playwright, DIRECT_ORIGIN
        with self.assertRaises(ValueError):
            send_with_playwright("x"*32,"experience",b"{}",origin="https://example.org")
        with self.assertRaises(RuntimeError):
            send_with_playwright("","experience",b"{}",origin=DIRECT_ORIGIN)

    def test_direct_uses_official_host_no_redirect_and_exact_bytes(self):
        import sys
        from types import SimpleNamespace
        from unittest.mock import MagicMock,patch
        from ops_agent.content_sync import send_with_playwright, DIRECT_ORIGIN
        factory=MagicMock()
        p=factory.return_value.__enter__.return_value
        ctx=p.request.new_context.return_value
        ctx.get.return_value.ok=True
        ctx.get.return_value.json.return_value={"content_ingest_revision":2,"experience_content_revision":6}
        ctx.post.return_value.ok=True
        ctx.post.return_value.body.return_value=b'{"state":"stored-draft"}'
        with patch.dict(sys.modules,{"playwright.sync_api":SimpleNamespace(sync_playwright=factory)}):
            self.assertEqual(send_with_playwright("x"*32,"experience",b"{}",origin=DIRECT_ORIGIN)["state"],"stored-draft")
        p.request.new_context.assert_called_once_with(base_url="https://aiwaik.cn",timeout=45000)
        ctx.get.assert_called_once_with("/health",max_redirects=0)
        ctx.post.assert_called_once_with("/api/research/experience",data=b"{}",headers={"Authorization":"Bearer "+"x"*32,"Content-Type":"application/json"},max_redirects=0)
        ctx.dispose.assert_called_once()

    def test_direct_cli_requires_identity_and_explicit_staging(self):
        import os,sys
        from unittest.mock import patch
        from ops_agent.experience_sync import main
        with patch.dict(os.environ,{"SHOP_RESEARCH_TOKEN":""}),patch.object(sys,"argv",["sync","--direct","--root","/tmp/staging","--output","/tmp/receipt.json"]):
            with self.assertRaises(SystemExit) as e:main()
            self.assertEqual(e.exception.code,2)

    def test_direct_cli_routes_existing_relay_to_official_host(self):
        import os,sys
        from unittest.mock import patch
        from ops_agent.experience_sync import main
        from ops_agent.content_sync import DIRECT_ORIGIN
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            def fake_sync(root_arg,token,request,check_receipts):
                self.assertEqual(root_arg,root)
                self.assertTrue(check_receipts)
                request(token,"experience-receipts",b"{}")
                return [{"state":"stored-draft","database_verified":True,"published":False}]
            with patch.dict(os.environ,{"SHOP_RESEARCH_TOKEN":"x"*32}),patch.object(sys,"argv",["sync","--direct","--root",t,"--output",str(root/"receipt.json")]),patch("ops_agent.experience_sync.sync",side_effect=fake_sync),patch("ops_agent.experience_sync.send_with_playwright") as sender:
                self.assertEqual(main(),0)
                sender.assert_called_once_with("x"*32,"experience-receipts",b"{}",origin=DIRECT_ORIGIN)
            self.assertFalse(json.loads((root/"receipt.json").read_text())["published"])
