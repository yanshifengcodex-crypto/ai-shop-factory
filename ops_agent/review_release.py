"""Send independently reviewed, exact archived manifests; verify public readback.
Default is dry-run. The review credential must come from the independent review runtime.
"""
import argparse,json,os,re
from pathlib import Path
from urllib.request import Request,build_opener
from drive_loop.sync import NoRedirect
from ops_agent.independent_review import validate_review
ORIGIN="https://ai-shop-factory.yanshifengcodex.workers.dev"

def read_json(path,limit):
    if path.stat().st_size>limit:raise ValueError("input too large")
    return path.read_bytes()

def http(path,token=None,payload=None):
    if path not in ("/health","/api/research/inbox","/api/research/material-inbox","/api/review/content","/api/review/editorial-revision","/api/editorial","/api/editorial/skill-status","/api/customer/catalog","/api/benefits") and not re.fullmatch(r"/api/(?:editorial|materials)/detail/[a-f0-9-]{36}",path):raise ValueError("unknown route")
    h={"Accept":"application/json"}
    if token:
        if path not in ("/api/review/content","/api/review/editorial-revision","/api/research/inbox","/api/research/material-inbox"):raise ValueError("credential scope")
        h.update({"Authorization":"Bearer "+token,"Content-Type":"application/json"})
    req=Request(ORIGIN+path,data=payload,headers=h)
    with build_opener(NoRedirect()).open(req,timeout=40) as res:
        raw=res.read(2*1024*1024+1)
        if len(raw)>2*1024*1024:raise ValueError("oversized response")
        return json.loads(raw)

def playwright_http(path,token=None,payload=None):
    from playwright.sync_api import sync_playwright
    if path not in ("/health","/api/research/inbox","/api/research/material-inbox","/api/review/content","/api/review/editorial-revision","/api/editorial","/api/editorial/skill-status","/api/customer/catalog","/api/benefits") and not re.fullmatch(r"/api/(?:editorial|materials)/detail/[a-f0-9-]{36}",path):raise ValueError("unknown route")
    if token and path not in ("/api/review/content","/api/review/editorial-revision","/api/research/inbox","/api/research/material-inbox"):raise ValueError("credential scope")
    headers={"Accept":"application/json"}
    if token:headers.update({"Authorization":"Bearer "+token,"Content-Type":"application/json"})
    with sync_playwright() as p:
        ctx=p.request.new_context(base_url=ORIGIN,timeout=40000)
        try:
            res=ctx.fetch(path,method="POST" if payload is not None else "GET",data=payload,headers=headers,max_redirects=0)
            if not res.ok:raise RuntimeError("HTTP "+str(res.status))
            raw=res.body()
            if len(raw)>2*1024*1024:raise ValueError("oversized response")
            return json.loads(raw)
        finally:ctx.dispose()

def normalized_sections(detail):
    return [{k:v.strip() if isinstance(v,str) else v for k,v in s.items() if k in ("heading","body","role")} for s in detail["sections"]]

def verify_public(pack,track,results,fetch):
    listings={}
    verified=[]
    for row in results:
        if row.get("state") not in ("published","already-published"):continue
        kind=row.get("kind");index=row.get("index");pid=row.get("public_id")
        ok=False
        try:
            if kind=="editorial" and track=="editorial":
                expected=pack["editorial"][index]
                if kind not in listings:listings[kind]=fetch("/api/editorial")["items"]
                ok=any(x.get("id")==pid and all(x.get(k)==expected[k].strip() for k in ("category","title","summary","action","risk","source")) and x.get("day")==pack["day"] for x in listings[kind])
                if ok and expected.get("detail"):
                    detail=fetch("/api/editorial/detail/"+pid)
                    ok=detail.get("article",{}).get("id")==pid and detail.get("detail",{}).get("sections")==normalized_sections(expected["detail"]) and set(expected["detail"]["related_kits"])=={a["id"] for a in detail.get("attachments",[])}
                    if ok and expected["detail"].get("version")==2:
                        ok=detail["detail"].get("version")==2 and {a["id"]:a.get("purpose") for a in detail["attachments"]}=={a["id"]:a["purpose"].strip() for a in expected["detail"]["attachment_notes"]}
            elif kind=="benefit" and track=="editorial":
                expected=pack["benefits"][index]
                if kind not in listings:listings[kind]=fetch("/api/benefits")["items"]
                ok=any(x.get("id")==pid and all(x.get(k)==expected[k].strip() for k in ("title","provider","summary","conditions","category","source","claim")) and x.get("promoted")==0 and x.get("expires")==expected.get("expires") for x in listings[kind])
            elif kind=="material" and track=="material":
                expected=pack["materials"][index]
                if kind not in listings:listings[kind]=fetch("/api/customer/catalog")["goods"]
                ok=pid==expected["id"] and any(x.get("id")==pid and x.get("title")==expected["kit"]["title"].strip() and x.get("summary")==expected["kit"]["summary"].strip() and x.get("version")==1 and x.get("state")=="published" for x in listings[kind])
                if ok:
                    detail=fetch("/api/materials/detail/"+pid)
                    kit=expected["kit"]
                    exact={k:kit[k] for k in ("title","summary","sections","rows","limitations")}
                    ok=detail.get("id")==pid and detail.get("version")==1 and detail.get("kit")==exact
        except (OSError,RuntimeError,ValueError,KeyError,TypeError,IndexError,AttributeError):pass
        verified.append({"kind":kind,"index":index,"public_id":pid,"state":"public-readback-verified" if ok else "public-readback-unverified"})
    return verified

