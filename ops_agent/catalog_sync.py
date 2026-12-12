"""Relay a fixed ChatGPT catalog request through the existing scoped backend identity."""
import argparse,json,os,time
from pathlib import Path

def valid(d,now):
    return isinstance(d,dict) and set(d)=={"schema_version","target","requested_at","slot"} and d["schema_version"]==2 and d["target"]=="catalogs" and type(d["requested_at"]) is int and type(d["slot"]) is int and d["slot"]==d["requested_at"]//36000 and now-43200<=d["requested_at"]<=now+300

def probe():
    """Read-only production deployment evidence, even before the first request."""
    from playwright.sync_api import sync_playwright
    from ops_agent.content_sync import ORIGIN
    with sync_playwright() as p:
        ctx=p.request.new_context(base_url=ORIGIN,timeout=15000)
        try:
            h=ctx.get("/health",max_redirects=0)
            if not h.ok:return {"state":"http-"+str(h.status)}
            revision=h.json().get("chatgpt_collection_revision",0)
            if type(revision) is not int or revision<2:return {"state":"deployment-unverified","revision":revision if type(revision) is int else None}
            r=ctx.get("/api/collection/status",max_redirects=0)
            if not r.ok:return {"state":"status-http-"+str(r.status),"revision":revision}
            data=r.json()
            if data.get("revision")!=2:return {"state":"readback-version-mismatch","revision":revision}
            return {"state":"deployment-verified","revision":revision,"targets":data.get("targets",[])}
        finally:ctx.dispose()

def run(path,token):
    if not path.is_file():
        try:return {"state":"no-request","preflight":probe()}
        except Exception as e:return {"state":"no-request","preflight":{"state":"transport-failed","error_type":type(e).__name__}}
    if path.stat().st_size>2048:return {"state":"invalid-request"}
    raw=path.read_bytes()
    try:d=json.loads(raw)
    except ValueError:return {"state":"invalid-request"}
    now=int(time.time())
    if not valid(d,now):return {"state":"expired-or-invalid"}
    if not 32<=len(token)<=256:return {"state":"blocked-unconfigured","slot":d["slot"]}
    from playwright.sync_api import sync_playwright
    from ops_agent.content_sync import ORIGIN
    with sync_playwright() as p:
        ctx=p.request.new_context(base_url=ORIGIN,timeout=45000)
        try:
            health=ctx.get("/health",max_redirects=0)
            if not health.ok or health.json().get("chatgpt_collection_revision",0)<2:return {"state":"deployment-unverified","slot":d["slot"]}
            last={"state":"waiting","slot":d["slot"]}
            for _ in range(7):
                res=ctx.post("/api/research/catalog-refresh",data=raw,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},max_redirects=0)
                if not res.ok:return {"state":"http-"+str(res.status),"slot":d["slot"]}
                data=res.body()
                if len(data)>32768:return {"state":"receipt-too-large","slot":d["slot"]}
                last=json.loads(data)
                if last.get("slot")!=d["slot"]:return {"state":"receipt-mismatch","slot":d["slot"]}
                if last.get("state")!="progress":break
            status=ctx.get("/api/collection/status",max_redirects=0)
            if not status.ok:return {"state":"readback-failed","slot":d["slot"]}
            read=status.json()
            if read.get("revision")!=2:return {"state":"readback-version-mismatch","slot":d["slot"]}
            targets=[r for r in read.get("targets",[]) if r.get("enabled") is True]
            verified=bool(targets) and all(r.get("slot")==d["slot"] and r.get("state")=="synced" and r.get("activated") is True for r in targets)
            return {"state":"synced" if verified else ("readback-mismatch" if last.get("state")=="synced" else last.get("state","waiting")),"slot":d["slot"],"all_targets_verified":verified,"targets":targets}
        finally:ctx.dispose()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent"))
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    try:r=run(a.root/"collection-control/latest.json",os.environ.get("SHOP_RESEARCH_TOKEN",""))
    except Exception as e:r={"state":"transport-failed","error_type":type(e).__name__}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(r,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(r,ensure_ascii=False))
    return 0 if r["state"] in ("no-request","expired-or-invalid","synced") else 1

if __name__=="__main__":raise SystemExit(main())
