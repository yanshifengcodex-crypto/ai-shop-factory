"""Release exact archived AI-policy reviews through dedicated reviewer token or publication OIDC.
Research credentials are never substituted; public readback is mandatory."""
import argparse
import base64
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path
from urllib.parse import quote
import time
from ops_agent.content_sync import oidc_token

ORIGIN = "https://ai-shop-factory.yanshifengcodex.workers.dev"
PUBLICATION_AUDIENCE=ORIGIN+"/api/review/experience/auto"
PUBLICATION_WORKFLOW="yanshifengcodex-crypto/ai-shop-factory/.github/workflows/sidedo-reviewed-release.yml@refs/heads/main"
REQUIRED_TRANSPORT_REVISION=3
ID = re.compile(r"(?:ch[0-9]{4,6}\.md|(?:material-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|learn-[a-z0-9][a-z0-9-]{1,79}|opp-[a-z0-9][a-z0-9-]{2,79})")
SHA = re.compile(r"[a-f0-9]{64}")

def read_json(path, limit):
    raw = path.read_bytes()
    if len(raw) > limit:
        raise ValueError("size")
    return raw, json.loads(raw)

def artifact_name(id, version):
    if not ID.fullmatch(id) or type(version) is not int or not 1 <= version <= 1000:
        raise ValueError("identity")
    name = id[:-3] if id.endswith(".md") else id if id.startswith(("learn-", "material-", "opp-")) else "benefit-" + id
    return f"{name}-v{version}.json"

class ReleaseHTTPError(RuntimeError):
    """Only expose a bounded, allowlisted failure stage, never response secrets."""
    def __init__(self,status,diagnostic=None):
        super().__init__("HTTP "+str(status))
        self.status=status
        self.diagnostic=diagnostic if isinstance(diagnostic,str) and re.fullmatch(r"jwks-(?:timeout|transport(?:-(?:dns|tls|limit|redirect|connection|fetch|other))?|redirect-target-disallowed|redirect-loop|size|http-[1-5][0-9]{2})",diagnostic) else None

def post_with_retry(request,token,raw,sleep=time.sleep):
    # Repeat the exact idempotent review only on transient service errors.
    for attempt in range(3):
        try:
            return request("/api/review/experience/auto",token,raw)
        except ReleaseHTTPError as exc:
            if exc.status!=503 or attempt==2 or exc.diagnostic in ('jwks-redirect-target-disallowed','jwks-redirect-loop'):
                raise
            sleep(2*(attempt+1))

def http(path, token=None, body=None):
    from playwright.sync_api import sync_playwright
    if token and path != "/api/review/experience/auto":
        raise ValueError("credential scope")
    catalog=bool(re.fullmatch(r"/api/opportunities\?limit=40&offset=(?:0|[1-9][0-9]{0,3})",path))
    if not catalog and path not in ("/health", "/api/review/experience/auto") and not re.fullmatch(r"/api/(?:handbook|benefits|experience/public)\?id=[a-z0-9.%-]+|/api/experience/image/[a-z0-9.-]+/[1-9][0-9]{0,3}/[a-f0-9]{64}",path):
        raise ValueError("route")
    with sync_playwright() as p:
        ctx = p.request.new_context(base_url=ORIGIN, timeout=12000 if catalog else 40000)
        try:
            headers = {"Accept":"application/json"}
            if token:
                headers.update(Authorization="Bearer "+token)
                headers["Content-Type"]="application/json"
            r=ctx.fetch(path,method="POST" if body is not None else "GET",data=body,headers=headers,max_redirects=0)
            if not r.ok:
                diagnostic=None
                if path=="/api/review/experience/auto" and r.status==503:
                    try:
                        data=r.body()
                        if len(data)<=4096:diagnostic=json.loads(data).get("diagnostic")
                    except (ValueError,TypeError,AttributeError):
                        pass
                raise ReleaseHTTPError(r.status,diagnostic)
            raw=r.body()
            if len(raw)>2*1024*1024:
                raise ValueError("response-size")
            return raw if path.startswith("/api/experience/image/") else json.loads(raw)
        finally:
            ctx.dispose()

