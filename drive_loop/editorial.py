"""Turn the daily research results into a bounded editorial review queue.
No claims of verified earnings and no automatic publication."""
import argparse
import datetime as dt
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

def safe_text(value, limit):
    if not isinstance(value,str):
        return ""
    return " ".join(value.split())[:limit]

def evidence_url(value):
    if not isinstance(value,str):
        return False
    try:
        u=urlsplit(value)
        return (u.scheme=="https" and u.netloc=="news.ycombinator.com" and
                u.path=="/item" and re.fullmatch(r"id=\d{1,16}",u.query) is not None and not u.fragment)
    except ValueError:
        return False

def prepare(state):
    day=dt.date.fromisoformat(state["date"]).isoformat()
    opp=state.get("opportunity") or {}
    evidence=[]
    seen=set()
    if opp.get("state")=="public-leads":
        for x in opp.get("evidence",[])[:10]:
            if not isinstance(x,dict) or not evidence_url(x.get("url")) or x["url"] in seen:
                continue
            title=safe_text(x.get("title"),180)
            if not title:
                continue
            seen.add(x["url"])
            evidence.append({"url":x["url"],"title":title,"status":"unverified-discussion"})
    entries=[]
    title=safe_text(opp.get("title"),120)
    action=safe_text(opp.get("experiment_proposal"),500)
    if title and action and evidence:
        entries.append({"category":"opportunity","title":title,"evidence":evidence,
                        "experiment_proposal":action,"state":"review-required",
                        "execution":"not-verified","verified_revenue":None,
                        "review":["核实原始讨论及发布时间","确认目标用户与真实痛点","区分自述收入与独立凭证","核对成本、权限及可行性"]})
    return {"date":day,"state":"review-required" if entries else "no-supported-candidate",
            "items":entries,"published":False,"note":"Only candidate material for editorial review; no external publication or verified income."}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--state",required=True)
    p.add_argument("--output",required=True)
    a=p.parse_args()
    data=prepare(json.loads(Path(a.state).read_text(encoding="utf-8")))
    Path(a.output).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Editorial candidates:",len(data["items"]),"; state:",data["state"],"; published:",data["published"])
