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
