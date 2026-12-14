"""Relay ChatGPT's rich content and image archives to private draft APIs, never publish."""
import argparse
import hashlib
import json
import os
import re
from pathlib import Path
from ops_agent.content_sync import send_with_playwright, SyncHTTPError

def sync(root,token,request=send_with_playwright):
    drafts=root/"experience-drafts"
    if not drafts.is_dir():return []
    latest={}
    for path in sorted(drafts.glob("ch*-v*.json")):
        m=re.fullmatch(r"(ch[0-9]{4,6})-v([1-9][0-9]{0,3})\.json",path.name)
        if not m:continue
        key=m[1]+".md";version=int(m[2])
        if key not in latest or version>latest[key][0]:latest[key]=(version,path)
    rows=[]
    # Bounded workload. Unsent drafts must remain archived; caller reports overflow.
    if len(latest)>12:
        rows.append({"state":"blocked-batch-limit","candidate_count":len(latest),"published":False})
        return rows
    uploaded=set()
    for key,(version,path) in latest.items():
        row={"source_id":key,"version":version,"state":"sync-failed","published":False}
        try:
            if path.stat().st_size>65536:raise ValueError("draft size")
            raw=path.read_bytes();d=json.loads(raw)
            if d.get("kind")!="handbook" or d.get("source_id")!=key or d.get("editorial_version")!=version or d.get("review_status") not in ("research-only","review-required"):raise ValueError("draft identity")
            p=d.get("presentation") or {}
            images=[p.get("cover")]+[b.get("image") for b in p.get("blocks",[]) if b.get("type")=="image"]
            refs={i["asset_sha"] for i in images if i}
            if len(refs)>6:raise ValueError("image count")
            for sha in sorted(refs):
                if not re.fullmatch(r"[a-f0-9]{64}",sha):raise ValueError("asset id")
                if sha in uploaded:continue
                asset=root/"experience-assets"/(sha+".json")
                if asset.stat().st_size>120000:raise ValueError("asset size")
                ar=asset.read_bytes();obj=json.loads(ar)
                if obj.get("sha256")!=sha:raise ValueError("asset digest")
                r=request(token,"experience-image",ar)
                if r.get("state")!="stored-private-image" or r.get("sha256")!=sha or r.get("database_verified") is not True or r.get("published") is not False:raise ValueError("image receipt")
                uploaded.add(sha)
            r=request(token,"experience",raw)
            digest=hashlib.sha256(raw).hexdigest()
            if r.get("state")!="stored-draft" or r.get("id")!=key or r.get("version")!=version or r.get("request_sha256")!=digest or r.get("database_verified") is not True or r.get("published") is not False or not re.fullmatch(r"[a-f0-9]{64}",r.get("digest","")):raise ValueError("draft receipt")
            row.update(state="stored-draft",database_verified=True,request_sha256=digest,digest=r["digest"],images=len(refs),duplicate=r.get("duplicate") is True)
        except (OSError,RuntimeError,ValueError,KeyError,TypeError,AttributeError) as e:
            row["error"]=type(e).__name__
            if isinstance(e,SyncHTTPError):row["http_status"]=e.status
        rows.append(row)
    return rows

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent"))
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    rows=sync(a.root,os.environ.get("SHOP_RESEARCH_TOKEN",""))
    result={"state":"verified-private-drafts" if rows and all(r["state"]=="stored-draft" for r in rows) else "incomplete" if rows else "no-eligible-drafts","records":rows,"published":False}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
    return int(result["state"]=="incomplete")
if __name__=="__main__":raise SystemExit(main())
