"""Send exact archived public manifests to the scoped draft API, never publish."""
import argparse
import base64
import hashlib
import json
import os
import re
import time
from pathlib import Path
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from urllib.request import Request,build_opener
from urllib.parse import urlsplit,urlunsplit,parse_qsl,urlencode
from urllib.error import HTTPError
from drive_loop.sync import NoRedirect

ORIGIN="https://ai-shop-factory.yanshifengcodex.workers.dev"
DIRECT_ORIGIN="https://aiwaik.cn"
TRACKS={"editorial":("inbox","/api/research/inbox",("editorial","benefits","materials")),"material":("material-inbox","/api/research/material-inbox",("sources","materials","awaiting_files"))}

AUDIENCE=ORIGIN+"/api/research/content-sync"
# Reuse the exact scoped transport only; legacy manifest selection remains unchanged.
EXPERIENCE_TRACKS={"opportunity-source":("opportunity-sources","/api/research/opportunity-source",()),"experience":("experience-drafts","/api/research/experience",()),"experience-image":("experience-assets","/api/research/experience/image",()),"experience-receipts":("experience-drafts","/api/research/experience/receipts",())}

class SyncHTTPError(RuntimeError):
    """Sanitized diagnosis: never retain body, request headers or credentials."""
    def __init__(self,status,headers):
        super().__init__("HTTP "+str(status))
        self.status=status
        h={str(k).lower():str(v) for k,v in headers.items()}
        self.diagnostic={"status":status,"response_type":"json" if "application/json" in h.get("content-type","").lower() else "non-json","cloudflare_ray_present":bool(h.get("cf-ray")),"challenge":h.get("cf-mitigated","").lower()=="challenge"}
        self.diagnostic["layer_hint"]="edge-challenge" if self.diagnostic["challenge"] else "non-json-forbidden" if status==403 and self.diagnostic["response_type"]!="json" else "undetermined"


def oidc_token(audience=AUDIENCE,workflow="yanshifengcodex-crypto/ai-shop-factory/.github/workflows/sidedo-content-sync.yml@refs/heads/main"):
    raw=os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL","")
    credential=os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN","")
    if not raw or not credential:return ""
    u=urlsplit(raw)
    if u.scheme!="https" or not u.hostname or u.username or u.password or u.fragment:raise ValueError("invalid runtime identity endpoint")
    query=[(k,v) for k,v in parse_qsl(u.query) if k!="audience"]+[("audience",audience)]
    req=Request(urlunsplit((u.scheme,u.netloc,u.path,urlencode(query),"")),headers={"Authorization":"Bearer "+credential})
    with build_opener(NoRedirect()).open(req,timeout=20) as r:
        obj=json.loads(r.read(16384))
    token=obj.get("value","")
    if not isinstance(token,str) or not 32<=len(token)<=8185 or token.count(".")!=2:raise ValueError("invalid runtime token")
    # Decode locally for diagnosis only; never trust these claims for authentication.
    # Production still verifies RS256 and issuer JWKS. Print no claim values or tokens.
    try:
        middle=token.split(".")[1]
        claims=json.loads(base64.urlsafe_b64decode(middle+"="*((-len(middle))%4)))
        now=int(time.time())
        expected={"iss":"https://token.actions.githubusercontent.com","aud":audience,"repository":"yanshifengcodex-crypto/ai-shop-factory","repository_id":"1485292968","repository_owner_id":"362168734","ref":"refs/heads/main","workflow_ref":workflow,"runner_environment":"github-hosted"}
        failures=[k for k,v in expected.items() if claims.get(k)!=v]
        if claims.get("event_name") not in ("push","schedule","workflow_dispatch"):failures.append("event_name")
        if not all(type(claims.get(k)) is int for k in ("iat","nbf","exp")) or not (now-600<=claims["iat"]<=now+30 and claims["nbf"]<=now+30 and now<claims["exp"]<=claims["iat"]+600):failures.append("lifetime")
        print(json.dumps({"identity":"oidc","local_claim_mismatches":failures}),flush=True)
    except (ValueError,TypeError,KeyError):
        print('{"identity":"oidc","local_claim_diagnostic":"invalid"}',flush=True)
    return token

