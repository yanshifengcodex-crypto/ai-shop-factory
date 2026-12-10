"""Validate independent editorial decisions against exact archived manifest bytes.
This is a review artifact gate, not authority to publish or mark factual claims true.
"""
import hashlib,json,re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

CHECKS=("source","claims","rights","quality")

def sha(raw):return hashlib.sha256(raw).hexdigest()
def digest_item(item):return sha(json.dumps(item,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode())
def require(ok,msg):
    if not ok:raise ValueError(msg)
def https(url):
    try:
        u=urlsplit(url);return u.scheme=="https" and bool(u.hostname) and not u.username and not u.password and u.port is None
    except (ValueError,TypeError):return False

def validate_review(raw,review,track):
    require(track in ("editorial","material"),"unknown track")
    pack=json.loads(raw)
    require(pack.get("state")=="review-required" and pack.get("published") is False,"not a draft")
    require(review.get("schema_version")==1 and review.get("track")==track and review.get("day")==pack.get("day") and review.get("manifest_sha256")==sha(raw),"manifest mismatch")
    require(review.get("batch_id")==pack.get("batch_id"),"batch mismatch")
    require(review.get("reviewer_role")=="independent-reviewer" and review.get("published") is False,"not independent review artifact")
    groups={"editorial":pack["editorial"],"benefit":pack["benefits"]} if track=="editorial" else {"material":pack["materials"],"collection":pack["collections"],"source":pack["sources"]}
    if track=="editorial" and pack.get("material") is not None:groups["material"]=[pack["material"]]
    expected={(k,i):digest_item(item) for k,items in groups.items() for i,item in enumerate(items)}
    rows=review.get("items");require(isinstance(rows,list) and len(rows)==len(expected),"incomplete review")
    seen=set();counts={"recommend-approve":0,"hold":0,"reject":0}
    for x in rows:
        key=(x.get("kind"),x.get("index"));require(type(key[1]) is int and key in expected and key not in seen and x.get("item_sha256")==expected[key],"stale or duplicate item")
        seen.add(key);decision=x.get("decision");require(decision in counts,"invalid decision");counts[decision]+=1
        note=x.get("note");require(isinstance(note,str) and 10<=len(note.strip()) and len(note)<=1000,"review rationale required")
        checks=x.get("checks");require(isinstance(checks,dict) and set(checks)==set(CHECKS) and all(type(v) is bool for v in checks.values()),"four explicit checks required")
        evidence=x.get("evidence");require(isinstance(evidence,list) and len(evidence)<=8,"invalid evidence")
        for e in evidence:
            require(isinstance(e,dict) and https(e.get("url")) and isinstance(e.get("finding"),str) and 10<=len(e["finding"].strip()) and len(e["finding"])<=1000,"invalid source evidence")
            require(isinstance(e.get("checked_day"),str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",e["checked_day"]),"missing check date")
            date.fromisoformat(e["checked_day"])
        if decision=="recommend-approve":
            require(all(checks.values()) and len(evidence)>0,"approval missing evidence")
            require(key[0] not in ("collection","source"),"file and source rights need separate review")
            require(isinstance(x.get("unresolved"),list) and not x["unresolved"],"unresolved approval")
    return {"state":"review-validated","counts":counts,"published":False,"note":"Structure and exact bytes verified; evidence truth and publication not certified."}

if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("manifest",type=Path);p.add_argument("review",type=Path);p.add_argument("track",choices=["editorial","material"]);a=p.parse_args()
    print(json.dumps(validate_review(a.manifest.read_bytes(),json.loads(a.review.read_text(encoding="utf-8")),a.track),ensure_ascii=False))
