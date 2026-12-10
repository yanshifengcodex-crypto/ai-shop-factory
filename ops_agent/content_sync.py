"""Send exact archived public manifests to the scoped draft API, never publish."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from urllib.request import Request,build_opener
from urllib.error import HTTPError
from drive_loop.sync import NoRedirect

ORIGIN="https://ai-shop-factory.yanshifengcodex.workers.dev"
TRACKS={"editorial":("inbox","/api/research/inbox",("editorial","benefits","materials")),"material":("material-inbox","/api/research/material-inbox",("sources","materials","awaiting_files"))}

def send(token,track,raw):
    _,endpoint,_=TRACKS[track]
    req=Request(ORIGIN+endpoint,data=raw,method="POST",headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"})
    try:
        with build_opener(NoRedirect()).open(req,timeout=45) as res:
            data=res.read(16385)
            if len(data)>16384:raise ValueError("oversized receipt")
            return json.loads(data)
    except HTTPError as exc:
        # Never log credential, response body, or request headers.
        raise RuntimeError("HTTP "+str(exc.code)) from None

def sync(root,token,days,request=send):
    records=[]
    for day in days:
        for track,(folder,_,fields) in TRACKS.items():
            path=root/folder/(day+".json")
            if not path.is_file():continue
            row={"day":day,"track":track,"state":"blocked-unconfigured"}
            try:
                if not 32<=len(token)<=256:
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
            records.append(row)
    return records

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent"))
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    today=datetime.now(ZoneInfo("Asia/Shanghai")).date()
    rows=sync(a.root,os.environ.get("SHOP_RESEARCH_TOKEN",""),[(today-timedelta(days=i)).isoformat() for i in range(2)])
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps({"records":rows,"published":False},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"records":rows,"published":False},ensure_ascii=False))
    return int(any(r["state"] not in ("stored-draft","no-qualified-content") for r in rows))

if __name__=="__main__":raise SystemExit(main())
