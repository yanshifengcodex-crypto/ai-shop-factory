import base64
import contextlib
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from ops_agent.autonomous_release import run, verify_public, ReleaseHTTPError, post_with_retry, publication_oidc_request, prioritize_pending_opportunities, release_order

class AutonomousReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.id="learn-example"
        self.d={"source_id":self.id,"kind":"learn","editorial_version":1,"title":"Example guide","markdown":"Exact body","images":[]}
        self.p={"id":self.id,"version":1,"mode":"ai-policy-review","decision":"publish","digest":"a"*64}
        for folder in ("experience-drafts","autonomous-reviews"):
            (self.root/folder).mkdir()
        raw=json.dumps(self.d).encode()
        self.p["request_sha256"]=hashlib.sha256(raw).hexdigest()
        (self.root/"experience-drafts/learn-example-v1.json").write_bytes(raw)
        (self.root/"autonomous-reviews/learn-example-v1.json").write_text(json.dumps(self.p))
        self.calls=[]
        self.published=False
    def request(self,path,token=None,body=None):
        self.calls.append((path,token))
        if path=="/health":return {"autonomous_publication_enabled":True}
        if path.startswith("/api/experience/public"):
            return {"experience":self.d if self.published else None}
        if path=="/api/review/experience/auto":
            self.assertEqual(token,"x"*40)
            self.published=True
            return {"state":"approved","mode":"ai-policy-review","id":self.id,"version":1,"digest":self.p["digest"],"score":90}
        raise AssertionError(path)
    def test_no_fallback(self):
        result=run(self.root,"",self.request)
        self.assertEqual(result["state"],"blocked-review-credential")
        self.assertEqual(self.calls,[])
    def test_exact_release_and_anonymous_readback(self):
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["records"][0]["state"],"public-readback-verified")
        self.assertTrue(result["records"][0]["published"])
        self.assertTrue(all(token is None for path,token in self.calls if path.startswith("/api/experience/public")))
    def test_mutated_archive_never_sends_approval(self):
        (self.root/"experience-drafts/learn-example-v1.json").write_text("{}")
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["state"],"incomplete")
        self.assertFalse(any(path=="/api/review/experience/auto" for path,token in self.calls))
    def test_public_body_mismatch(self):
        self.assertFalse(verify_public(self.d,lambda path:{"experience":{**self.d,"markdown":"other"}}))
    def test_existing_public_not_new_release(self):
        self.published=True
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["records"][0]["state"],"existing-public-verified")
        self.assertFalse(any(path=="/api/review/experience/auto" for path,token in self.calls))

    def test_transient_publish_retry_exact_payload(self):
        calls=[];delays=[]
        def request(path,token,raw):
            calls.append((path,token,raw))
            if len(calls)<3:raise ReleaseHTTPError(503,"jwks-transport-dns")
            return {"state":"approved"}
        self.assertEqual(post_with_retry(request,"x"*40,b"exact",delays.append)["state"],"approved")
        self.assertEqual(calls,[("/api/review/experience/auto","x"*40,b"exact")]*3)
        self.assertEqual(delays,[2,4])
    def test_never_retry_policy_denial_or_expose_raw_error(self):
        calls=[]
        def request(*args):
            calls.append(args)
            raise ReleaseHTTPError(401,"not-an-allowed-diagnostic")
        with self.assertRaises(ReleaseHTTPError) as c:
            post_with_retry(request,"x"*40,b"exact",lambda _:self.fail("retried denied request"))
        self.assertEqual(len(calls),1)
        self.assertIsNone(c.exception.diagnostic)

    def test_oidc_refuses_stale_deployment(self):
        token="a"*40+"."+"b"*40+"."+"c"*40
        def request(path,token=None,body=None):
            self.assertEqual(path,"/health")
            return {"autonomous_publication_enabled":True,"autonomous_publication_oidc_enabled":True,"publication_transport_revision":2}
        result=run(self.root,token,request)
        self.assertEqual(result["state"],"blocked-deployment-version")
        self.assertEqual(result["observed"],2)

    def test_disallowed_redirect_is_not_retried(self):
        calls=[]
        def request(*args):
            calls.append(args)
            raise ReleaseHTTPError(503,"jwks-redirect-target-disallowed")
        with self.assertRaises(ReleaseHTTPError) as c:
            post_with_retry(request,"x"*40,b"exact",lambda _:self.fail("retried disallowed redirect"))
        self.assertEqual(len(calls),1)
        self.assertEqual(c.exception.diagnostic,"jwks-redirect-target-disallowed")

    def test_direct_d1_review_needs_no_archived_body_and_verifies_exact_public_fingerprint(self):
        (self.root/"experience-drafts/learn-example-v1.json").unlink()
        self.p.update(transport="d1-direct",kind="learn")
        (self.root/"autonomous-reviews/learn-example-v1.json").write_text(json.dumps(self.p))
        value=json.dumps([self.d["title"],1,self.d["markdown"],[]],ensure_ascii=False,separators=(",",":")).encode()
        def request(path,token=None,body=None):
            if path=="/health":return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            data=self.request(path,token,body)
            if path=="/api/review/experience/auto":data.update(public_readback_sha256=hashlib.sha256(value).hexdigest(),public_image_sha256=[])
            return data
        result=run(self.root,"x"*40,request)
        self.assertEqual(result["records"][0]["state"],"public-readback-verified")
        self.d["markdown"]="unexpected public edit"
        result=run(self.root,"x"*40,request)
        self.assertEqual(result["records"][0]["state"],"approved-readback-unverified")

    def test_direct_d1_review_blocked_on_legacy_server(self):
        self.p.update(transport="d1-direct",kind="learn")
        (self.root/"autonomous-reviews/learn-example-v1.json").write_text(json.dumps(self.p))
        result=run(self.root,"x"*40,self.request)
        self.assertEqual(result["records"][0]["state"],"blocked-direct-publication")
        self.assertFalse(any(path=="/api/review/experience/auto" for path,token in self.calls))

    def test_direct_existing_public_preserves_three_slots_for_new_reviews(self):
        self._check_direct_budget(mismatch=False)

    def test_direct_existing_with_mismatched_readback_does_not_return_slot(self):
        self._check_direct_budget(mismatch=True)

    def _check_direct_budget(self, mismatch):
        (self.root/"autonomous-reviews/learn-example-v1.json").unlink()
        packets={}
        public={}
        posts=[]
        previous=[f"opp-z-existing-{i}" for i in range(3)]
        pending=[f"opp-a-pending-{i}" for i in range(4)]
        for id in previous+pending:
            packet={**self.p,"id":id,"transport":"d1-direct","kind":"opportunity"}
            packets[id]=packet
            (self.root/"autonomous-reviews"/f"{id}-v1.json").write_text(json.dumps(packet))
            if id in previous:
                public[id]={**self.d,"title":id}
        def request(path,token=None,body=None):
            if path=="/health":
                return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            if path.startswith("/api/experience/public?id="):
                self.assertIsNone(token)
                return {"experience":public.get(path.split("=")[-1])}
            self.assertEqual(path,"/api/review/experience/auto")
            self.assertEqual(token,"x"*40)
            packet=json.loads(body)
            id=packet["id"]
            self.assertEqual(packet,packets[id])
            posts.append(id)
            is_existing=id in previous
            if not is_existing:
                public[id]={**self.d,"title":id}
            markdown="different body" if mismatch and id==previous[-1] else self.d["markdown"]
            projection=json.dumps([id,1,markdown,[]],separators=(",",":")).encode()
            return {"state":"already-approved" if is_existing else "approved",
                    "mode":"ai-policy-review","id":id,"version":1,"digest":packet["digest"],
                    "public_image_sha256":[],"public_readback_sha256":hashlib.sha256(projection).hexdigest()}
        rows={r["id"]:r["state"] for r in run(self.root,"x"*40,request)["records"]}
        self.assertEqual([rows[id] for id in previous],["existing-public-verified"]*2+[
            "approved-readback-unverified" if mismatch else "existing-public-verified"])
        slots=2 if mismatch else 3
        self.assertEqual(posts,previous[::-1]+pending[::-1][:slots])
        self.assertEqual([rows[id] for id in pending[::-1]],
                         ["public-readback-verified"]*slots+["deferred-budget"]*(4-slots))

    def test_verified_v10_supersedes_v9_without_using_a_new_review_slot(self):
        self._check_superseded_review(mismatch=False)

    def test_unverified_v10_cannot_hide_v9_or_return_their_slots(self):
        self._check_superseded_review(mismatch=True)

    def _check_superseded_review(self, mismatch):
        (self.root/"autonomous-reviews/learn-example-v1.json").unlink()
        old_id="opp-z-revised"
        new_ids=[f"opp-a-pending-{i}" for i in range(4)]
        packets=[(old_id,9),(old_id,10)]+[(id,1) for id in new_ids]
        for id,version in packets:
            packet={**self.p,"id":id,"version":version,"transport":"d1-direct","kind":"opportunity"}
            (self.root/"autonomous-reviews"/f"{id}-v{version}.json").write_text(json.dumps(packet))

        posts=[]
        def request(path,token=None,body=None):
            if path=="/health":
                return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            if path.startswith("/api/experience/public?id="):
                id=path.split("=")[-1]
                return {"experience":{**self.d,"editorial_version":10 if id==old_id else 1,"title":id}}
            packet=json.loads(body)
            id,version=packet["id"],packet["version"]
            posts.append((id,version))
            if version==9:
                raise ReleaseHTTPError(409)
            markdown="different" if id==old_id and mismatch else self.d["markdown"]
            projection=json.dumps([id,version,markdown,[]],separators=(",",":")).encode()
            return {"state":"already-approved" if id==old_id else "approved",
                    "mode":"ai-policy-review","id":id,"version":version,"digest":packet["digest"],
                    "public_image_sha256":[],"public_readback_sha256":hashlib.sha256(projection).hexdigest()}

        result=run(self.root,"x"*40,request)
        if mismatch:
            self.assertEqual(result["state"],"incomplete")
            self.assertEqual(posts,[(old_id,10),(old_id,9),(new_ids[-1],1)])
            self.assertEqual(result["records"][1]["state"],"held-or-unverified")
        else:
            self.assertEqual(result["state"],"verified")
            self.assertEqual(posts,[(old_id,10)]+[(id,1) for id in new_ids[::-1][:3]])
            self.assertEqual(result["records"][1],{"id":old_id,"version":9,"state":"superseded-public-verified","published":False,"superseded_by":10})
            self.assertEqual(result["records"][-1]["state"],"deferred-budget")

    def test_catalog_prioritizes_missing_and_keeps_exact_publication_gate(self):
        (self.root/"autonomous-reviews/learn-example-v1.json").unlink()
        old=[f"opp-z-{i:03d}" for i in range(100)]
        new=[f"opp-a-{i:03d}" for i in range(4)]
        public={id:{**self.d,"title":id} for id in old}
        posts=[]
        pages=[]
        for id in old+new:
            packet={**self.p,"id":id,"transport":"d1-direct","kind":"opportunity"}
            (self.root/"autonomous-reviews"/f"{id}-v1.json").write_text(json.dumps(packet))
        def request(path,token=None,body=None):
            if path=="/health":
                return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            if path.startswith("/api/opportunities?"):
                self.assertIsNone(token); self.assertIsNone(body)
                offset=int(path.split("=")[-1]); pages.append(offset)
                return {"items":[{"id":i,"editorial_version":1} for i in old[offset:offset+40]],"next_offset":offset+40 if offset+40<len(old) else None}
            if path.startswith("/api/experience/public?id="):
                self.assertIsNone(token)
                return {"experience":public.get(path.split("=")[-1])}
            self.assertEqual(path,"/api/review/experience/auto")
            self.assertEqual(token,"x"*40)
            packet=json.loads(body); id=packet["id"]; posts.append(id)
            public[id]={**self.d,"title":id}
            projection=json.dumps([id,1,self.d["markdown"],[]],separators=(",",":")).encode()
            return {"state":"approved","mode":"ai-policy-review","id":id,"version":1,"digest":packet["digest"],
                    "public_image_sha256":[],"public_readback_sha256":hashlib.sha256(projection).hexdigest()}
        result=run(self.root,"x"*40,request)
        self.assertEqual(pages,[0,40,80])
        self.assertEqual(posts,new[::-1][:3])
        self.assertEqual(sum(r["state"]=="public-readback-verified" for r in result["records"]),3)
        self.assertEqual(sum(r["state"]=="deferred-budget" for r in result["records"]),101)
        self.assertTrue(all(not r["published"] for r in result["records"] if r["state"]=="deferred-budget"))

    def test_catalog_hint_preserves_versions_and_falls_back_on_malformed_page(self):
        folder=self.root/"autonomous-reviews"
        (folder/"learn-example-v1.json").unlink()
        for id,version in [("opp-z-old",1),("opp-a-newer",9),("opp-a-newer",10)]:
            packet={**self.p,"id":id,"version":version,"transport":"d1-direct","kind":"opportunity"}
            (folder/f"{id}-v{version}.json").write_text(json.dumps(packet))
        paths=sorted(folder.glob("*-v*.json"),key=release_order,reverse=True)
        data={"items":[{"id":"opp-z-old","editorial_version":1},{"id":"opp-a-newer","editorial_version":9}],"next_offset":None}
        result=prioritize_pending_opportunities(paths,lambda _:data)
        self.assertEqual([p.name for p in result],["opp-a-newer-v10.json","opp-a-newer-v9.json","opp-z-old-v1.json"])
        for bad in [{**data,"next_offset":40},{**data,"items":data["items"]*2},{**data,"items":[{"id":"opp-z-old","editorial_version":True}]}]:
            self.assertEqual(prioritize_pending_opportunities(paths,lambda _:bad),paths)


    def test_recent_push_and_review_date_precede_old_pending_without_releasing_from_hint(self):
        folder=self.root/"autonomous-reviews"
        (folder/"learn-example-v1.json").unlink()
        candidates=[
            ("opp-z-old",1,"2026-12-20"),
            ("opp-y-same-day-other",1,"2026-12-26"),
            ("opp-a-new",1,"2026-12-26"),
            ("opp-a-new",2,"2026-12-26")]
        for id,version,day in candidates:
            packet={**self.p,"id":id,"version":version,"transport":"d1-direct","kind":"opportunity",
                    "evidence":[{"checked_day":day}]}
            (folder/f"{id}-v{version}.json").write_text(json.dumps(packet))
        paths=sorted(folder.glob("*-v*.json"),key=release_order,reverse=True)
        preferred=["opp-a-new-v2.json"]
        self.assertEqual([p.name for p in prioritize_pending_opportunities(paths,lambda _: {"items":[],"next_offset":None},preferred)],
                         ["opp-a-new-v2.json","opp-a-new-v1.json","opp-y-same-day-other-v1.json","opp-z-old-v1.json"])
        self.assertEqual([p.name for p in prioritize_pending_opportunities(paths,lambda _:{"bad":True},preferred)][:2],
                         ["opp-a-new-v2.json","opp-a-new-v1.json"])
        self.assertEqual([p.name for p in prioritize_pending_opportunities(paths,lambda _:{"bad":True})],["opp-y-same-day-other-v1.json","opp-a-new-v2.json","opp-a-new-v1.json","opp-z-old-v1.json"])

    def test_existing_history_is_bounded_and_next_slot_rotates(self):
        (self.root/"autonomous-reviews/learn-example-v1.json").unlink()
        ids=[f"opp-history-{i:02d}" for i in range(15)]
        posts=[]
        for id in ids:
            packet={**self.p,"id":id,"transport":"d1-direct","kind":"opportunity"}
            (self.root/"autonomous-reviews"/f"{id}-v1.json").write_text(json.dumps(packet))
        def request(path,token=None,body=None):
            if path=="/health":
                return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            if path.startswith("/api/opportunities?"):
                return {"items":[{"id":id,"editorial_version":1} for id in ids],"next_offset":None}
            if path.startswith("/api/experience/public?id="):
                id=path.split("=")[-1]
                return {"experience":{**self.d,"title":id}}
            packet=json.loads(body); id=packet["id"]; posts.append(id)
            projection=json.dumps([id,1,self.d["markdown"],[]],separators=(",",":")).encode()
            return {"state":"already-approved","mode":"ai-policy-review","id":id,"version":1,"digest":packet["digest"],"public_image_sha256":[],"public_readback_sha256":hashlib.sha256(projection).hexdigest()}
        first=run(self.root,"x"*40,request,audit_slot=0)
        self.assertEqual(len(posts),6)
        self.assertEqual(first["history_deferred"],9)
        self.assertEqual(first["history_verified"],6)
        self.assertFalse(any(r["published"] for r in first["records"] if r["state"]=="deferred-history-budget"))
        posts.clear()
        second=run(self.root,"x"*40,request,audit_slot=1)
        self.assertEqual(posts,ids[3:9])
        self.assertEqual(second["history_verified"],6)

    def test_stage_specific_body_failure_after_approved(self):
        path=self.root/"autonomous-reviews/learn-example-v1.json"
        packet={**self.p,"transport":"d1-direct","kind":"learn"}
        path.write_text(json.dumps(packet))
        def request(path,token=None,body=None):
            if path=="/health":
                return {"autonomous_publication_enabled":True,"direct_publication_revision":1}
            if path=="/api/review/experience/auto":
                return {"state":"approved","mode":"ai-policy-review","id":packet["id"],"version":packet["version"],"digest":packet["digest"]}
            raise ReleaseHTTPError(503)
        result=run(self.root,"x"*40,request)
        self.assertEqual(result["state"],"incomplete")
        self.assertEqual(result["records"][0]["stage"],"public-body-read")
        self.assertFalse(result["records"][0]["published"])