def send_with_playwright(token,track,raw,*,origin=ORIGIN):
    """Fixed-origin, version-checked transport; never forward a token on redirects."""
    if origin not in (ORIGIN,DIRECT_ORIGIN):raise ValueError("unsupported production origin")
    if origin==DIRECT_ORIGIN and (not isinstance(token,str) or not re.fullmatch(r"[!-~]{32,256}",token)):
        raise RuntimeError("direct research identity unavailable")
    from playwright.sync_api import sync_playwright
    token=token or oidc_token()
    if not token:raise RuntimeError("identity unavailable")
    _,endpoint,_=(TRACKS|EXPERIENCE_TRACKS)[track]
    with sync_playwright() as p:
        ctx=p.request.new_context(base_url=origin,timeout=45000)
        try:
            health=ctx.get("/health",max_redirects=0)
            if not health.ok:raise SyncHTTPError(health.status,health.headers)
            status=health.json()
            if status.get("content_ingest_revision",0)<2:raise RuntimeError("HTTP 503")
            if track=="opportunity-source" and status.get("opportunity_research_revision",0)<1:raise RuntimeError("experience-deployment-not-ready")
            if track in EXPERIENCE_TRACKS and status.get("experience_content_revision",0)<6:raise RuntimeError("experience-deployment-not-ready")
            print(json.dumps({"identity":"scoped-secret" if not token.count(".")==2 else "oidc","production_oidc_enabled":status.get("content_oidc_enabled"),"ingest_revision":status.get("content_ingest_revision"),"production_research_secret_ready":status.get("research_secret_ready"),"runner_secret_ready":32<=len(token)<=256 if not token.count(".")==2 else None}),flush=True)
            res=ctx.post(endpoint,data=raw,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},max_redirects=0)
            if not res.ok:
                err=SyncHTTPError(res.status,res.headers)
                if track=="experience" and res.status==409:
                    # Only allowlisted error codes and equality checks: never log raw content,
                    # authorization, URLs with parameters, or untrusted error text.
                    try:
                        b=res.body()
                        code=json.loads(b).get("error") if len(b)<=2048 else None
                        if code in ("source-not-current","source-version-mismatch","missing-image-assets","version-already-used","stale-or-capacity"):
                            err.diagnostic["experience_conflict"]=code
                        draft=json.loads(raw)
                        src=ctx.get("/api/experience/source",params={"kind":draft["kind"],"id":draft["source_id"]},max_redirects=0)
                        err.diagnostic["source_http_status"]=src.status
                        if src.ok:
                            live=src.json()
                            err.diagnostic.update(source_sha_matches=live.get("source_sha")==draft.get("source_sha"),source_url_matches=live.get("source_url")==draft.get("source_url"),next_version_matches=live.get("next_editorial_version")==draft.get("editorial_version"))
                            v=live.get("next_editorial_version")
                            if isinstance(v,int) and 1<=v<=1001:err.diagnostic["next_editorial_version"]=v
                    except Exception:pass
                if res.status==503:
                    try:
                        body=res.body()
                        code=json.loads(body).get('diagnostic','') if len(body)<=2048 else ''
                        if isinstance(code,str) and re.fullmatch(r'jwks-(?:timeout|transport(?:-(?:dns|tls|limit|redirect|connection|fetch|other))?|size|error|http-[1-5][0-9]{2})',code):
                            err.diagnostic['issuer_failure']=code
                            print(json.dumps({'issuer_failure':code}),flush=True)
                    except (ValueError,TypeError,AttributeError):pass
                raise err
            data=res.body()
            if len(data)>16384:raise ValueError("oversized receipt")
            return json.loads(data)
        finally:ctx.dispose()

