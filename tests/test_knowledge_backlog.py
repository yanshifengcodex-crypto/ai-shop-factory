import json,tempfile,unittest
from pathlib import Path
from ops_agent.knowledge_backlog import build
class KnowledgeBacklogTests(unittest.TestCase):
    def test_counts_dedup_and_no_fake_progress(self):
        rows=[]
        for i in (1,2):
            repo=f"test/repo{i}"
            rows.append({"repo":repo,"revision":"a"*40,"count":1,"coverage":{"readme":True},"items":[{"repo":repo,"id":str(i)*32,"kind":"index-link","category":"tools","url":"https://example.org/tool","title":"Example"}]})
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"snapshot";r=build({"schema_version":1,"sources":rows,"indexed":2},p)
            self.assertEqual(r["indexed"],2);self.assertEqual(r["unique_exact_url_adjusted"],1);self.assertEqual(r["verified_content"],0)
            a=json.loads((p/"candidates-001.json").read_text())
            self.assertEqual(a[0]["exact_url_group"],a[1]["exact_url_group"]);self.assertFalse(a[0]["deep_read"])
            with self.assertRaises(ValueError):build({"schema_version":1,"sources":rows,"indexed":2},p)
