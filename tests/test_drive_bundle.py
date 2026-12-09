import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from ops_agent.bundle import build, git_blob, verify_download

ROOT = Path(__file__).resolve().parents[1]
REAL = ROOT / "docs/ops-agent/drive-bundles/n8n-automation-starter-v1/bundle.json"

class DriveBundleTests(unittest.TestCase):
    def test_real_collected_bundle_reproducible_and_readable(self):
        with tempfile.TemporaryDirectory() as directory:
            a,b = Path(directory)/"a.zip",Path(directory)/"b.zip"
            one,two=build(REAL,a),build(REAL,b)
            self.assertEqual(one["files"],7)
            self.assertEqual(one["sha256"],two["sha256"])
            self.assertFalse(one["drive_uploaded"])
            self.assertFalse(one["rights_approved"])
            self.assertEqual(verify_download(a,one["sha256"])["state"],"download-bytes-match")
            with zipfile.ZipFile(a) as z:
                self.assertIsNone(z.testzip())
                self.assertIn(b"Copyright (c) 2026 Pushbuild",z.read("upstream/LICENSE"))
                for name in ("workflow.json","error-alert.json"):
                    workflow=json.loads(z.read("upstream/"+name))
                    self.assertIs(workflow["active"],False)
                    self.assertTrue(all("credentials" not in n for n in workflow["nodes"]))
                self.assertEqual(len(json.loads(z.read("01-试做数据.json"))),5)
                self.assertEqual(len(json.loads(z.read("manifest.json"))["files"]),7)
            a.write_bytes(b"tampered")
            with self.assertRaises(ValueError):verify_download(a,one["sha256"])
    def test_reject_path_traversal_missing_license_or_changed_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            p=Path(directory);(p/"x.csv").write_bytes(b"a,b\n1,2\n")
            m={"schema_version":1,"state":"review-required","published":False,"id":"fixture","title":"Fixture","limitations":"local fixture","files":[{"path":"x.csv","origin":"SideDo original","license":"test","git_blob":git_blob(b"a,b\n1,2\n")}]}
            path=p/"bundle.json"
            def save():
                path.write_text(json.dumps(m))
            original=m["files"][0].copy()
            for patch in ({"path":"../x.csv"},{"git_blob":"0"*40},{"origin":"https://example.org/file"},{"origin":"https://example.org/file","license_path":"LICENSE"}):
                m["files"]=[{**original,**patch}];save()
                with self.assertRaises(ValueError):build(path,p/"bad.zip")
            m["files"]=[original];save()
            (p/"x.csv").unlink()
            (p/"x.csv").symlink_to(path)
            with self.assertRaises(ValueError):build(path,p/"bad.zip")