def send(token,track,raw):
    token=token or oidc_token()
    if not token:raise RuntimeError('identity unavailable')
    _,endpoint,_=(TRACKS|EXPERIENCE_TRACKS)[track]
    if track in EXPERIENCE_TRACKS:raise ValueError("experience requires version-checked transport")
    req=Request(ORIGIN+endpoint,data=raw,method="POST",headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"})
    try:
        with build_opener(NoRedirect()).open(req,timeout=45) as res:
            data=res.read(16385)
            if len(data)>16384:raise ValueError("oversized receipt")
            return json.loads(data)
    except HTTPError as exc:
        # Never log credential, response body, or request headers.
        raise SyncHTTPError(exc.code,exc.headers) from None

def sync(root,token,days,request=send,allow_oidc=False):
    records=[]
    for day in days:
        for track,(folder,_,fields) in TRACKS.items():
            path=root/folder/(day+".json")
            if not path.is_file():continue
            row={"day":day,"track":track,"state":"blocked-unconfigured"}
            try:
                if not 32<=len(token)<=256 and not allow_oidc:
                    records.append(row);continue
                if path.stat().st_size>65536:raise ValueError("manifest too large")
                raw=path.read_bytes();pack=json.loads(raw)
                if pack.get("day")!=day or pack.get("published") is not False or pack.get("state")!="review-required":raise ValueError("not a draft manifest")
                expected=({"editorial":len(pack["editorial"]),"benefits":len(pack["benefits"]),"materials":int(pack["material"] is not None)} if track=="editorial" else {"sources":len(pack["sources"]),"materials":len(pack["materials"]),"awaiting_files":len(pack["collections"])})
                r=request(token,track,raw)
                digest=hashlib.sha256(raw).hexdigest()
                if not isinstance(r,dict) or r.get("track")!=track or r.get("day")!=day or r.get("request_sha256")!=digest or r.get("database_verified") is not True or r.get("published") is not False or r.get("skipped")!=0 or any(r.get(k)!=v for k,v in expected.items()) or r.get("state") not in ("stored-draft","no-qualified-content"):
                    raise ValueError("receipt mismatch")
                row.update(state=r["state"],database_verified=True,published=False,request_sha256=digest,duplicate=r.get("duplicate") is True,counts=expected)
            except (OSError,RuntimeError,ValueError,KeyError,TypeError) as exc:
                row.update(state="sync-failed",error=type(exc).__name__+(" "+str(exc) if isinstance(exc,RuntimeError) and str(exc).startswith("HTTP ") else ""))
                if isinstance(exc,SyncHTTPError):row["diagnostic"]=exc.diagnostic
            records.append(row)
    return records

STATUS_PATHS={"editorial":"/api/editorial/skill-status","material":"/api/editorial/material-status"}

def read_status(track):
    """Only anonymous reads; no research or review authorization on status requests."""
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        ctx=p.request.new_context(base_url=ORIGIN,timeout=15000)
        try:
            res=ctx.get(STATUS_PATHS[track],max_redirects=0)
            if not res.ok:raise SyncHTTPError(res.status,res.headers)
            data=res.body()
            if len(data)>131072:raise ValueError("status response too large")
            return json.loads(data)
        finally:ctx.dispose()

def reconcile(root,records,fetch=read_status,now=None):
    """Prove matching archived bytes reached D1 even when direct POST failed.
    Never label a fallback receipt as proof of the direct transport or publication.
    """
    now=int(time.time()) if now is None else now
    status={}
    for row in records:
        if row.get("database_verified") is True:
            row["evidence_path"]="direct-api";continue
        track,day=row["track"],row["day"]
        try:
            path=root/TRACKS[track][0]/(day+".json")
            if path.stat().st_size>65536:raise ValueError("manifest too large")
            raw=path.read_bytes();pack=json.loads(raw)
            if pack.get("day")!=day or pack.get("state")!="review-required" or pack.get("published") is not False:raise ValueError("invalid manifest")
            counts=({"editorial":len(pack["editorial"]),"benefits":len(pack["benefits"]),"materials":int(pack["material"] is not None)} if track=="editorial" else {"sources":len(pack["sources"]),"materials":len(pack["materials"]),"awaiting_files":len(pack["collections"])})
            if track not in status:status[track]=fetch(track)
            receipt=next((r for r in status[track].get("runs",[]) if r.get("day")==day),{})
            checked=receipt.get("checked");start=int(datetime.fromisoformat(day+"T00:00:00+08:00").timestamp())
            expected="stored-draft" if sum(counts.values()) else "no-qualified-content"
            digest=hashlib.sha256(raw).hexdigest()
            row["recovery_receipt_state"]=receipt.get("state")
            if receipt.get("digest")!=digest or receipt.get("state")!=expected or receipt.get("skipped")!=0 or not all(type(receipt.get(k)) is int and receipt[k]==v for k,v in counts.items()) or type(checked) is not int or not start<=checked<=now+300:
                row["recovery_verified"]=False;continue
            row.update(direct_state=row["state"],state=expected,recovery_verified=True,database_verified=True,published=False,request_sha256=digest,counts=counts,evidence_path="public-d1-receipt",checked=checked)
        except (OSError,RuntimeError,ValueError,KeyError,TypeError,AttributeError) as exc:
            row.update(recovery_verified=False,recovery_error=type(exc).__name__)
    return records

def acceptance(rows,require_direct=False,allow_empty=False):
    if not rows:
        return "no-eligible-manifests",int(require_direct and not allow_empty)
    if require_direct and any(r.get("evidence_path")!="direct-api" for r in rows):
        return "direct-evidence-missing",1
    if any(r.get("state") not in ("stored-draft","no-qualified-content") for r in rows):
        return "incomplete",1
    return "verified",0

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent"))
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--require-direct",action="store_true",help="Fail if any manifest lacks direct API evidence, even if recovery succeeded")
    p.add_argument("--allow-empty",action="store_true",help="Confirmed non-content push only; empty is never verified ingestion.")
    p.add_argument("--transport",choices=["urllib","playwright"],default="urllib")
    a=p.parse_args()
    today=datetime.now(ZoneInfo("Asia/Shanghai")).date()
    token=os.environ.get("SHOP_RESEARCH_TOKEN","")
    if token and not 32<=len(token)<=256:
        a.output.parent.mkdir(parents=True,exist_ok=True)
        a.output.write_text(json.dumps({"records":[],"published":False,"configuration_error":"research-secret-length-invalid"})+"\n",encoding="utf-8")
        print("Configuration error: SHOP_RESEARCH_TOKEN must contain 32 to 256 characters; no credential logged",flush=True)
        return 1
    allow_oidc=bool(os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL") and os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN"))
    # Fresh GitHub-signed identity is acquired per request; only retry rejected/unavailable
    # transport, not content conflicts. Deployment can lag behind the workflow.
    transport=send_with_playwright if a.transport=="playwright" else send
    def retry(token,track,raw):
        for i in range(6):
            try:return transport(token,track,raw)
            except (RuntimeError,OSError) as exc:
                if i==5 or isinstance(exc,RuntimeError) and str(exc) not in ("HTTP 503","HTTP 502","HTTP 504"):raise
                time.sleep(10)
    rows=sync(a.root,token,[(today-timedelta(days=i)).isoformat() for i in range(2)],retry,allow_oidc)
    if a.transport=="playwright":rows=reconcile(a.root,rows)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    state,exit_code=acceptance(rows,a.require_direct,a.allow_empty)
    report={"state":state,"records":rows,"published":False}
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False))
    if state=="direct-evidence-missing":
        print("Direct API acceptance FAILED; recovery is not direct transport evidence",flush=True)
    return exit_code

if __name__=="__main__":raise SystemExit(main())
