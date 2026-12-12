"""Validate independent editorial decisions against exact archived manifest bytes.
This is a review artifact gate, not authority to publish or mark factual claims true.
"""
import hashlib,json,re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

CHECKS=("source","claims","rights","quality")
EDITORIAL_QUALITY=("title_match","reader_value","actionability","evidence_boundary","attachment_fit")
ROLES={"guide":("context","steps","example","verification"),"opportunity":("context","customer","offer","validation"),"case":("context","process","evidence","lesson"),"resource":("context","contents","usage","verification")}
OPTIONAL_ROLES=("cost","risk","alternatives","faq","delivery","limitations")

ASSESSMENT_KEYS=("research_depth","reader_value","practicality","readability","expression","evidence_delivery")
def validate_editorial_assessment(detail,row):
    a=row.get("editorial_assessment")
    require(isinstance(a,dict) and a.get("version")==1 and isinstance(a.get("dimensions"),dict) and set(a["dimensions"])==set(ASSESSMENT_KEYS),"assessment missing")
    body="\n".join(x["body"] for x in detail["sections"])
    reasons=set();total=0
    for key in ASSESSMENT_KEYS:
        d=a["dimensions"][key]
        require(isinstance(d,dict) and type(d.get("score")) is int and 3<=d["score"]<=4,"assessment dimension below standard")
        excerpt=d.get("excerpt");finding=d.get("finding")
        require(isinstance(excerpt,str) and 8<=len(excerpt.strip()) and len(excerpt)<=120 and excerpt in body,"assessment excerpt not in article")
        require(isinstance(finding,str) and 20<=len(finding.strip()) and len(finding)<=500 and finding.strip() not in reasons,"specific assessment reason required")
        reasons.add(finding.strip());total+=d["score"]
    improve=a.get("improvement")
    require(total>=20 and isinstance(improve,str) and 15<=len(improve.strip()) and len(improve)<=500,"assessment below standard")
    return total

def validate_resource_assessment(kind,item,row):
    if kind=="material":
        k=item["kit"];sections=k["sections"];rows=k["rows"]
        require(len(sections)>=4 and sum(len(x["body"].strip()) for x in sections)>=600 and len({re.sub(r"\s+","",x["body"]) for x in sections})==len(sections) and len({x[1].strip() for x in rows})==len(rows),"material depth incomplete")
        detail={"sections":[{"body":k["summary"]},*sections,{"body":"\n".join("｜".join(x) for x in rows)},{"body":k["limitations"]}]}
        required=("usable_example","task_specific","acceptance","rights_delivery")
    elif kind=="benefit":
        require(len(item["summary"].strip())>=40 and len(item["conditions"].strip())>=100 and item.get("missing")==[] and item.get("promoted") is False,"benefit detail incomplete")
        for label in ("领取步骤","适用资格","免费范围","绑卡与续费","超额费用","期限与地区"):
            require(any(x.startswith(label+"：") and len(x[len(label)+1:].strip())>=8 for x in item["conditions"].split("\n")),"benefit condition missing")
        detail={"sections":[{"body":item["summary"]},{"body":item["conditions"]}]}
        required=("eligibility","claim_steps","billing","expiry_region","official_entry")
    else:raise ValueError("unsupported resource")
    c=row.get("resource_quality")
    require(isinstance(c,dict) and set(c)==set(required) and all(v is True for v in c.values()),"resource quality not approved")
    return validate_editorial_assessment(detail,row)

def validate_editorial_quality(item,row):
    d=item.get("detail") or {};sections=d.get("sections");required=ROLES.get(item.get("category"))
    require(d.get("version")==2 and required and isinstance(sections,list) and 4<=len(sections)<=10,"quality structure required")
    require(all(isinstance(x.get("heading"),str) and 3<=len(x["heading"].strip())<=90 and isinstance(x.get("body"),str) and 40<=len(x["body"].strip())<=2200 and x.get("role") in (*required,*OPTIONAL_ROLES) for x in sections),"section invalid")
    require(sum(len(x["body"].strip()) for x in sections)>=600 and set(required)<={x["role"] for x in sections} and len({x["heading"].strip() for x in sections})==len(sections) and len({re.sub(r"\s+","",x["body"]) for x in sections})==len(sections),"missing or repeated content")
    kits=d.get("related_kits");notes=d.get("attachment_notes")
    require(isinstance(kits,list) and len(kits)<=3 and len(set(kits))==len(kits) and all(isinstance(x,str) and re.fullmatch(r"[a-f0-9-]{36}",x) for x in kits),"invalid kits")
    require(isinstance(notes,list) and len(notes)==len(kits) and {x.get("id") for x in notes}==set(kits) and all(isinstance(x.get("purpose"),str) and 15<=len(x["purpose"].strip())<=300 for x in notes),"attachment purpose required")
    c=row.get("editorial_quality")
    require(isinstance(c,dict) and set(c)==set(EDITORIAL_QUALITY) and all(v is True for v in c.values()),"editorial quality approval required")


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
        evidence=x.get("evidence");require(isinstance(evidence,list) and len(evidence)<=(10 if key[0]=="material" else 8),"invalid evidence")
        for e in evidence:
            require(isinstance(e,dict) and https(e.get("url")) and isinstance(e.get("finding"),str) and 10<=len(e["finding"].strip()) and len(e["finding"])<=1000,"invalid source evidence")
            require(isinstance(e.get("checked_day"),str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",e["checked_day"]),"missing check date")
            date.fromisoformat(e["checked_day"])
        if decision=="recommend-approve":
            require(all(checks.values()) and len(evidence)>0,"approval missing evidence")
            require(key[0] not in ("collection","source"),"file and source rights need separate review")
            require(isinstance(x.get("unresolved"),list) and not x["unresolved"],"unresolved approval")
            if key[0]=="editorial" and pack.get("content_quality_version")==2:
                item=groups["editorial"][key[1]];validate_editorial_quality(item,x)
                if x.get("editorial_assessment") is not None or pack["day"]>="2026-12-11":validate_editorial_assessment(item["detail"],x)
            if key[0] in ("material","benefit") and (x.get("editorial_assessment") is not None or pack["day"]>="2026-12-11"):
                validate_resource_assessment(key[0],groups[key[0]][key[1]],x)
    return {"state":"review-validated","counts":counts,"published":False,"note":"Structure and exact bytes verified; evidence truth and publication not certified."}

if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("manifest",type=Path);p.add_argument("review",type=Path);p.add_argument("track",choices=["editorial","material"]);a=p.parse_args()
    print(json.dumps(validate_review(a.manifest.read_bytes(),json.loads(a.review.read_text(encoding="utf-8")),a.track),ensure_ascii=False))
