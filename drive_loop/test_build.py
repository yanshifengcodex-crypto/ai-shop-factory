import datetime as dt
import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile
from build import build, discover, TOPICS, choose_topic, source, make_files, choose_research

DAY = dt.date(2026, 12, 6)

def item(name, license="MIT"):
    return {"full_name": name, "private": False, "archived": False,
            "license": {"spdx_id": license}, "stargazers_count": 150, "pushed_at": "2026-12-01T00:00:00Z"}

def fake_fetch(path):
    if path.startswith("repos/"):
        return item(path.removeprefix("repos/"))
    return {"items": [item("example/new-tool"), item("example/new-tool"), item("example/old-tool"),
                      item("microsoft/ai-agents-for-beginners"), {"full_name":"invalid"},
                      {**item("example/private"),"private": True}]}

class DriveLoopTests(unittest.TestCase):
    def test_real_file_structure_and_hashes(self):
        with tempfile.TemporaryDirectory() as tmp:
            r = build(DAY, tmp, fetch=fake_fetch, opportunity_fetch=lambda q,d:[])
            self.assertEqual(r["state"], "review-required")
            self.assertEqual(r["cloud_uploads"], 0)
            self.assertIsNone(r["verified_revenue"])
            self.assertEqual(r["opportunity"]["execution"], "not-run")
            pack = Path(tmp) / r["pack"]
            self.assertEqual(hashlib.sha256(pack.read_bytes()).hexdigest(), r["pack_sha256"])
            with ZipFile(pack) as z:
                self.assertIsNone(z.testzip())
                m = json.loads(z.read("manifest.json"))
                self.assertEqual(m["third_party_files_copied"], 0)
                self.assertEqual(set(z.namelist()), set(m["sha256"]) | {"manifest.json"})
                for name, digest in m["sha256"].items():
                    self.assertEqual(hashlib.sha256(z.read(name)).hexdigest(), digest)
                page = z.read("离线阅读页.html").decode()
                self.assertIn("七天", page)
                self.assertNotIn("<script", page)
                self.assertIn("https://github.com/microsoft/ai-agents-for-beginners", page)
                self.assertIn("仅链接", z.read("资源来源清单.csv").decode("utf-8-sig"))
            self.assertTrue((Path(tmp)/"promotion-review.md").exists())
    def test_dedup_and_no_inferred_rights(self):
        rows, errors = discover(TOPICS[0], {"example/old-tool"}, fake_fetch)
        self.assertEqual(errors, [])
        self.assertEqual(len(rows), len(TOPICS[0][3])+1)
        self.assertEqual(len({r["name"].lower() for r in rows}), len(rows))
        self.assertTrue(all(r["rights"] == "link-only" and not r["redistribution_verified"] for r in rows))
        self.assertIsNone(source(item("bad/../name")))
        self.assertIsNone(source({**item("example/private"),"private":True}))
    def test_discovery_filters_forks_and_low_metadata_signal(self):
        def fetch(path):
            if path.startswith("repos/"):
                return item(path.removeprefix("repos/"))
            return {"items": [dict(item("example/fork"), fork=True), dict(item("example/low"), stargazers_count=1), item("example/good")]}
        rows, errors = discover(TOPICS[0], set(), fetch)
        self.assertEqual(errors, [])
        self.assertEqual([r["name"] for r in rows if r["kind"] == "discovered"], ["example/good"])
        self.assertTrue(all(r["rights"] == "link-only" for r in rows))

    def test_memory_changes_topic_and_filters_discovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            a = build(DAY, Path(tmp)/"a", fetch=fake_fetch, opportunity_fetch=lambda q,d:[])
            b = build(DAY+dt.timedelta(days=1), Path(tmp)/"b", prior=a, fetch=fake_fetch, opportunity_fetch=lambda q,d:[])
            self.assertNotEqual(a["topic"], b["topic"])
            self.assertEqual(b["previous_date"], a["date"])
            self.assertNotIn("example/new-tool", [r["name"] for r in b["sources"]])
            self.assertIn("example/new-tool", b["known_sources"])
    def test_actual_query_changes_only_with_sufficient_feedback(self):
        default, plan = choose_research(DAY, None)
        self.assertEqual(plan["mode"], "explore")
        choice, plan = choose_research(DAY, {"categories":[{"category":"resource","voters":3,"interested":3,"not_interested":0}]})
        self.assertEqual(choice[2],"AI learning course resources")
        self.assertEqual(plan["mode"],"feedback-priority")
        self.assertEqual(choose_research(DAY,{"categories":[{"category":"resource","voters":2,"interested":2,"not_interested":0}]})[0],default)
        queries=[]
        with tempfile.TemporaryDirectory() as tmp:
            r=build(DAY,tmp,fetch=fake_fetch,opportunity_fetch=lambda q,d:queries.append(q) or [],feedback={"categories":[{"category":"guide","voters":4,"interested":4,"not_interested":0}]})
            self.assertEqual(queries,["AI workflow practical tutorial"])
            self.assertEqual(r["research_selection"]["mode"],"feedback-priority")

    def test_failure_is_not_a_fake_pack(self):
        def fail(path):
            raise OSError("offline")
        with tempfile.TemporaryDirectory() as tmp:
            r = build(DAY, tmp, fetch=fail, opportunity_fetch=lambda q,d:[])
            self.assertEqual(r["state"], "research-blocked")
            self.assertNotIn("pack", r)
            self.assertEqual(list(Path(tmp).glob("*.zip")), [])
            self.assertEqual(choose_topic(DAY+dt.timedelta(days=1), r)[0], r["topic"])
            self.assertTrue(r["errors"])
    def test_opportunity_failure_does_not_block_material(self):
        def fail(q,d):
            raise OSError("offline")
        with tempfile.TemporaryDirectory() as tmp:
            r = build(DAY, tmp, fetch=fake_fetch, opportunity_fetch=fail)
            self.assertEqual(r["state"], "review-required")
            self.assertEqual(r["opportunity"]["state"], "research-unavailable")

if __name__ == "__main__":
    unittest.main()