def publication_oidc_request(initial_token, request=http, mint=None, clock=time.time, safety_seconds=60):
    """Refresh only the already-authorized publication identity before a protected POST.
    Locally decoded expiry is a scheduling hint, not authentication; the server still validates it.
    Never forward credentials to anonymous reads or retry non-transient policy denials.
    """
    token=initial_token
    if mint is None:
        mint=lambda:oidc_token(PUBLICATION_AUDIENCE,PUBLICATION_WORKFLOW)

    def remaining(candidate):
        try:
            if not isinstance(candidate,str) or not 32<=len(candidate)<=8185 or not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",candidate):
                raise ValueError("shape")
            payload=candidate.split(".")[1]
            claims=json.loads(base64.urlsafe_b64decode(payload+"="*((-len(payload))%4)))
            exp=claims["exp"]
            if type(exp) is not int:raise ValueError("expiry")
            return exp-clock()
        except (ValueError,TypeError,KeyError,AttributeError) as exc:
            raise ValueError("invalid publication expiry metadata") from None

    def scoped(path, supplied=None, raw=None):
        nonlocal token
        if path!="/api/review/experience/auto":
            if supplied is not None or raw is not None:raise ValueError("credential scope")
            return request(path)
        if supplied!=initial_token or raw is None:raise ValueError("publication request scope")
        renewed=False
        if remaining(token)<=safety_seconds:
            token=mint()
            renewed=True
        seconds=remaining(token)
        if seconds<=safety_seconds:
            raise ValueError("insufficient publication identity lifetime")
        print(json.dumps({"identity":"publication-oidc","remaining_seconds":max(0,int(seconds)),"renewed":renewed}),flush=True)
        return request(path,token,raw)
    return scoped

def verify_public(draft, request):
    id=draft["source_id"]
    kind=draft["kind"]
    path=("/api/handbook?id=" if kind=="handbook" else "/api/benefits?id=" if kind=="benefit" else "/api/experience/public?id=")+quote(id,safe="")
    data=request(path)
    article=data.get("experience")
    if article is None:
        article=next((x.get("experience") for x in data.get("items",[]) if x.get("name")==id or x.get("id")==id),None)
    if not article or any(article.get(k)!=draft.get(k) for k in ("title","editorial_version","markdown")):
        return False
    expected={i["asset_sha"] for i in draft.get("images",[])}
    actual={i["asset_sha"] for i in article.get("images",[])}
    if expected!=actual:
        return False
    return all(hashlib.sha256(request("/api/experience/image/"+id+"/"+str(draft["editorial_version"])+"/"+sha)).hexdigest()==sha for sha in expected)

def direct_packet(path):
    try:
        return read_json(path,32768)[1].get("transport")=="d1-direct"
    except Exception:
        return False

def release_order(path):
    stem, _, version = path.stem.rpartition("-v")
    return direct_packet(path), stem, int(version) if version.isascii() and version.isdigit() and len(version)<=4 else 0

