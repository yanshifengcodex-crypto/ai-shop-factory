"""Read-only queue for the existing SideDo operator. Never uploads or grants rights."""
import argparse,json,tempfile
from pathlib import Path
from ops_agent.independent_review import validate_review
from ops_agent.bundle import build
from drive_loop.quark_kit import prepare
from ops_agent.review_release import playwright_http

ROOT=Path(__file__).resolve().parents[1]
def inventory(root=ROOT):
    base=root/"docs/ops-agent"
    candidates=[]
    for manifest in sorted((base/"material-inbox").glob("*.json")):
        candidates.append((manifest,base/"independent-reviews"/(manifest.stem+"-material.json")))
    for manifest in sorted((base/"supplemental").glob("*/material-*/manifest.json")):
        candidates.append((manifest,manifest.with_name("review.json")))
    rows=[];seen=set()
    for m,r in candidates:
        pack=json.loads(m.read_bytes())
        review=None
        try:
            review=json.loads(r.read_bytes())
            validate_review(m.read_bytes(),review,"material")
        except (OSError,ValueError,KeyError,TypeError):
            review=None
        for i,item in enumerate(pack.get("materials",[])):
            gid=item["id"]
            if gid in seen:raise ValueError("duplicate material id across archives")
            seen.add(gid)
            decision=next((x["decision"] for x in (review or {}).get("items",[]) if x["kind"]=="material" and x["index"]==i),"hold")
            rows.append({"id":gid,"title":item["kit"]["title"],"day":pack["day"],"kind":"original-kit","manifest":str(m.relative_to(root)),"review":str(r.relative_to(root)),"state":"review-approved-awaiting-public-check" if decision=="recommend-approve" else "review-blocked"})
    for m in sorted((base/"drive-bundles").glob("*/bundle.json")):
        b=json.loads(m.read_bytes())
        rows.append({"id":b["id"],"title":b["title"],"kind":"third-party-bundle","manifest":str(m.relative_to(root)),"state":"file-rights-review-required","files":len(b["files"])})
    return rows

def ready(root=ROOT,fetch=playwright_http):
    rows=inventory(root)
    for row in rows:
        if row["state"]!="review-approved-awaiting-public-check":continue
        pack=json.loads((root/row["manifest"]).read_bytes())
        item=next(x for x in pack["materials"] if x["id"]==row["id"])
        try:
            obj=fetch("/api/materials/detail/"+row["id"])
            row["state"]="public-original-kit-ready" if obj=={"id":row["id"],"version":1,"kit":item["kit"]} else "public-content-mismatch"
        except Exception:
            row["state"]="public-readback-unavailable"
    return rows

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--public-check",action="store_true")
    p.add_argument("--prepare-id")
    p.add_argument("--out",type=Path)
    a=p.parse_args()
    if a.prepare_id:
        if not a.out:raise SystemExit("--out required")
        rows=inventory()
        row=next((r for r in rows if r["id"]==a.prepare_id),None)
        if not row or row["state"]!="review-approved-awaiting-public-check":raise SystemExit("approved original kit required")
        print(json.dumps(prepare(ROOT/row["manifest"],ROOT/row["review"],row["id"],a.out),ensure_ascii=False))
    else:
        rows=ready() if a.public_check else inventory()
        print(json.dumps({"items":rows,"counts":{s:sum(x["state"]==s for x in rows) for s in sorted({x["state"] for x in rows})},"external_actions":0},ensure_ascii=False))
if __name__=="__main__":main()
