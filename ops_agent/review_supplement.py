"""Exact supplemental editorial ingestion and review; no existing daily file is overwritten."""
import argparse,json,os
from pathlib import Path
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from ops_agent.independent_review import validate_review,sha
from ops_agent.review_release import release,read_json,playwright_http

def sync(raw,review,research,review_token,request=playwright_http):
    pack=json.loads(raw);batch=pack.get("batch_id");track=review.get("track")
    validate_review(raw,review,track)
    if track=="editorial":
        if batch in ("extra-1","extra-2","extra-3"):
            valid=1<=len(pack["editorial"])<=5 and not pack["benefits"] and pack["material"] is None
        elif batch in ("benefit-1","benefit-2","benefit-3"):
            valid=1<=len(pack["benefits"])<=5 and not pack["editorial"] and pack["material"] is None
        else:valid=False
        counts={"editorial":len(pack["editorial"]),"benefits":len(pack["benefits"]),"materials":0,"skipped":0}
        path="/api/research/inbox"
    elif track=="material":
        valid=batch in ("material-1","material-2","material-3") and 1<=len(pack["materials"])<=3 and 1<=len(pack["sources"])<=10 and not pack["collections"]
        counts={"materials":len(pack["materials"]),"sources":len(pack["sources"]),"awaiting_files":0,"skipped":0}
        path="/api/research/material-inbox"
    else:raise ValueError("supplement scope")
    if not valid:raise ValueError("supplement scope")
    if not 32<=len(research)<=256 or not 32<=len(review_token)<=256:raise ValueError("credential unavailable")
    receipt=request(path,research,raw)
    if receipt.get("state")!="stored-draft" or receipt.get("database_verified") is not True or receipt.get("published") is not False or receipt.get("request_sha256")!=sha(raw) or receipt.get("day")!=pack["day"] or receipt.get("batch_id")!=batch or any(receipt.get(k)!=v for k,v in counts.items()) or type(receipt.get("duplicate")) is not bool:raise ValueError("exact ingest receipt missing")
    result=release(raw,review,track,review_token,True,request)
    return {"day":pack["day"],"batch_id":batch,"ingest":receipt,"release":result}

def report_state(rows,allow_empty=False):
    if not rows:
        return "no-eligible-batches",0 if allow_empty else 1
    ok=all(x.get("release",{}).get("state") in ("processed","review-only") for x in rows)
    return ("verified",0) if ok else ("incomplete",1)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent/supplemental"))
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--allow-empty",action="store_true",help="Code-only push: no eligible archives is not a publication success.")
    a=p.parse_args()
    today=datetime.now(ZoneInfo("Asia/Shanghai")).date()
    research=os.environ.get("SHOP_RESEARCH_TOKEN","")
    review_token=os.environ.get("SHOP_INDEPENDENT_REVIEW_TOKEN") or research
    rows=[]
    for day in (today,today-timedelta(days=1)):
        for batch in tuple(f"{prefix}-{n}" for prefix in ("extra","material","benefit") for n in (1,2,3)):
            folder=a.root/day.isoformat()/batch
            manifest=folder/"manifest.json";review=folder/"review.json"
            if not manifest.is_file() and not review.is_file():continue
            if not manifest.is_file() or not review.is_file():
                rows.append({"day":day.isoformat(),"batch_id":batch,"state":"pair-missing"});continue
            try:
                raw=read_json(manifest,65536);v=json.loads(read_json(review,131072))
                if v.get("day")!=day.isoformat() or v.get("batch_id")!=batch:raise ValueError("path mismatch")
                rows.append(sync(raw,v,research,review_token))
            except Exception as exc:
                # Only a fixed allowlist of local validator messages may be logged.
                # Never emit a raw response, request, exception URL or secret.
                safe={"manifest mismatch","stale or duplicate item","missing or repeated content","section invalid","quality structure required","invalid kits","attachment purpose required","editorial quality approval required","assessment missing","assessment dimension below standard","assessment excerpt not in article","specific assessment reason required","assessment below standard","exact ingest receipt missing","unexpected receipt","incomplete receipt","inconsistent publication receipt","path mismatch","supplement scope","credential unavailable"}
                reason=str(exc) if type(exc) is ValueError and str(exc) in safe else "details-redacted"
                rows.append({"day":day.isoformat(),"batch_id":batch,"state":"unverified","error_type":type(exc).__name__,"reason":reason})
    state,exit_code=report_state(rows,a.allow_empty)
    report={"state":state,"records":rows}
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False),flush=True)
    return exit_code
if __name__=="__main__":raise SystemExit(main())
