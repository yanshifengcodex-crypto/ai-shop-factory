"""Persist bounded index candidates as a durable, sharded research backlog.
Inventory is NOT deep reading, a public article, a verified benefit, or a file receipt.
"""
import argparse,hashlib,json,re
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter,defaultdict
SHA=re.compile(r"[0-9a-f]{40}")
REPO=re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")
ID=re.compile(r"[0-9a-f]{32}")
def safe_url(v):
    if not isinstance(v,str) or len(v)>1200:return None
    try:
        u=urlsplit(v)
        if u.scheme!="https" or not u.hostname or u.username or u.password or u.port not in (None,443):return None
        if re.search(r"(?i)(?:token|secret|password|signature|api.?key|credential|auth)=",u.query):return None
        return v
    except ValueError:return None
def bounded(v,n):
    return "".join(c for c in v if c in "\n\t" or ord(c)>=32)[:n] if isinstance(v,str) else None
def build(raw,out):
    if raw.get("schema_version")!=1 or not isinstance(raw.get("sources"),list):raise ValueError("invalid inventory")
    out=Path(out)
    if out.exists():raise ValueError("snapshot already exists; preserve history")
    rows=[];ids=set();by_url=defaultdict(list);counts=Counter();topics=Counter();sources=[]
    for s in raw["sources"]:
        repo=s["repo"];rev=s.get("revision","")
        if not REPO.fullmatch(repo) or not SHA.fullmatch(rev):raise ValueError("source revision required")
        items=s["items"]
        if len(items)>2000 or s["count"]!=len(items):raise ValueError("source count mismatch")
        sources.append({"repo":repo,"revision":rev,"count":len(items),"coverage":s["coverage"]})
        for item in items:
            key=item["id"]
            if not ID.fullmatch(key) or key in ids or item.get("repo")!=repo:raise ValueError("duplicate or invalid candidate identity")
            ids.add(key)
            url=safe_url(item.get("url"))
            if item.get("url") and not url:raise ValueError("unsafe URL in snapshot")
            row={"id":key,"repo":repo,"revision":rev,"kind":bounded(item["kind"],60),"category":bounded(item["category"],400),"title":bounded(item.get("title"),200),"path":bounded(item.get("path"),600),"line":item.get("line"),"url":url,"registered_path":bounded(item.get("registered_path"),600),"section_anchor":bounded(item.get("section_anchor"),300),"state":"indexed","deep_read":False,"published":False}
            rows.append(row);counts[repo]+=1;topics[(repo,row["category"])]+=1
            if url:by_url[url].append(key)
    if raw["indexed"]!=len(rows):raise ValueError("total inventory mismatch")
    for x in rows:
        group=by_url.get(x["url"],[])
        if len(group)>1:x["exact_url_group"]=hashlib.sha256(x["url"].encode()).hexdigest()[:24]
    out.mkdir(parents=True)
    shards=[]
    for start in range(0,len(rows),200):
        name=f"candidates-{start//200+1:03d}.json"
        data=(json.dumps(rows[start:start+200],ensure_ascii=False,indent=1)+"\n").encode()
        (out/name).write_bytes(data);shards.append({"path":name,"count":len(rows[start:start+200]),"sha256":hashlib.sha256(data).hexdigest()})
    index={"schema_version":1,"indexed":len(rows),"exact_url_duplicate_entries":sum(len(x)-1 for x in by_url.values()),"unique_exact_url_adjusted":len(rows)-sum(len(x)-1 for x in by_url.values()),"sources":sources,"categories":[{"repo":r,"category":c,"count":n} for (r,c),n in sorted(topics.items())],"shards":shards,"verified_content":0,"note":"Snapshot of source inventory only; review evidence tracked separately. Exact URL dedup is not semantic dedup."}
    (out/"index.json").write_text(json.dumps(index,ensure_ascii=False,indent=2)+"\n")
    return {k:v for k,v in index.items() if k not in ("sources","categories","shards")}
def main():
    p=argparse.ArgumentParser();p.add_argument("--input",type=Path,required=True);p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    print(json.dumps(build(json.loads(a.input.read_bytes()),a.output),ensure_ascii=False))
if __name__=="__main__":main()
