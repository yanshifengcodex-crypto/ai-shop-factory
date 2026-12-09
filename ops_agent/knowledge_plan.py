"""Validate the durable Agent-authored operating plan and result, not the truth of claims."""
import argparse
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit, parse_qsl

TRACKS={"benefit","material","review"}
STATES={"completed","blocked","no-qualified-content","partial"}
METRICS={"benefit_confirmed_new_users","drive_confirmed_new_users","settled_revenue_fen"}
SENSITIVE=re.compile(r"token|secret|password|signature|credential|api[_-]?key|auth|invite|affiliate|referral|^ref$|^aff$",re.I)

def string(value, minimum=3, maximum=2000):
    if not isinstance(value,str) or not minimum<=len(value.strip())<=maximum:
        raise ValueError("invalid text")
    return value

def strings(value, minimum=1, maximum=8):
    if not isinstance(value,list) or not minimum<=len(value)<=maximum:
        raise ValueError("invalid list")
    for item in value:
        string(item)

def urls(value, minimum=1):
    strings(value,minimum,10)
    for item in value:
        u=urlsplit(item)
        if u.scheme!="https" or not u.hostname or "." not in u.hostname or u.username or u.password or u.port not in (None,443) or u.fragment or any(SENSITIVE.search(k) for k,_ in parse_qsl(u.query,max_num_fields=30)):
            raise ValueError("invalid public evidence URL")

def header(d,state):
    if not isinstance(d,dict) or d.get("schema_version")!=1 or d.get("state")!=state or d.get("published") is not False:
        raise ValueError("invalid header")
    day=d.get("day","")
    if not isinstance(day,str) or date.fromisoformat(day).isoformat()!=day:
        raise ValueError("invalid day")
    return day

def validate_plan(d):
    day=header(d,"planned")
    strings(d.get("prior_observations"),1,12)
    tasks=d.get("tasks")
    if not isinstance(tasks,list) or not 3<=len(tasks)<=8:
        raise ValueError("expected 3..8 tasks")
    ids, tracks=set(),set()
    for task in tasks:
        i=task.get("id","")
        if not isinstance(i,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,39}",i) or i in ids:
            raise ValueError("invalid/duplicate task id")
        track=task.get("track")
        if track not in TRACKS:
            raise ValueError("invalid track")
        if task.get("delivery") not in ({"page","hybrid","drive"} if track=="material" else {"none"}):
            raise ValueError("invalid delivery mode")
        for k in ("goal","hypothesis","deliverable","acceptance","stop"):
            string(task.get(k),8)
        urls(task.get("sources"))
        ids.add(i);tracks.add(track)
    if tracks!=TRACKS:
        raise ValueError("both revenue tracks and review required")
    return {"day":day,"state":"plan-structure-valid","tasks":len(ids),"tracks":sorted(tracks)}

def validate_result(d,plan):
    validate_plan(plan)
    if header(d,"review-required")!=plan["day"]:
        raise ValueError("day mismatch")
    remaining={t["id"] for t in plan["tasks"]}
    rows=d.get("results")
    if not isinstance(rows,list) or len(rows)!=len(remaining):
        raise ValueError("result must cover each task")
    for r in rows:
        if r.get("id") not in remaining or r.get("state") not in STATES:
            raise ValueError("invalid task result")
        remaining.remove(r["id"])
        urls(r.get("evidence"),0 if r["state"]=="blocked" else 1)
        string(r.get("observed"),8);string(r.get("next_action"),8)
    m=d.get("metrics")
    if not isinstance(m,dict) or set(m)!=METRICS:
        raise ValueError("invalid metrics")
    for value in m.values():
        if value is not None and (type(value) is not int or value<0):
            raise ValueError("invalid metric")
    refs=d.get("verified_receipt_refs")
    strings(refs,0,12)
    if any(v is not None for v in m.values()) and not refs:
        raise ValueError("observed provider metrics need evidence references")
    strings(d.get("next_plan_inputs"))
    return {"day":d["day"],"state":"result-structure-valid","tasks":len(rows),"truth_verified":False}

def read(path):
    p=Path(path)
    if p.stat().st_size>65536:
        raise ValueError("input too large")
    return json.loads(p.read_text(encoding="utf-8"))

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    for name in ("plan","result"):
        s=sub.add_parser(name);s.add_argument("--file",required=True)
        if name=="result":s.add_argument("--plan",required=True)
    a=p.parse_args()
    print(json.dumps(validate_plan(read(a.file)) if a.command=="plan" else validate_result(read(a.file),read(a.plan)),ensure_ascii=False))

if __name__=="__main__":
    main()
