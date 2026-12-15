"""Relay ChatGPT's rich content and image archives to private draft APIs, never publish."""
import argparse
import hashlib
import json
import os
import re
import time
from pathlib import Path
from ops_agent.content_sync import send_with_playwright, SyncHTTPError, DIRECT_ORIGIN

def sync(root,token,request=send_with_playwright,check_receipts=False):
    drafts=root/"experience-drafts"
    if not drafts.is_dir():return []
    latest={}
    for path in sorted(drafts.glob("*-v*.json")):
        m=re.fullmatch(r"(ch[0-9]{4,6}|(?:benefit|material)-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|learn-[a-z0-9][a-z0-9-]{1,79}|opp-[a-z0-9][a-z0-9-]{2,79})-v([1-9][0-9]{0,3})\.json",path.name)
        if not m:continue
        key=m[1][8:] if m[1].startswith("benefit-") else m[1]+".md" if m[1].startswith("ch") else m[1];version=int(m[2])
        if key not in latest or version>latest[key][0]:latest[key]=(version,path)
    rows=[]
    pending=list(latest.items())
    # Query exact server receipts before selecting the next bounded batch.
    if check_receipts and pending:
        try:
            wanted=[]
            for key,(version,path) in pending:
                if path.stat().st_size>65536:raise ValueError("draft size")
                wanted.append({"id":key,"version":version,"request_sha256":hashlib.sha256(path.read_bytes()).hexdigest()})
            known={}
            for i in range(0,len(wanted),40):
                batch=wanted[i:i+40]
                response=request(token,"experience-receipts",json.dumps({"items":batch}).encode())
                if response.get("scope")!="ingestion-only" or not isinstance(response.get("items"),list):raise ValueError("receipt query")
                for r in response["items"]:
                    if r.get("state") in ("stored-draft","stored-stale") and re.fullmatch(r"[a-f0-9]{64}",r.get("digest","")):
                        known[(r["id"],r["version"],r["request_sha256"])]=r
            pending=[]
            for x in wanted:
                found=known.get((x["id"],x["version"],x["request_sha256"]))
                if found:
                    rows.append({"source_id":x["id"],"version":x["version"],"state":found["state"],"request_sha256":x["request_sha256"],"digest":found["digest"],"database_verified":True,"published":False,"duplicate":True})
                else:pending.append((x["id"],latest[x["id"]]))
        except (OSError,RuntimeError,ValueError,KeyError,TypeError,AttributeError) as e:
            return [{"state":"receipt-query-failed","error":str(e) if str(e)=="experience-deployment-not-ready" else type(e).__name__,"published":False}]
    if len(pending)>12:
        rows.append({"state":"backlog-deferred","candidate_count":len(pending),"deferred":len(pending)-12,"published":False})
    uploaded=set()
    for key,(version,path) in pending[:12]:
        row={"source_id":key,"version":version,"state":"sync-failed","published":False}
        try:
            if path.stat().st_size>65536:raise ValueError("draft size")
            raw=path.read_bytes();d=json.loads(raw)
            if d.get("kind")!=("handbook" if key.endswith(".md") else "learn" if key.startswith("learn-") else "material" if key.startswith("material-") else "opportunity" if key.startswith("opp-") else "benefit") or d.get("source_id")!=key or d.get("editorial_version")!=version or (d.get("schema_version")!=3 and d.get("review_status") not in ("research-only","review-required")):raise ValueError("draft identity")
            if key.startswith("opp-"):
                src=root/"opportunity-sources"/(key+".json")
                if src.stat().st_size>12000:raise ValueError("source size")
                source_raw=src.read_bytes()
                record=json.loads(source_raw)
                if record.get("id")!=key or record.get("primary_url")!=d.get("source_url") or hashlib.sha256(source_raw).hexdigest()!=d.get("source_sha"):raise ValueError("source archive mismatch")
                sr=request(token,"opportunity-source",source_raw)
                if sr.get("state")!="stored-private-source" or sr.get("source_id")!=key or sr.get("source_sha")!=d.get("source_sha") or sr.get("source_url")!=d.get("source_url") or sr.get("database_verified") is not True or sr.get("published") is not False:raise ValueError("source receipt")
            p=d.get("presentation") or {}
            images=d.get("images",[]) if d.get("schema_version")==3 else [p.get("cover")]+[b.get("image") for b in p.get("blocks",[]) if b.get("type")=="image"]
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
            row["error"]=str(e) if str(e) in ("experience-deployment-not-ready","draft receipt","image receipt","draft identity","draft size","asset digest","asset size") else type(e).__name__
            if isinstance(e,SyncHTTPError):
                row["http_status"]=e.status
                row["diagnostic"]=e.diagnostic
        rows.append(row)
    return rows

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--direct",action="store_true",help="POST to aiwaik.cn using a scoped research token; no GitHub relay")
    a=p.parse_args()
    token=os.environ.get("SHOP_RESEARCH_TOKEN","")
    if a.direct and (a.root is None or not re.fullmatch(r"[!-~]{32,256}",token)):
        p.error("--direct requires an explicit staging --root and scoped SHOP_RESEARCH_TOKEN in the environment")
    if a.root is None:a.root=Path("docs/ops-agent")
    def ready_transport(token,track,raw):
        for i in range(5):
            try:return send_with_playwright(token,track,raw,origin=DIRECT_ORIGIN) if a.direct else send_with_playwright(token,track,raw)
            except RuntimeError as e:
                if str(e)!="experience-deployment-not-ready" or i==4:raise
                time.sleep(12)
    rows=sync(a.root,token,request=ready_transport,check_receipts=True)
    result={"state":("verified-archive-receipts-with-stale" if any(r["state"]=="stored-stale" for r in rows) else "verified-private-drafts") if rows and all(r["state"] in ("stored-draft","stored-stale") for r in rows) else "incomplete" if rows else "no-eligible-drafts","records":rows,"published":False}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result,ensure_ascii=False))
    return int(result["state"]=="incomplete" or a.direct and result["state"]!="verified-private-drafts")
if __name__=="__main__":raise SystemExit(main())