def inspect_existing_public(pack,track,blocked,fetch):
    """Read-only diagnostic, not a new release or an independent approval receipt."""
    candidates=[];listings={}
    for row in blocked:
        if row.get("state")!="stale-or-ineligible":continue
        kind,index=row["kind"],row["index"]
        try:
            if kind=="editorial" and track=="editorial":
                item=pack["editorial"][index]
                if kind not in listings:listings[kind]=fetch("/api/editorial")["items"]
                matches=[x for x in listings[kind] if x.get("id") and x.get("day")==pack["day"] and all(x.get(k)==item[k].strip() for k in ("category","title","summary","action","risk","source"))]
                scope="editorial-public-fields"
            elif kind=="material" and track=="material":
                item=pack["materials"][index]
                if kind not in listings:listings[kind]=fetch("/api/customer/catalog")["goods"]
                matches=[x for x in listings[kind] if x.get("id")==item["id"] and x.get("title")==item["kit"]["title"].strip() and x.get("summary")==item["kit"]["summary"].strip() and x.get("version")==1 and x.get("state")=="published"]
                scope="catalog-metadata-only"
                if len(matches)==1:
                    detail=fetch("/api/materials/detail/"+matches[0]["id"])
                    exact={k:item["kit"][k] for k in ("title","summary","sections","rows","limitations")}
                    if detail.get("id")!=item["id"] or detail.get("version")!=1 or detail.get("kit")!=exact:continue
                    scope="full-material-body"
            else:continue
            if len(matches)==1:candidates.append({"kind":kind,"index":index,"public_id":matches[0]["id"],"scope":scope,"state":"existing-public-no-independent-receipt"})
        except (OSError,RuntimeError,ValueError,KeyError,TypeError,IndexError):continue
    return candidates

def release(raw,review,track,token="",apply=False,request=http):
    validation=validate_review(raw,review,track)
    if not apply:return {"state":"dry-run","validation":validation,"published":False}
    if not 32<=len(token)<=256:return {"state":"blocked-unconfigured","published":False}
    health=request("/health")
    if health.get("independent_review_enabled") is not True:return {"state":"blocked-production-disabled","published":False}
    body=json.dumps({"manifest":raw.decode("utf-8"),"review":review},ensure_ascii=False,separators=(",",":")).encode()
    if len(body)>196608:raise ValueError("review request too large")
    receipt=request("/api/review/content",token,body)
    if receipt.get("state")!="review-processed" or not isinstance(receipt.get("results"),list):raise ValueError("unexpected receipt")
    expected={(x["kind"],x["index"]) for x in review["items"]}
    got=[(x.get("kind"),x.get("index")) for x in receipt["results"]]
    if len(got)!=len(expected) or set(got)!=expected:raise ValueError("incomplete receipt")
    approved={(x["kind"],x["index"]) for x in review["items"] if x["decision"]=="recommend-approve"}
    published=[x for x in receipt["results"] if x.get("state") in ("published","already-published")]
    newly_published=sum(x["state"]=="published" for x in published)
    if receipt.get("published")!=newly_published or any((x["kind"],x["index"]) not in approved or not x.get("public_id") or not x.get("review_id") for x in published):raise ValueError("inconsistent publication receipt")
    verified=verify_public(json.loads(raw),track,receipt["results"],request)
    public_count=sum(x["state"]=="public-readback-verified" for x in verified)
    # A valid hold/reject-only review is not a publication. An approved but blocked
    # item must never be counted as a successful release, even if zero == zero.
    decisions={(x["kind"],x["index"]):x["decision"] for x in review["items"]}
    if any(x.get("state")!=decisions[(x["kind"],x["index"])] for x in receipt["results"] if (x["kind"],x["index"]) not in approved):raise ValueError("unexpected nonapproval outcome")
    blocked=[x for x in receipt["results"] if (x["kind"],x["index"]) in approved and x.get("state") not in ("published","already-published")]
    state="release-incomplete" if blocked or public_count!=len(published) else "review-only" if not approved else "processed"
    return {"state":state,"approved":len(approved),"database_published":len(published),"newly_published":newly_published,"public_verified":public_count,"blocked":blocked,"existing_public":inspect_existing_public(json.loads(raw),track,blocked,request),"results":receipt["results"],"readback":verified}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("manifest",type=Path);p.add_argument("review",type=Path);p.add_argument("track",choices=["editorial","material"]);p.add_argument("--apply",action="store_true");p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    try:result=release(read_json(a.manifest,65536),json.loads(read_json(a.review,131072)),a.track,(os.environ.get("SHOP_INDEPENDENT_REVIEW_TOKEN") or os.environ.get("SHOP_RESEARCH_TOKEN","")),a.apply)
    except Exception as exc:result={"state":"release-unverified","error_type":type(exc).__name__}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
    return int(result["state"] not in ("dry-run","processed","review-only") or result.get("database_published",0)!=result.get("public_verified",0))
if __name__=="__main__":raise SystemExit(main())
