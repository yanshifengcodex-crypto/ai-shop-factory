"""Demand-led source planning and public textbook metadata research. No file copying."""
import argparse
import datetime as dt
import json
import re
import urllib.request
import urllib.error
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASE = "https://open.umn.edu/opentextbooks"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("redirect not permitted")

def load():
    return json.loads((ROOT/"demand_sources.json").read_text(encoding="utf-8"))["categories"]

def plan(day, categories, previous=None):
    previous = previous or {}
    prev = previous.get("selected")
    ranks = []
    for c in categories:
        end = c.get("urgent_until")
        if end and day > dt.date.fromisoformat(end):
            continue
        signals = [e for e in c["evidence"] if 0 <= (day-dt.date.fromisoformat(e["date"])).days <= 180 and e["kind"] in ("official-population-and-event","official-population-estimate")]
        urgent = bool(end and 0 <= (dt.date.fromisoformat(end)-day).days <= 21)
        score = c["priority"] + (2 if signals else 0) + (3 if urgent else 0) - (2 if prev == c["id"] else 0)
        ranks.append({"id":c["id"],"title":c["title"],"score":score,"urgent":urgent,"fresh_population_signals":len(signals),
                      "reason":"initial priority + recent population signal + event urgency - previous selection; heuristic, not sales evidence"})
    ranks.sort(key=lambda r:(-r["score"],r["id"]))
    return ranks

def search_textbooks(query):
    url=BASE+"/textbooks.json?"+urllib.parse.urlencode([("term",query),("licenses[]","Attribution"),("formats[]","PDF"),("order_by","rating"),("page",1)])
    req=urllib.request.Request(url, headers={"Accept":"application/json","User-Agent":"AI-Shop-Factory-open-textbook-discovery/1.0"})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=15) as r:
        raw=r.read(2_000_001)
    if len(raw)>2_000_000:
        raise ValueError("response too large")
    return json.loads(raw)

def normalize(data):
    items=data if isinstance(data,list) else data.get("textbooks") if isinstance(data,dict) else None
    if not isinstance(items,list):
        raise ValueError("unexpected textbook catalog schema")
    out,seen=[],set()
    for item in items[:30]:
        if not isinstance(item,dict):
            continue
        title=item.get("title")
        link=item.get("url")
        if not isinstance(title,str) or not 1<=len(title)<=250 or not isinstance(link,str):
            continue
        u=urllib.parse.urlsplit(link)
        if u.scheme not in ("https","http") or u.netloc!="open.umn.edu" or not re.fullmatch(r"/opentextbooks/textbooks/[a-zA-Z0-9_-]+",u.path):
            continue
        link="https://open.umn.edu"+u.path
        if link in seen:
            continue
        seen.add(link)
        out.append({"title":title,"url":link,"format":"PDF-filtered textbook catalog result; file not checked",
                    "rights":"link-only","license_hint":"Attribution filter requested; actual item and file terms not verified",
                    "state":"metadata-candidate"})
        if len(out)>=10:
            break
    return out

def run(day,out,previous=None,fetch=search_textbooks,categories=None):
    categories=load() if categories is None else categories
    ranked=plan(day,categories,previous)
    selected=next(c for c in categories if c["id"]==ranked[0]["id"])
    # Do not misrepresent English textbooks as exam-specific Chinese materials.
    query=selected["query"]
    try:
        candidates=normalize(fetch(query))
        status="public-metadata" if candidates else "no-matching-metadata"
    except urllib.error.HTTPError as exc:
        candidates,status=[],"provider-http-"+str(exc.code)
    except (OSError,ValueError,TypeError,AttributeError):
        candidates,status=[],"provider-unavailable"
    result={"date":day.isoformat(),"selected":selected["id"],"audience":selected["audience"],"need":selected["need"],
            "ranking":ranked,"sources":selected["sources"],"evidence":selected["evidence"],
            "textbook_query":query,"textbook_status":status,"textbook_candidates":candidates,
            "note":"Population and supply are not purchasing intent. English textbooks are supplemental candidates, not exam papers or syllabus alignment. Only source references; no file downloaded or redistributed.",
            "verified_revenue":None,"cloud_uploads":0,"external_posts":0}
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    (out/"demand-research.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Demand focus:",selected["id"],"; textbook status:",status,"; candidates:",len(candidates))
    for row in candidates: print("Textbook:",row["title"],row["url"])
    return result

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--date",type=dt.date.fromisoformat,required=True);p.add_argument("--output",required=True);p.add_argument("--previous")
    a=p.parse_args();previous=json.loads(Path(a.previous).read_text(encoding="utf-8")) if a.previous else None
    run(a.date,a.output,previous)