def jwt(exp):
    payload=base64.urlsafe_b64encode(json.dumps({'exp':exp}).encode()).decode().rstrip('=')
    return 'a'*32+'.'+payload+'.'+'b'*32
def expiry(token):
    p=token.split('.')[1]
    return json.loads(base64.urlsafe_b64decode(p+'='*((-len(p))%4)))['exp']
class PublicationOIDCRefreshTests(unittest.TestCase):
    def test_actual_release_run(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t); d=root/'autonomous-reviews';d.mkdir()
            public={}
            for id in [f'opp-z-old-{i:02d}' for i in range(43)]+[f'opp-a-new-{i}' for i in range(4)]:
                public[id]=id.startswith('opp-z')
                (d/(id+'-v1.json')).write_text(json.dumps(dict(id=id,version=1,kind='opportunity',mode='ai-policy-review',decision='publish',transport='d1-direct',digest='a'*64,request_sha256='b'*64)))
            elapsed=0; issued=0; posts=0
            def mint():
                nonlocal issued
                issued+=1
                return jwt(elapsed+300)
            def article(id):return {'title':id,'editorial_version':1,'markdown':'SYNTHETIC ONLY','images':[]}
            def request(path,token=None,raw=None):
                nonlocal elapsed,posts
                if path=='/health':
                    self.assertIsNone(token); return {'autonomous_publication_enabled':True,'autonomous_publication_oidc_enabled':True,'publication_transport_revision':3,'direct_publication_revision':1}
                if path=='/api/review/experience/auto':
                    posts+=1;elapsed+=10
                    self.assertGreater(expiry(token),elapsed)
                    p=json.loads(raw);id=p['id'];existing=public[id];public[id]=True
                    a=article(id);proj=json.dumps([id,1,a['markdown'],[]],separators=(',',':')).encode()
                    return {'state':'already-approved' if existing else 'approved','mode':'ai-policy-review','id':id,'version':1,'digest':p['digest'],'public_image_sha256':[],'public_readback_sha256':hashlib.sha256(proj).hexdigest()}
                self.assertIsNone(token);id=path.split('=',1)[1]
                return {'experience':article(id) if public[id] else None}
            token=jwt(300)
            with contextlib.redirect_stdout(io.StringIO()) as logs:
                result=run(root,token,publication_oidc_request(token,request,mint,lambda:elapsed),history_limit=50)
            states=[r['state'] for r in result['records']]
            self.assertEqual(states.count('existing-public-verified'),43)
            self.assertEqual(states.count('public-readback-verified'),3)
            self.assertEqual(states.count('deferred-budget'),1)
            self.assertEqual(states.count('held-or-unverified'),0)
            self.assertEqual(posts,46);self.assertEqual(issued,1)
            self.assertNotIn(token,logs.getvalue())
    def test_reject_short_fresh_token_before_post(self):
        now=250; minted=[]; calls=[]
        def mint():
            minted.append(True);return jwt(now+20)
        req=publication_oidc_request(jwt(300),lambda *a:calls.append(a),mint,lambda:now)
        with self.assertRaises(ValueError):req('/api/review/experience/auto',jwt(300),b'exact')
        self.assertEqual(len(minted),1);self.assertEqual(calls,[])
    def test_non_expiry_401_not_retried(self):
        calls=[]
        token=jwt(300)
        def request(*a):calls.append(a);raise ReleaseHTTPError(401)
        req=publication_oidc_request(token,request,lambda:self.fail('unexpected mint'),lambda:0)
        with contextlib.redirect_stdout(io.StringIO()),self.assertRaises(ReleaseHTTPError):
            post_with_retry(req,token,b'exact',lambda _:self.fail('retried 401'))
        self.assertEqual(len(calls),1)
    def test_anonymous_read_no_credential(self):
        token=jwt(300); calls=[]
        req=publication_oidc_request(token,lambda *a:calls.append(a),lambda:self.fail('unexpected mint'),lambda:0)
        req('/api/experience/public?id=opp-x')
        with self.assertRaises(ValueError):req('/api/experience/public?id=opp-x',token)
        self.assertEqual(calls,[('/api/experience/public?id=opp-x',)])
