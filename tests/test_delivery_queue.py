import unittest
from drive_loop.delivery_queue import inventory,ready,ROOT
import json
class DeliveryQueueTests(unittest.TestCase):
    def test_actual_archives_and_public_gate(self):
        rows=inventory()
        self.assertTrue(any(x["kind"]=="third-party-bundle" and x["state"]=="file-rights-review-required" for x in rows))
        approved=[x for x in rows if x["state"]=="review-approved-awaiting-public-check"]
        self.assertTrue(approved)
        self.assertTrue(any(x["state"]=="review-blocked" for x in rows))
        self.assertEqual(len({x["id"] for x in rows}),len(rows))
        def match(path):
            gid=path.rsplit("/",1)[-1]
            row=next(x for x in approved if x["id"]==gid)
            m=json.loads((ROOT/row["manifest"]).read_bytes())
            item=next(x for x in m["materials"] if x["id"]==gid)
            return {"id":gid,"version":1,"kit":item["kit"]}
        self.assertEqual(sum(x["state"]=="public-original-kit-ready" for x in ready(fetch=match)),len(approved))
        self.assertFalse(any(x["state"]=="public-original-kit-ready" for x in ready(fetch=lambda p:{"id":"wrong"})))
        def fail(path):raise OSError("test")
        self.assertEqual(sum(x["state"]=="public-readback-unavailable" for x in ready(fetch=fail)),len(approved))
