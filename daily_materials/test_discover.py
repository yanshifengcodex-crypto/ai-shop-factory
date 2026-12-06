import copy
import datetime as dt
import json
import unittest
from unittest.mock import patch
from build import load_topics
from discover import public_query, propose, DIRECTIONS
from candidate import candidate, similarity

DAY=dt.date(2026,12,6)
class Response:
    def __init__(self,data): self.raw=json.dumps(data).encode()
    def __enter__(self): return self
    def __exit__(self,*args): pass
    def read(self,n): return self.raw[:n]

class ResearchTests(unittest.TestCase):
    def test_public_query(self):
        stamp=int(dt.datetime(2026,12,5,tzinfo=dt.timezone.utc).timestamp())
        hit={"objectID":"100","title":"Example discussion","num_comments":2,"created_at_i":stamp}
        class Opener:
            def open(self,req,timeout):
                assert req.full_url.startswith("https://hn.algolia.com/api/v1/search?")
                assert timeout==10
                return Response({"hits":[hit,hit,{**hit,"objectID":"101","created_at_i":1},{**hit,"objectID":"102","num_comments":0}]})
        r=public_query("workflow",DAY,Opener())
        self.assertEqual(len(r),1)
        self.assertEqual(r[0]["kind"],"unverified-public-discussion")
    def test_no_signals(self):
        r=propose(DAY,load_topics(),lambda q,d:[])
        self.assertEqual(r["state"],"hypothesis-only")
        self.assertFalse(r["verified_demand"])
        self.assertIsNone(r["verified_revenue"])
    def test_provider_failure(self):
        def fail(q,d): raise OSError("network")
        self.assertEqual(propose(DAY,[],fail)["state"],"research-unavailable")
    def test_exhaustion(self):
        self.assertEqual(propose(DAY,[{"id":d[0]} for d in DIRECTIONS])["state"],"needs-new-directions")
    def test_exclude_known(self):
        first=propose(DAY,[],lambda q,d:[])["candidate"]["id"]
        second=propose(DAY,[{"id":first}],lambda q,d:[])["candidate"]["id"]
        self.assertNotEqual(first,second)
class CandidateTests(unittest.TestCase):
    def test_valid(self):
        t=load_topics()[0]
        r=candidate(t,[])
        self.assertEqual(r["state"],"review-required")
        self.assertIsNone(r["verified_revenue"])
    def test_duplicate(self):
        t=load_topics()[0]
        with self.assertRaises(ValueError): candidate(t,[t])
        other=copy.deepcopy(t);other["id"]="different";other["title"]="收房整改记录与复验清单新版"
        with self.assertRaises(ValueError): candidate(other,[t])
    def test_risky_content(self):
        t=copy.deepcopy(load_topics()[0]);t["problem"]="https://example.com"
        with self.assertRaises(ValueError): candidate(t,[])
    def test_missing_example(self):
        t=copy.deepcopy(load_topics()[0]);t["example"]=["A"]*len(t["fields"])
        with self.assertRaises(ValueError): candidate(t,[])
