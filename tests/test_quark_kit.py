import hashlib,json,os,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from drive_loop.quark_kit import delivery_status, execute
class QuarkKitTests(unittest.TestCase):
    def test_upload_readback_share_gates(self):
        gid="6bc26cf4-5a71-4b5c-9568-74416b44e78f"
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);name="sidedo-"+gid+"-v1.zip";data=b"local synthetic fixture";(p/name).write_bytes(data)
            (p/"prepared.json").write_text(json.dumps({"id":gid,"version":1,"filename":name,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest(),"rights_scope":"original-kit-only"}))
            self.assertEqual(delivery_status(p), {"state": "public-kit-prepared"})
            def call(skill,args):
                if args[0]=="upload":return {"fileCount":1,"successCount":1,"totalSize":len(data),"fids":["file123"]}
                if args[0]=="share":return {"share_url":"https://pan.quark.cn/s/test123"}
                if args[0]=="share-detail":return {"files":[{"filename":name,"size":len(data)}]}
                self.fail("unexpected command")
            with patch.dict(os.environ,{"SHOP_QUARK_UPLOAD":"1","SHOP_QUARK_SHARE":"1"}):
                run=lambda stage,download=None:execute(p,p,"folder123",stage,download,call)
                self.assertEqual(run("upload")["state"],"uploaded")
                with self.assertRaises(ValueError):run("upload")
                with self.assertRaises(ValueError):run("share")
                with self.assertRaises(ValueError):run("verify",p/name)
                (p/"download.zip").write_bytes(b"wrong")
                with self.assertRaises(ValueError):run("verify",p/"download.zip")
                (p/"download.zip").write_bytes(data)
                self.assertEqual(run("verify",p/"download.zip")["state"],"readback-verified")
                self.assertEqual(run("share")["state"],"share-created")
                self.assertFalse(run("check-share")["attribution_verified"])
                self.assertEqual(delivery_status(p, now=0),
                                 {"state": "share-verified", "needs_reconciliation": False})
                self.assertEqual(delivery_status(p, now=9_999_999_999),
                                 {"state": "share-verification-expired"})


class QuarkAuthorizationTests(unittest.TestCase):
    def test_probe_never_exposes_account_data(self):
        from drive_loop.quark_kit import authorization_status
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(authorization_status(folder)["state"], "missing-official-cli")
            entry = Path(folder) / "scripts/quark-drive.cjs"
            entry.parent.mkdir()
            entry.touch()

            def call(skill, args):
                self.assertEqual(args, ["get-user-info"])
                return {"account": "private"}

            self.assertEqual(authorization_status(folder, call),
                             {"state": "authorized", "directory_access_verified": False})
