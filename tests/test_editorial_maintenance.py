import json,unittest
from ops_agent.editorial_maintenance import inventory,apply
from ops_agent.independent_review import sha,EDITORIAL_QUALITY

class MaintenanceTests(unittest.TestCase):
    def test_inventory_distinguishes_missing_from_unverified(self):
        def request(path,*args):
            if path=="/api/editorial":return {"items":[{"id":x,"title":x,"category":"guide","source":"https://example.org"} for x in ("a","b")]}
            if path.endswith("/b"):raise RuntimeError("network")
            return {"article":{"id":"a"},"detail":None,"revision_base":"digest","revision_version":0}
        rows=inventory(request)
        self.assertEqual([x["state"] for x in rows],["needs-editor-review","unverified"])
    def test_apply_requires_exact_body_readback(self):
        id="abcdefab-1234-4123-8123-abcdefabcdef"
        article={"id":id,"category":"guide","title":"Synthetic fixture"}
        sections=[{"role":r,"heading":"Synthetic "+r,"body":(("Local synthetic role "+r+" fixture, no real claims. ")*5).strip()} for r in ("context","steps","example","verification")]
        v={"id":id,"day":"2026-12-10","base_version":0,"detail":{"version":2,"sections":sections,"related_kits":[],"attachment_notes":[]}}
        raw=json.dumps(v).encode()
        review={"revision_sha256":sha(raw),"day":v["day"],"published":False,"editorial_quality":dict.fromkeys(EDITORIAL_QUALITY,True)}
        calls=[]
        def request(path,*args):
            calls.append(path)
            if path=="/api/review/editorial-revision":return {"state":"applied","id":id,"version":1,"digest":sha(raw),"newly_updated":1}
            return {"article":article,"revision_version":0 if len(calls)==1 else 1,"detail":{"sections":sections},"attachments":[]}
        self.assertTrue(apply(raw,review,"x"*64,request)["public_verified"])
        def wrong(path,*args):
            d=request(path,*args)
            if "article" in d:d["detail"]={"sections":[]}
            return d
        self.assertFalse(apply(raw,review,"x"*64,wrong)["public_verified"])
