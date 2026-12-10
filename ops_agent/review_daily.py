"""Publish only archived, independently reviewed manifests from the same Agent."""
import argparse,json,os
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from ops_agent.review_release import release,read_json,playwright_http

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
                result=release(read_json(manifest,65536),json.loads(read_json(review,131072)),track,token,True,request)
            except Exception as exc:
                result={"state":"release-unverified","error_type":type(exc).__name__}
            rows.append({"day":day,"track":track,**result})
    return rows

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
    state="no-review" if not rows or all(x["state"]=="review-missing" for x in rows) else "incomplete" if any(x["state"] not in ("processed","review-only") for x in rows) else "verified"
    result={"state":state,"preflight":preflight,"records":rows}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
    return int(state!="verified")
if __name__=="__main__":raise SystemExit(main())
