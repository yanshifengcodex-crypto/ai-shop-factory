"""Read-only quality inventory and application of independently reviewed revision archives."""
import argparse,json,os,re
from pathlib import Path
from ops_agent.independent_review import sha,validate_editorial_quality,validate_editorial_assessment
from ops_agent.review_release import playwright_http,read_json,normalized_sections

def inventory(request):
    items=request("/api/editorial")["items"]
    rows=[]
    for item in items:
        try:
            d=request("/api/editorial/detail/"+item["id"])
            if d["article"]["id"]!=item["id"]:raise ValueError("article mismatch")
            sections=(d.get("detail") or {}).get("sections",[])
            chars=sum(len(x["body"]) for x in sections)
            reasons=[]
            if not sections:reasons.append("missing-full-body")
            elif (d.get("detail") or {}).get("version")!=2:reasons.append("pre-quality-v2")
            if chars<600:reasons.append("short-body")
            if sections and len(sections)<4:reasons.append("few-sections")
            rows.append({"id":item["id"],"title":item["title"],"category":item["category"],"source":item["source"],"revision_base":d["revision_base"],"revision_version":d["revision_version"],"body_chars":chars,"sections":len(sections),"reasons":reasons,"state":"needs-editor-review" if reasons else "structure-present-not-value-verified"})
        except Exception as exc:rows.append({"id":item["id"],"title":item["title"],"state":"unverified","error_type":type(exc).__name__})
    return sorted(rows,key=lambda x:(x["state"]!="needs-editor-review",x.get("body_chars",0),x["id"]))

def apply(raw,review,token,request):
    v=json.loads(raw)
    if review.get("revision_sha256")!=sha(raw) or review.get("day")!=v.get("day") or review.get("published") is not False:raise ValueError("review mismatch")
    if not re.fullmatch(r"[a-f0-9-]{36}",v["id"]):raise ValueError("invalid id")
    path="/api/editorial/detail/"+v["id"]
    before=request(path)
    validate_editorial_quality({"category":before["article"]["category"],"detail":v["detail"]},review)
    if review.get("editorial_assessment") is not None or v["day"]>="2026-12-11":validate_editorial_assessment(v["detail"],review)
    body=json.dumps({"revision":raw.decode(),"review":review},ensure_ascii=False,separators=(",",":")).encode()
    receipt=request("/api/review/editorial-revision",token,body)
    if receipt.get("state") not in ("applied","already-applied") or receipt.get("digest")!=sha(raw) or receipt.get("id")!=v["id"] or receipt.get("version")!=v["base_version"]+1:raise ValueError("revision receipt mismatch")
    after=request(path)
    verified=after["article"]==before["article"] and after["revision_version"]==receipt["version"] and after["detail"]["sections"]==normalized_sections(v["detail"]) and {a["id"]:a.get("purpose") for a in after["attachments"]}=={a["id"]:a["purpose"].strip() for a in v["detail"]["attachment_notes"]}
    return {"id":v["id"],"state":"verified" if verified else "readback-unverified","version":receipt["version"],"newly_updated":receipt["newly_updated"],"public_verified":verified}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,default=Path("docs/ops-agent/editorial-revisions"))
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--apply",action="store_true");a=p.parse_args()
    rows=[]
    if a.apply:
        from datetime import datetime,timedelta
        from zoneinfo import ZoneInfo
        today=datetime.now(ZoneInfo("Asia/Shanghai")).date()
        days={(today-timedelta(days=i)).isoformat() for i in range(7)}
        token=os.environ.get("SHOP_INDEPENDENT_REVIEW_TOKEN") or os.environ.get("SHOP_RESEARCH_TOKEN","")
        for folder in sorted(a.root.glob("*/*")):
            if folder.parent.name not in days:continue
            if (folder/"revision.json").is_file() and not (folder/"review.json").exists():
                rows.append({"archive":str(folder.relative_to(a.root)),"state":"awaiting-independent-review"})
                continue
            try:
                raw=read_json(folder/"revision.json",65536)
                review=json.loads(read_json(folder/"review.json",131072))
                v=json.loads(raw)
                if v.get("day")!=folder.parent.name or folder.name!=v["id"]+"-v"+str(v["base_version"]+1):raise ValueError("archive path mismatch")
                rows.append(apply(raw,review,token,playwright_http))
            except Exception as exc:rows.append({"archive":str(folder.relative_to(a.root)),"state":"unverified","error_type":type(exc).__name__})
    audit=inventory(playwright_http)
    report={"state":"incomplete" if any(x["state"] not in ("verified","awaiting-independent-review") for x in rows) or any(x["state"]=="unverified" for x in audit) else "verified","revisions":rows,"inventory":audit,"counts":{"total":len(audit),"needs_editor_review":sum(x["state"]=="needs-editor-review" for x in audit),"unverified":sum(x["state"]=="unverified" for x in audit)}}
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"state":report["state"],"revisions":rows,"counts":report["counts"]},ensure_ascii=False),flush=True)
    # Public article IDs, version fingerprints and structural flags only; no credentials or private data.
    print("PUBLIC EDITORIAL INVENTORY "+json.dumps(audit,ensure_ascii=False),flush=True)
    return int(report["state"]!="verified")
if __name__=="__main__":raise SystemExit(main())
