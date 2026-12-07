import datetime as dt
import hashlib
import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from experiments import run
from quark_delivery import perform, result, upload_receipt, share_receipt

class ExecutionTests(unittest.TestCase):
    def test_each_local_prototype(self):
        with tempfile.TemporaryDirectory() as tmp:
            for topic in ["small-business-automation","developer-tools","learning-support"]:
                r=run(topic,Path(tmp)/topic)
                self.assertEqual(r["state"],"prototype-passed")
                self.assertEqual(r["external_spend"],0)
                self.assertIsNone(r["verified_revenue"])
                self.assertEqual(len(r["checks"]),3)
    def test_offline_tool_candidate_runs_and_rejects_bad_input(self):
        import json
        import subprocess
        import sys
        from zipfile import ZipFile
        with tempfile.TemporaryDirectory() as tmp:
            for topic in ["small-business-automation","developer-tools","learning-support"]:
                root=Path(tmp)/topic
                report=run(topic,root)
                candidate=report["tool_candidate"]
                pack=root/candidate["file"]
                self.assertEqual(hashlib.sha256(pack.read_bytes()).hexdigest(),candidate["sha256"])
                self.assertEqual(candidate["state"],"review-required")
                self.assertFalse(candidate["published"])
                self.assertIsNone(candidate["verified_revenue"])
                trial=root/"trial";trial.mkdir()
                with ZipFile(pack) as z:
                    self.assertIsNone(z.testzip())
                    manifest=json.loads(z.read("manifest.json"))
                    for name,digest in manifest["sha256"].items():
                        payload=z.read(name)
                        self.assertEqual(hashlib.sha256(payload).hexdigest(),digest)
                        (trial/name).write_bytes(payload)
                command=[sys.executable,str(trial/"prototype-tool.py"),topic]
                executed=subprocess.run(command+[str(trial/"example-input.json")],capture_output=True,text=True,timeout=10)
                self.assertEqual(executed.returncode,0,executed.stderr)
                self.assertEqual(json.loads(executed.stdout),json.loads((trial/"example-output.json").read_text(encoding="utf-8")))
                bad=trial/"bad.json";bad.write_text('{"private":"sentinel-private-data"}',encoding="utf-8")
                rejected=subprocess.run(command+[str(bad)],capture_output=True,text=True,timeout=10)
                self.assertEqual(rejected.returncode,2)
                self.assertNotIn("sentinel-private-data",rejected.stderr)
                self.assertEqual(rejected.stdout,"")
    def test_quark_receipts_reject_unknown_or_partial(self):
        with self.assertRaises(ValueError):result('{"type":"result","action":"upload","code":-204,"data":{}}',"upload")
        with self.assertRaises(ValueError):upload_receipt({"fileCount":1,"successCount":0,"totalSize":10,"fids":[]},10)
        with self.assertRaises(ValueError):share_receipt({"share_url":"https://example.org/s/a","passcode":"AB12"})
    def test_dry_run_and_provider_receipt_with_fake_cli_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/"test.db";db=sqlite3.connect(path)
            data=b"%PDF-1.4\n"+b"0"*2000+b"\n%%EOF";digest=hashlib.sha256(data).hexdigest()
            (root/"private-materials").mkdir();(root/"private-materials"/(digest+".pdf")).write_bytes(data)
            db.execute("CREATE TABLE sf_library(sha256 TEXT PRIMARY KEY,state TEXT,stored INTEGER,rights_note TEXT,bytes INTEGER)")
            db.execute("INSERT INTO sf_library VALUES(?,?,?,?,?)",(digest,"delivery-review-passed",1,"Synthetic fixture",len(data)));db.commit()
            calls=[]
            def fake(skill,args):
                calls.append(args)
                return {"fileCount":1,"successCount":1,"totalSize":len(data),"fids":["fixture"]} if args[0]=="upload" else {"share_url":"https://pan.quark.cn/s/fixture","passcode":"AB12"}
            self.assertEqual(perform(db,path,digest,"folder",root,"upload",False,fake)["state"],"ready-for-authorized-execution")
            self.assertEqual(calls,[])
            with patch.dict(os.environ,{"SHOP_QUARK_UPLOAD":"0","SHOP_QUARK_SHARE":"0"}):
                with self.assertRaises(ValueError):perform(db,path,digest,"folder",root,"upload",True,fake)
            with patch.dict(os.environ,{"SHOP_QUARK_UPLOAD":"1","SHOP_QUARK_SHARE":"1"}):
                self.assertEqual(perform(db,path,digest,"folder",root,"upload",True,fake)["state"],"upload-receipt")
                with self.assertRaises(ValueError):perform(db,path,digest,"folder",root,"upload",True,fake)
                self.assertEqual(perform(db,path,digest,"folder",root,"share",True,fake)["state"],"private-share-receipt")
            self.assertEqual(len(calls),2);db.close()

if __name__=="__main__":unittest.main()
