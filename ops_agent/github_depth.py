"""Bounded, profile-driven source inventory, not a content publication engine."""
import argparse,base64,hashlib,json,os,re
from pathlib import Path
from urllib.parse import quote
from ops_agent.github_index import API,HEADERS,REPO,SHA,index_target,clean_url,read_json,sources
from ops_agent.run import get_json

CAP=2000
SKIP={"contents","table of contents","languages","license","related","贡献方式","贡献方法"}
def candidate(repo,kind,key,category,**extra):
    return dict(id=hashlib.sha256((repo.casefold()+"\n"+kind+"\n"+key).encode()).hexdigest()[:32],repo=repo,kind=kind,category=category,state="indexed",claims_verified=False,**extra)

def list_items(doc,repo,path,sha):
    rows=[];headings={};fence=None;comment=False
    for n,line in enumerate(doc.splitlines(),1):
        s=line.strip()
        if comment:
            if "-->" in s:comment=False
            continue
        if "<!--" in s:
            comment="-->" not in s;continue
        if s.startswith(("```","~~~")):
            mark=s[:3];fence=None if fence==mark else mark if fence is None else fence;continue
        if fence:continue
        h=re.match(r"^(#{1,6})\s+(.+)",s)
        if h:
            k=len(h[1]);headings={i:v for i,v in headings.items() if i<k};headings[k]=h[2];continue
        if not headings or any(v.casefold() in SKIP for v in headings.values()):continue
        category=" / ".join(v for k,v in headings.items() if k>=2) or next(iter(headings.values()))
        m=re.match(r"^(?:[-*+]|\d+\.)\s+(.+)",s)
        if not m and not re.match(r"^[^\w\s]+\s+\[",s):continue
        body=m[1] if m else s
        link=re.search(r"(?<!!)\[([^\]\n]+)\]\(([^\s)<>]+)\)",body)
        target=index_target(link[2],repo,path,sha) if link else None
        if target and target.rstrip("/").casefold()!=("https://github.com/"+repo).casefold():
            rows.append(candidate(repo,"index-link",target,category,title=link[1][:180],url=target,path=path,line=n))
        elif not link:
            b=re.match(r"^\*\*(.+?)\*\*\s*[:：]",body)
            if b:rows.append(candidate(repo,"idea",category+"\n"+b[1],category,title=b[1][:180],path=path,line=n))
    return rows

def collect_depth(row,token="",request=get_json):
    repo=row["repo"]
    if not REPO.fullmatch(repo):raise ValueError("invalid repository")
    def req(suffix,params=None):return request(API+repo+suffix,params or {},token,HEADERS)
    meta=req("")
    if meta.get("private") is not False or meta.get("archived") or str(meta.get("full_name","")).casefold()!=repo.casefold():raise ValueError("invalid public repository")
    rev=req("/commits/"+quote(meta["default_branch"],safe=""))["sha"]
    if not SHA.fullmatch(rev):raise ValueError("invalid revision")
    def doc(suffix):
        f=req(suffix,{"ref":rev})
        if f.get("encoding")!="base64":raise ValueError("missing file")
        b=base64.b64decode(f["content"],validate=False)
        if not 0<len(b)<=512*1024:raise ValueError("document bound")
        return f["path"],b.decode()
    path,readme=doc("/readme")
    profile=row.get("depth_profile",{})
    rows=list_items(readme,repo,path,rev);coverage={"readme":True,"tree":False,"manifests":[],"partial":[]}
    prefixes=profile.get("chapter_dirs",[])
    if prefixes:
        tree=req("/git/trees/"+rev,{"recursive":"1"})
        if tree.get("truncated"):coverage["partial"].append("tree-truncated")
        else:coverage["tree"]=True
        for x in tree.get("tree",[]):
            p=x.get("path","")
            if x.get("type")!="blob" or not any(p.startswith(z+"/") for z in prefixes) or not re.search(r"\.md$",p,re.I) or p.lower().endswith("/readme.md"):continue
            rows.append(candidate(repo,"chapter",p,p.rsplit("/",1)[0],path=p,title=None,url="https://github.com/"+repo+"/blob/"+rev+"/"+quote(p,safe="/")))
    for p in profile.get("node_manifests",[]):
        try:
            _,s=doc("/contents/"+quote(p,safe="/"));nodes=json.loads(s)["n8n"]["nodes"]
            if not isinstance(nodes,list) or not all(isinstance(x,str) for x in nodes):raise ValueError("invalid node manifest")
            coverage["manifests"].append(p)
            for n in nodes:
                parts=n.split("/")
                cat=("AI / "+parts[2]) if "langchain" in p and len(parts)>3 else "core / "+("trigger-named" if n.lower().endswith("trigger.node.js") else "other")
                rows.append(candidate(repo,"registered-node",p+"\n"+n,cat,path=p,title=parts[-1].replace(".node.js",""),registered_path=n))
        except (OSError,ValueError,KeyError,TypeError):coverage["partial"].append(p)
    # Prefer chapter identity over an equivalent README link. Do not infer semantic equivalence.
    unique={}
    for x in rows:
        key=x.get("url") or x["id"]
        if key not in unique or x["kind"]=="chapter":unique[key]=x
    entries=list(unique.values());total=len(entries)
    if total>CAP:coverage["partial"].append("candidate-cap")
    entries=entries[:CAP]
    cats={}
    for x in entries:
        cats[x["category"]]=cats.get(x["category"],0)+1
    return {"repo":repo,"revision":rev,"coverage":coverage,"state":"partial" if coverage["partial"] else "indexed","raw_candidates":len(rows),"unique_before_cap":total,"count":len(entries),"categories":cats,"items":entries,"deep_read_count":0,"published":False}

def snapshot(config,token="",request=get_json):
    out=[]
    for row in sources(config)[:10]:
        try:out.append(collect_depth(row,token,request))
        except (OSError,ValueError,KeyError,TypeError) as exc:out.append({"repo":row["repo"],"state":"unavailable","error_type":type(exc).__name__,"items":[]})
    return {"schema_version":1,"sources":out,"indexed":sum(len(x["items"]) for x in out),"published":False,"notice":"Inventory only; deep reading, evidence, rights and editorial review remain necessary."}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--config",type=Path,default=Path(__file__).with_name("github_sources.json"));p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    result=snapshot(read_json(a.config),os.environ.get("GH_TOKEN",""))
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(result,ensure_ascii=False)+"\n")
    print(json.dumps({"indexed":result["indexed"],"sources":[{k:v for k,v in x.items() if k!="items"} for x in result["sources"]]},ensure_ascii=False))
    return int(not any(x["state"] in ("indexed","partial") for x in result["sources"]))
if __name__=="__main__":raise SystemExit(main())
