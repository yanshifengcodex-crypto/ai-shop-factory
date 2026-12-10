import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from ops_agent.candidate_queue import ROOT, funnel, load_queue, select_queue, source_links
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
            self.assertEqual(row["history"][-1]["day"], "2026-12-10")
            self.assertEqual(funnel(1, {key: row})["ever_reached"]["deferred"], 1)
            (batches / "2026-12-10-001-z-conflict.json").write_text("{}")
            with self.assertRaisesRegex(ValueError, "duplicate batch sequence"):
                load_queue(root)
            (batches / "2026-12-10-001-z-conflict.json").unlink()
            record("2026-12-11", ("reading", "deferred", {"retry_on": "2026-12-12"}))
            with self.assertRaisesRegex(ValueError, "state conflict"):
                load_queue(root)

    def test_publish_requires_review_and_database_receipt_for_the_same_version(self):
        from ops_agent.candidate_queue import apply_event

        row = {"id": "a" * 32, "state": "pending-review", "archived_on": "2026-12-09",
               "duplicate_of": None, "artifact": "guide-v1", "priority": 2}
        day = "2026-12-10"

        def advance(target, artifact):
            apply_event(row, {"from": row["state"], "to": target, "reason": "verified",
                              "artifact": artifact, "evidence": ["https://example.com/receipt"]}, day)

        advance("stored", "guide-v1")
        with self.assertRaisesRegex(ValueError, "requires approval"):
            advance("published", "guide-v1")
        advance("approved", "guide-v2")
        with self.assertRaisesRegex(ValueError, "database receipt"):
            advance("published", "guide-v2")
        advance("stored", "guide-v2")
        advance("published", "guide-v2")
        self.assertEqual(row["state"], "published")

    def test_overdue_retry_returns_to_review_reconciliation(self):
        row = {"id": "a", "state": "deferred", "resume_state": "pending-review",
               "retry_on": "2026-12-11", "duplicate_of": None, "priority": 3,
               "category": "media", "last_processed": "2026-12-10"}
        self.assertEqual(select_queue([row], "2026-12-11", 30), [])
        self.assertEqual(select_queue([row], "2026-12-10", 30, states={"pending-review"}), [])
        self.assertEqual(select_queue([row], "2026-12-11", 30, states={"pending-review"}), [row])

    def test_source_links_preserve_original_fields_and_exclude_non_candidates(self):
        row = {"id": "a", "title": "Original title", "state": "archived",
               "duplicate_of": None, "category": "Media", "url": "https://example.com/tool",
               "repo": "example/catalog", "revision": "b" * 40, "path": "README.md", "line": 9}
        results = source_links([row, {**row, "duplicate_of": "a"},
                                {**row, "url": None}, {**row, "state": "rejected"}], "media")
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["title"], row["title"])
        self.assertEqual(results[0]["url"], row["url"])
        self.assertEqual(results[0]["source"]["line"], 9)
        self.assertEqual(results[0]["state"], "link-review-required")