def prioritize_pending_opportunities(paths, request, preferred=(), *, history=None, audit_slot=None):
    """Public catalog is only an ordering hint: never evidence of exact release.

    Preserve descending version order for each opportunity. Fall back to the
    original order if pagination is incomplete, malformed, unavailable or slow.
    """
    latest={}
    reviewed={}
    for path in paths:
        try:
            packet=read_json(path,32768)[1]
            id,version=packet["id"],packet["version"]
            if packet.get("transport")=="d1-direct" and packet.get("kind")=="opportunity" and artifact_name(id,version)==path.name and id.startswith("opp-"):
                if version>latest.get(id,0):
                    latest[id]=version
                    days=[e.get("checked_day","") for e in packet.get("evidence",[]) if isinstance(e,dict)]
                    # Review recency is only an ordering hint, never evidence of quality.
                    reviewed[id]=max((day for day in days if isinstance(day,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",day)),default="")
        except Exception:
            continue
    if not latest:
        return paths
    # Exact names from the triggering push: move the whole ID/version group
    # ahead of old pending files, even when catalog discovery cannot complete.
    preferred_ids={path.stem.rpartition("-v")[0] for path in paths if path.name in preferred}
    def rank(path):
        id=path.stem.rpartition("-v")[0]
        return (id in preferred_ids, reviewed.get(id,""))
    fallback=sorted(paths,key=rank,reverse=True)
    # If the catalog is unavailable/too large, keep the latest and triggering
    # reviews first, then rotate older groups. No inferred status is trusted.
    if audit_slot is not None:
        groups={}
        for path in fallback:
            groups.setdefault(path.stem.rpartition("-v")[0],[]).append(path)
        groups_keys=list(groups)
        prefix_size=max(3,len(preferred_ids))
        tail=groups_keys[prefix_size:]
        if tail:
            start=(audit_slot*3)%len(tail)
            fallback=[path for key in groups_keys[:prefix_size]+tail[start:]+tail[:start] for path in groups[key]]
    versions={}
    offset=0
    try:
        # Bounded to eight pages / 320 public entries. No credentials.
        for _ in range(8):
            data=request("/api/opportunities?limit=40&offset="+str(offset))
            items=data["items"]
            if not isinstance(items,list) or len(items)>40:
                return fallback
            for item in items:
                id,version=item["id"],item["editorial_version"]
                if not isinstance(id,str) or not id.startswith("opp-") or not ID.fullmatch(id) or type(version) is not int or not 1<=version<=1000 or id in versions:
                    return fallback
                versions[id]=version
            nxt=data["next_offset"]
            if nxt is None:
                pending={id for id,version in latest.items() if versions.get(id,0)<version}
                # Keep all versions of each id together/in descending order.
                # Recently archived/checked pending articles first, but prioritize
                # those from this push over historical ones, including same-day ones.
                ordered=sorted(paths,key=lambda path:(path.stem.rpartition("-v")[0] in pending,*rank(path)),reverse=True)
                if history is not None:
                    # Only a complete catalog can classify candidates for audit scheduling.
                    # These hints never establish publication or waive the exact receipt.
                    history.update(path.name for path in paths if path.stem.rpartition("-v")[0] in latest and path.stem.rpartition("-v")[0] not in pending and path.stem.rpartition("-v")[0] not in preferred_ids)
                    if audit_slot is not None:
                        groups={}
                        for path in ordered:
                            if path.name in history:
                                groups.setdefault(path.stem.rpartition("-v")[0],[]).append(path)
                        if groups:
                            keys=sorted(groups)
                            start=(audit_slot*3)%len(keys)
                            keys=keys[start:]+keys[:start]
                            ordered=[path for path in ordered if path.name not in history]+[path for key in keys for path in groups[key]]
                return ordered
            if type(nxt) is not int or nxt!=offset+40 or len(items)!=40:
                return fallback
            offset=nxt
    except Exception:
        return fallback
    return fallback

def verify_direct_public(packet,receipt,request):
    # Exact D1 row was authenticated and matched by the existing publisher.
    # Independently compare anonymous title, version, Markdown, image inventory and image bytes.
    id=packet["id"]
    kind=packet["kind"]
    path=("/api/handbook?id=" if kind=="handbook" else "/api/experience/public?id=")+quote(id,safe="")
    data=request(path)
    article=data.get("experience")
    if article is None:
        article=next((x.get("experience") for x in data.get("items",[]) if x.get("name")==id or x.get("id")==id),None)
    if not article or article.get("editorial_version")!=packet["version"]:
        return False
    if not isinstance(article.get("title"),str) or not isinstance(article.get("markdown"),str):
        return False
    images=sorted(i["asset_sha"] for i in article.get("images",[]))
    expected=receipt.get("public_image_sha256")
    fingerprint=receipt.get("public_readback_sha256")
    if not isinstance(expected,list) or expected!=images or not all(isinstance(x,str) and SHA.fullmatch(x) for x in images) or not isinstance(fingerprint,str) or not SHA.fullmatch(fingerprint):
        return False
    value=json.dumps([article["title"],article["editorial_version"],article["markdown"],images],ensure_ascii=False,separators=(",",":")).encode()
    if hashlib.sha256(value).hexdigest()!=fingerprint:
        return False
    return all(hashlib.sha256(request("/api/experience/image/"+id+"/"+str(packet["version"])+"/"+sha)).hexdigest()==sha for sha in images)

class ReleaseDeadline(RuntimeError):
    pass

def run(root,token,request=http,preferred=(), *, history_limit=6, audit_slot=None, time_budget=420, clock=time.monotonic):
    folder=root/"autonomous-reviews"
    rows=[]
    # At most three explicit latest review artifacts per release, not blanket approval.
    paths=sorted(folder.glob("*-v*.json"),key=release_order,reverse=True)
    if not paths:
        return {"state":"no-review","records":[]}
    is_oidc=bool(re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",token)) and 32<=len(token)<=8185
    if not is_oidc and not 32<=len(token)<=256:
        return {"state":"blocked-review-credential","records":[]}
    deadline=clock()+time_budget
    transport=request
    stage="health"
    def request(path, token=None, raw=None):
        nonlocal stage
        if path.startswith("/api/experience/image/"):
            stage="public-image-read"
        elif path=="/api/review/experience/auto":
            stage="review-post"
        elif path.startswith("/api/opportunities?"):
            stage="catalog-ordering"
        elif path=="/health":
            stage="health"
        else:
            stage="public-body-read"
        if clock()>=deadline:
            raise ReleaseDeadline()
        return transport(path,token,raw) if token is not None or raw is not None else transport(path)
    health=request("/health")
    if health.get("autonomous_publication_enabled") is not True or is_oidc and health.get("autonomous_publication_oidc_enabled") is not True:
        return {"state":"blocked-deployment-or-policy","records":[]}
    if is_oidc and health.get("publication_transport_revision",0)<REQUIRED_TRANSPORT_REVISION:
        return {"state":"blocked-deployment-version","required":REQUIRED_TRANSPORT_REVISION,"observed":health.get("publication_transport_revision"),"records":[]}
    # Archived drafts can be checked before sending. D1-direct packets have no
    # body in GitHub, so reserve a slot until the publisher and anonymous
    # readback both confirm the exact release already exists.
    history=set()
    paths=prioritize_pending_opportunities(paths,request,preferred,history=history,audit_slot=audit_slot)
    attempts=0
    existing_checks=0
    verified_direct_versions={}
    for path in paths:
        stage="archive-validate"
        try:
            raw,p=read_json(path,32768)
            id,version=p["id"],p["version"]
            name=artifact_name(id,version)
            if name!=path.name or p.get("mode")!="ai-policy-review" or p.get("decision")!="publish" or not SHA.fullmatch(p.get("digest","")):
                raise ValueError("review identity")
            if clock()>=deadline:
                rows.append({"id":id,"version":version,"state":"deferred-time-budget","published":False})
                continue
            if existing_checks>=history_limit:
                rows.append({"id":id,"version":version,"state":"deferred-history-budget","published":False})
                continue
            direct=p.get("transport")=="d1-direct"
            if direct:
                if health.get("direct_publication_revision")!=1 or p.get("kind") not in ("handbook","learn","material","opportunity") or not SHA.fullmatch(p.get("request_sha256","")):
                    rows.append({"id":id,"version":version,"state":"blocked-direct-publication","published":False})
                    continue
                # Archive older artifacts without replaying them only after the
                # exact newer article and all images have been read back publicly.
                newer=verified_direct_versions.get((id,p["kind"]),0)
                if newer>version:
                    rows.append({"id":id,"version":version,"state":"superseded-public-verified","published":False,"superseded_by":newer})
                    continue
            else:
                draft_raw,d=read_json(root/"experience-drafts"/name,65536)
                if hashlib.sha256(draft_raw).hexdigest()!=p["request_sha256"] or d.get("source_id")!=id or d.get("editorial_version")!=version:
                    raise ValueError("exact archive mismatch")
                # Do not count existing public articles as new autonomous releases.
                if verify_public(d,request):
                    existing_checks+=1
                    rows.append({"id":id,"version":version,"state":"existing-public-verified","published":True})
                    continue
            if attempts>=3:
                rows.append({"id":id,"version":version,"state":"deferred-budget","published":False})
                continue
            attempts+=1
            receipt=post_with_retry(request,token,raw)
            stage="receipt-validation"
            if receipt.get("state") not in ("approved","already-approved") or receipt.get("mode")!="ai-policy-review" or any(receipt.get(k)!=p[k] for k in ("id","version","digest")):
                raise ValueError("receipt")
            ok=verify_direct_public(p,receipt,request) if direct else verify_public(d,request)
            if direct and ok:
                key=(id,p["kind"])
                verified_direct_versions[key]=max(verified_direct_versions.get(key,0),version)
            existing=direct and receipt.get("state")=="already-approved" and ok
            if existing:
                attempts-=1
                existing_checks+=1
            state=("existing-public-verified" if existing else "public-readback-verified") if ok else "approved-readback-unverified"
            rows.append({"id":id,"version":version,"state":state,"published":ok,"score":receipt.get("score"),**({} if ok else {"stage":stage})})
        except ReleaseDeadline:
            # If a protected POST may already have run, do not mark as verified
            # or refund its permit. A future exact replay is idempotent.
            rows.append({"file":path.name,"state":"held-or-unverified","published":False,"error":"ReleaseDeadline","stage":stage})
        except Exception as exc:
            row={"file":path.name,"stage":stage,"state":"held-or-unverified","published":False,"error":str(exc) if str(exc) in ("HTTP 409","HTTP 401","HTTP 503","exact archive mismatch") else type(exc).__name__}
            if isinstance(exc,ReleaseHTTPError) and exc.diagnostic:row["diagnostic"]=exc.diagnostic
            rows.append(row)
    states={x["state"] for x in rows}
    return {"state":"incomplete" if states-{"public-readback-verified","existing-public-verified","superseded-public-verified","deferred-budget","deferred-history-budget","deferred-time-budget"} else "verified","records":rows,
            "history_verified":existing_checks,"history_limit":history_limit,"history_deferred":sum(r["state"]=="deferred-history-budget" for r in rows),"time_deferred":sum(r["state"]=="deferred-time-budget" for r in rows)}

def pushed_review_files(root):
    """Ordering hint for the exact reviewed files changed in this push's tip.
    No external URL or shell input; failure leaves the ordinary catalog order.
    """
    if os.environ.get("GITHUB_EVENT_NAME")!="push":
        return ()
    try:
        folder=str(root/"autonomous-reviews")
        result=subprocess.run(["git","diff","--name-only","--diff-filter=AM","HEAD^","HEAD","--",folder],
                              capture_output=True,text=True,check=True,timeout=5)
        return tuple(Path(line).name for line in result.stdout.splitlines()
                     if Path(line).parent==Path(folder) and re.fullmatch(r"[a-z0-9.-]+-v[1-9][0-9]{0,3}\.json",Path(line).name))
    except (OSError,subprocess.SubprocessError):
        return ()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent"))
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    try:
        token=os.environ.get("SHOP_INDEPENDENT_REVIEW_TOKEN","")
        # Wait only for a concurrently deployed version. No fallback to research.
        direct=any(direct_packet(path) for path in (a.root/"autonomous-reviews").glob("*-v*.json"))
        if direct:
            for i in range(12):
                if http("/health").get("direct_publication_revision")==1:break
                if i<11:time.sleep(5)
        if not token and any((a.root/"autonomous-reviews").glob("*-v*.json")):
            for i in range(12):
                health=http("/health")
                if health.get("autonomous_publication_oidc_enabled") is True and health.get("autonomous_publication_enabled") is True and health.get("publication_transport_revision",0)>=REQUIRED_TRANSPORT_REVISION:break
                if i<11:time.sleep(5)
            if health.get("publication_transport_revision",0)<REQUIRED_TRANSPORT_REVISION:
                result={"state":"blocked-deployment-version","required":REQUIRED_TRANSPORT_REVISION,"observed":health.get("publication_transport_revision"),"records":[]}
            else:
                token=oidc_token(PUBLICATION_AUDIENCE,PUBLICATION_WORKFLOW)
                result=run(a.root,token,publication_oidc_request(token),pushed_review_files(a.root),audit_slot=int(time.time())//10800)
        else:
            result=run(a.root,token,preferred=pushed_review_files(a.root),audit_slot=int(time.time())//10800)
    except Exception as exc: result={"state":"unverified","records":[],"error":type(exc).__name__}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
    return int(result["state"] not in ("verified","no-review"))
if __name__=="__main__":raise SystemExit(main())
