"""Publish only archived, independently reviewed manifests from the same Agent."""
import argparse,json,os
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from ops_agent.review_release import release,read_json,playwright_http
from ops_agent.independent_review import sha

def reconcile_historical(day,track,raw,result,request):
    # A distinct historical outcome, only with exact public matches and the actual
    # one-time operator release marker bound to these immutable manifest bytes.
    # It is NOT an independent review receipt and never increments release counts.
    if day!="2026-12-10" or result.get("state")!="release-incomplete" or result.get("database_published")!=0 or result.get("public_verified")!=0:return result
    blocked=result.get("blocked",[]);existing=result.get("existing_public",[])
    expected={ (x["kind"],x["index"]) for x in blocked }
    matches={ (x["kind"],x["index"]) for x in existing if x.get("scope")==("full-material-body" if track=="material" else "editorial-public-fields") }
    if not blocked or len(blocked)!=result.get("approved") or len(existing)!=len(blocked) or expected!=matches or any(x.get("state")!="stale-or-ineligible" for x in blocked):return result
    try:
        marker=request("/api/editorial/skill-status").get("historical_daily_release") or {}
        if marker.get("id")!="2026-12-10-reviewed-daily-v1" or marker.get("day")!=day or marker.get("mode")!="historical-operator-document-review" or marker.get("independent_receipt") is not False or marker.get("manifest_sha256",{}).get(track)!=sha(raw) or type(marker.get("created")) is not int or marker["created"]<=0:return result
    except Exception:return result
    return {**result,"state":"historical-operator-public-verified","historical_public_verified":len(existing),"historical_release_id":marker["id"],"independent_receipt":False}

def select_review(path,raw,track):
    original=read_json(path,131072)
    first=json.loads(original)
    revision=path.with_name(path.stem+"-r2.json")
    if not revision.is_file():return first
    import hashlib
    from ops_agent.independent_review import validate_review
    validate_review(raw,first,track)
    corrected=json.loads(read_json(revision,131072))
    marker=hashlib.sha1(("blob "+str(len(original))+"\0").encode()+original).hexdigest()
    if corrected.get("review_revision")!=2 or corrected.get("supersedes_review_git_blob")!=marker:raise ValueError("review revision provenance")
    if {k:v for k,v in corrected.items() if k not in ("review_revision","supersedes_review_git_blob","items")}!={k:v for k,v in first.items() if k!="items"}:raise ValueError("review identity changed")
    if len(corrected["items"])!=len(first["items"]):raise ValueError("review coverage changed")
    pack=json.loads(raw)
    for old,new in zip(first["items"],corrected["items"]):
        if {k:v for k,v in old.items() if k!="evidence"}!={k:v for k,v in new.items() if k!="evidence"}:raise ValueError("review decision changed")
        if new["evidence"][:len(old["evidence"])]!=old["evidence"]:raise ValueError("review evidence removed")
        additions=new["evidence"][len(old["evidence"]):]
        if additions:
            if track!="material" or old["kind"]!="material":raise ValueError("revision scope")
            required=set(pack["materials"][old["index"]]["sources"])-{e["url"] for e in old["evidence"]}
            if len(additions)!=len(required) or {e["url"] for e in additions}!=required:raise ValueError("review source coverage")
    validate_review(raw,corrected,track)
    return corrected

def run(root,days,token,request=playwright_http):
    rows=[]
    for day in days:
        for track,folder in (("editorial","inbox"),("material","material-inbox")):
            manifest=root/folder/(day+".json")
            if not manifest.is_file():continue
            review=root/"independent-reviews"/(day+"-"+track+".json")
            if not review.is_file():
                rows.append({"day":day,"track":track,"state":"review-missing"});continue
            try:
                raw=read_json(manifest,65536)
                result=release(raw,select_review(review,raw,track),track,token,True,request)
                result=reconcile_historical(day,track,raw,result,request)
            except Exception as exc:
                result={"state":"release-unverified","error_type":type(exc).__name__}
            rows.append({"day":day,"track":track,**result})
    return rows

def outcome(rows):
    # Nothing queued on this legacy track is a no-op, not a publication success.
    if not rows:return "no-manifest"
    if all(x["state"]=="review-missing" for x in rows):return "no-review"
    if any(x["state"] not in ("processed","review-only","historical-operator-public-verified") for x in rows):return "incomplete"
    return "verified"

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent"))
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    today=datetime.now(ZoneInfo("Asia/Shanghai")).date()
    token=os.environ.get("SHOP_INDEPENDENT_REVIEW_TOKEN") or os.environ.get("SHOP_RESEARCH_TOKEN","")
    preflight={"credential_ready":32<=len(token)<=256,"production_enabled":False,"revision":None}
    try:
        health=playwright_http("/health")
        preflight.update(production_enabled=health.get("independent_review_enabled") is True,revision=health.get("independent_review_revision"))
    except Exception as exc:preflight["error_type"]=type(exc).__name__
    print(json.dumps({"release_preflight":preflight}),flush=True)
    rows=run(a.root,[(today-timedelta(days=i)).isoformat() for i in range(2)],token)
    state=outcome(rows)
    result={"state":state,"preflight":preflight,"records":rows}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
    return int(state not in ("verified","no-manifest"))
if __name__=="__main__":raise SystemExit(main())
