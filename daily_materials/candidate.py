"""Validate an independently authored candidate against the existing original catalog.
This is a review gate, not approval or an automatic production queue update.
"""
import argparse
import json
import re
import unicodedata
from pathlib import Path
from build import load_topics, validate

def normal(text):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", text).casefold())

def shingles(text, n=3):
    s=normal(text)
    return {s[i:i+n] for i in range(max(0,len(s)-n+1))}

def similarity(a,b):
    a,b=shingles(a),shingles(b)
    return len(a&b)/len(a|b) if a|b else 1

def candidate(raw, known):
    if not isinstance(raw,dict) or set(raw)!={"id","title","audience","problem","goal","fields","example","steps","limit"}:
        raise ValueError("unexpected candidate structure")
    for k,n in {"id":80,"title":24,"audience":120,"problem":200,"goal":150,"limit":200}.items():
        if not isinstance(raw[k],str) or not raw[k].strip() or len(raw[k])>n:
            raise ValueError("invalid text field: "+k)
    for key,maxlen in (("fields",24),("example",80)):
        values=raw[key]
        if not isinstance(values,list) or not 5<=len(values)<=8 or any(not isinstance(v,str) or len(v)>maxlen for v in values):
            raise ValueError("invalid "+key)
    if not isinstance(raw["steps"],list) or len(raw["steps"])!=6 or any(not isinstance(r,list) or len(r)!=2 or not all(isinstance(v,str) for v in r) or len(r[0])>10 or not 12<=len(r[1])<=160 for r in raw["steps"]):
        raise ValueError("invalid steps")
    validate(raw)
    # Keep only safe, low-risk original text. This is deliberately a conservative filter.
    text=json.dumps(raw,ensure_ascii=False)
    if re.search(r"https?://|www\.|<[^>]*>|javascript:|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\d{11,}|保证赚钱|稳赚|包过|盗版|破解|博彩",text,re.I):
        raise ValueError("content requires removal of links, personal data or unsupported claims")
    action_text=" ".join(s[1] for s in raw["steps"])
    for t in known:
        if raw["id"]==t["id"] or normal(raw["title"])==normal(t["title"]):
            raise ValueError("duplicate candidate")
        if similarity(raw["title"],t["title"])>=0.72 or similarity(action_text," ".join(s[1] for s in t["steps"]))>=0.65:
            raise ValueError("near-duplicate candidate; differentiate before review")
    return {"state":"review-required","candidate":raw,"verified_demand":False,
            "verified_revenue":None,"checks":["structure","size","example label","basic content filter","catalog similarity"],
            "note":"Automated checks are not quality, copyright, platform or publication approval. Catalog unchanged."}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("input")
    p.add_argument("--output",default="candidate-review.json")
    args=p.parse_args()
    file=Path(args.input)
    if file.stat().st_size>24000:
        raise ValueError("candidate exceeds input limit")
    result=candidate(json.loads(file.read_text(encoding="utf-8")),load_topics())
    Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    print(result["state"])

if __name__=="__main__":
    main()
