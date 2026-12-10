import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from ops_agent.candidate_queue import ROOT, load_queue
from ops_agent.knowledge_backlog import build


class CandidateQueueTests(unittest.TestCase):
    def test_archived_snapshot_is_readable(self):
        discovered, rows = load_queue(ROOT)
        self.assertGreaterEqual(discovered, 4225)
        self.assertGreaterEqual(len(rows), 4225)
        self.assertGreaterEqual(sum(bool(row["duplicate_of"]) for row in rows.values()), 13)

    def test_replays_retries_and_rejects_stale_work(self):
        key = "a" * 32
        repo = "example/source"
        item = {"id": key, "repo": repo, "kind": "link", "category": "tools",
                "title": "Tool", "path": "README.md", "line": 2, "url": "https://example.com/tool"}
        with TemporaryDirectory() as directory:
            root = Path(directory)
            build({"schema_version": 1, "indexed": 1, "sources": [
                {"repo": repo, "revision": "b" * 40, "coverage": "test", "count": 1, "items": [item]}
            ]}, root / "research/knowledge-backlog/2026-12-09")
            batches = root / "research-progress"
            batches.mkdir()

            def record(day, *transitions):
                events = [{"id": key, "from": before, "to": after, "reason": "test", **fields}
                          for before, after, fields in transitions]
                (batches / f"{day}-001-test.json").write_text(
                    json.dumps({"schema_version": 1, "events": events})
                )

            record("2026-12-09", ("archived", "queued", {"priority": 4}),
                   ("queued", "reading", {}),
                   ("reading", "deferred", {"retry_on": "2026-12-10"}))
            record("2026-12-10", ("deferred", "reading", {}),
                   ("reading", "verifying", {"evidence": [item["url"]]}))
            row = load_queue(root)[1][key]
            self.assertEqual((row["state"], row["priority"], row["last_processed"]),
                             ("verifying", 4, "2026-12-10"))
            self.assertNotIn("retry_on", row)
            record("2026-12-11", ("reading", "deferred", {"retry_on": "2026-12-12"}))
            with self.assertRaisesRegex(ValueError, "state conflict"):
                load_queue(root)
