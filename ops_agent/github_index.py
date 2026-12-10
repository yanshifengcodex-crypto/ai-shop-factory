"""Bounded GitHub index research. Reads public README evidence, never executes repository code."""
import argparse
import base64
import hashlib
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from urllib.parse import quote, unquote, urlsplit, urlunsplit, parse_qsl, urlencode
from urllib.error import HTTPError
from ops_agent.run import get_json
from ops_agent.referrals import signals

ROOT = Path(__file__).resolve().parent
API = "https://api.github.com/repos/"
HEADERS = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")
SHA = re.compile(r"[0-9a-f]{40}")
LINK = re.compile(r"(?<!!)\[([^\]\n]{1,180})\]\(([^\s)<>]{1,1000})\)")
MAX_DOCUMENT = 256 * 1024

def read_json(path):
    if path.stat().st_size > 2 * 1024 * 1024:
        raise ValueError("JSON exceeds 2 MiB")
    return json.loads(path.read_text(encoding="utf-8"))

def sources(config):
    rows = config.get("sources")
    if config.get("schema_version") != 1 or not isinstance(rows, list) or not 1 <= len(rows) <= 30:
        raise ValueError("invalid source registry")
    seen = set()
    for row in rows:
        name = row.get("repo", "")
        if not REPO.fullmatch(name) or name.casefold() in seen or any(x in (".", "..") for x in name.split("/")):
            raise ValueError("invalid or duplicate public repository")
        seen.add(name.casefold())
        sections = row.get("sections", [])
        if not isinstance(sections, list) or len(sections) > 20 or any(not isinstance(x, str) or not x.strip() or len(x) > 100 for x in sections):
            raise ValueError("invalid section filter")
        if not isinstance(row.get("topic"), str) or not 1 <= len(row["topic"]) <= 100 or type(row.get("priority")) is not int:
            raise ValueError("invalid source metadata")
    return sorted(rows, key=lambda x:x["priority"])

def clean_url(raw):
    try:
        u = urlsplit(raw)
        if u.scheme != "https" or not u.hostname or "." not in u.hostname or u.username or u.password or u.port not in (None,443):
            return None
        if u.hostname in ("img.shields.io", "shields.io", "badge.fury.io", "creativecommons.org") or "badge" in u.path.casefold():
            return None
        params = parse_qsl(u.query, keep_blank_values=True, max_num_fields=30)
        if any(re.search(r"token|secret|password|signature|api.?key|credential|auth", k, re.I) for k,_ in params):
            return None
        params = [(k,v) for k,v in params if not k.casefold().startswith(("utm_", "ref", "affiliate"))]
        return urlunsplit(("https",u.netloc,u.path,urlencode(params),""))
    except ValueError:
        return None

def index_target(raw, name, path, revision):
    """Resolve explicit relative Markdown chapters to the exact inspected revision."""
    if raw.startswith("https://"):
        return clean_url(raw)
    try:
        u = urlsplit(raw)
        if u.scheme or u.netloc or u.query or not u.path or u.path.startswith("/"):
            return None
        decoded = unquote(u.path)
        if "\\" in decoded or any(part == ".." for part in decoded.split("/")) or any(ord(c)<32 for c in decoded):
            return None
        relative = PurePosixPath(decoded)
        if relative.suffix.casefold() not in (".md",".markdown"):
            return None
        target = PurePosixPath(path).parent / relative
        return "https://github.com/"+name+"/blob/"+revision+"/"+quote(str(target),safe="/")
    except ValueError:
        return None

def extract(doc, name, path, revision, topic, sections=(), limit=40):
    """Extract section-aware link evidence from Markdown lists/tables, not verified facts."""
    if not 1 <= limit <= 60:
        raise ValueError("item limit must be 1..60")
    out, seen, headings = [], set(), {}
    fenced = None
    comment = False
    for n, line in enumerate(doc.splitlines(), 1):
        stripped = line.strip()
        if comment:
            if "-->" in stripped: comment = False
            continue
        if "<!--" in stripped:
            if "-->" not in stripped: comment = True
            continue
        if stripped.startswith(("~~~", "```")):
            mark = stripped[:3]
            if fenced is None: fenced = mark
            elif fenced == mark: fenced = None
            continue
        if fenced: continue
        heading = re.match(r"^(#{1,6})\s+(.+?)\s*#*\s*$", stripped)
        if heading:
            depth = len(heading[1])
            headings = {k:v for k,v in headings.items() if k < depth}
            headings[depth] = heading[2][:180]
            continue
        section = " / ".join(headings.values())[:300]
        if sections and not any(x.casefold() in section.casefold() for x in sections):
            continue
        if "![ " in stripped or stripped.startswith(("![", "[![", "<img")):
            continue
        for match in LINK.finditer(stripped):
            title = match[1].strip().strip("*`")[:120]
            target = index_target(match[2], name, path, revision)
            if not title or not target or target in seen or target.rstrip("/").casefold() == ("https://github.com/"+name).casefold():
                continue
            seen.add(target)
            referral_hints = signals(match[2], stripped)
            key = hashlib.sha256((name.casefold()+"\n"+target).encode()).hexdigest()[:32]
            # Avoid republishing upstream descriptions. Keep a short internal evidence context.
            context = re.sub(r"!?\[[^\]]*\]\([^)]*\)", "[link]", stripped)
            context = re.sub(r"https?://\S+", "[url]", context)[:300]
            out.append({"id":key,"repo":name,"topic":topic,"section":section,"title":title,"url":target,"source":"https://github.com/"+name+"/blob/"+revision+"/"+quote(path,safe="/")+"#L"+str(n),"line":n,"context":context,"state":"review-required","claims_verified":False,"referral_hints":referral_hints,"referral_status":"needs-program-review" if referral_hints else "not-detected"})
            if len(out)>=limit: return out
    return out

def collect(row, token="", limit=40, request=get_json):
    name = row["repo"]
    def req(suffix, params=None):
        return request(API+name+suffix,params or {},token,HEADERS)
    meta = req("")
    if meta.get("private") is not False or meta.get("archived") or str(meta.get("full_name","")).casefold()!=name.casefold():
        raise ValueError("repository not active public or changed identity")
    branch = meta.get("default_branch")
    if not isinstance(branch,str) or not branch or len(branch)>200:
        raise ValueError("invalid branch")
    commit = req("/commits/"+quote(branch,safe=""))
    revision = commit.get("sha","")
    commit_date = ((commit.get("commit") or {}).get("committer") or {}).get("date")
    if not SHA.fullmatch(revision): raise ValueError("invalid revision")
    readme = req("/readme",{"ref":revision})
    path = readme.get("path","")
    if not isinstance(path,str) or len(path)>250 or not path or any(p in ("",".","..") for p in path.split("/")):
        raise ValueError("invalid README path")
    if readme.get("encoding")!="base64" or not isinstance(readme.get("content"),str):
        raise ValueError("README content unavailable")
    raw = base64.b64decode(readme["content"].replace("\n",""),validate=True)
    if not 0<len(raw)<=MAX_DOCUMENT:
        raise ValueError("README too large or empty")
    document = raw.decode("utf-8")
    entries = extract(document,name,path,revision,row["topic"],row.get("sections",[]),limit)
    return {"repo":name,"topic":row["topic"],"state":"completed","revision":revision,"path":path,"readme_sha256":hashlib.sha256(raw).hexdigest(),"license_hint":(meta.get("license") or {}).get("spdx_id"),"pushed_at":meta.get("pushed_at"),"commit_date":commit_date,"checked_at":datetime.now(timezone.utc).isoformat(),"count":len(entries),"limit_reached":len(entries)==limit,"items":entries}

def snapshot(config, limit=40, max_sources=10, token="", request=get_json):
    if not 1<=max_sources<=10: raise ValueError("source limit must be 1..10")
    rows=[]
    for row in sources(config)[:max_sources]:
        try: rows.append(collect(row,token,limit,request))
        except (OSError,ValueError,KeyError,TypeError) as exc:
            rows.append({"repo":row["repo"],"state":"unavailable","http_status":getattr(exc,"code",None),"items":[]})
    return {"schema_version":1,"generated_at":datetime.now(timezone.utc).isoformat(),"published":False,"review_required":True,"sources":rows,"notice":"README evidence only; no verified revenue, free eligibility or publication clearance. Recheck linked original sources and licenses."}

def compare(old,new):
    previous={x["repo"].casefold():x for x in old["sources"] if x["state"]=="completed"}
    result=[]
    for row in new["sources"]:
        prior=previous.get(row["repo"].casefold())
        if row["state"]!="completed":
            result.append({"repo":row["repo"],"state":"unavailable-no-removal"})
            continue
        old_items={x["id"]:x for x in (prior or {}).get("items",[])}
        items={x["id"]:x for x in row["items"]}
        fields=("title","url","section","context","referral_hints","referral_status")
        result.append({"repo":row["repo"],"state":"unchanged" if prior and prior.get("readme_sha256")==row["readme_sha256"] and old_items.keys()==items.keys() else "review-required","new":[k for k in items if k not in old_items],"changed":[k for k in items if k in old_items and any(items[k].get(f)!=old_items[k].get(f) for f in fields)],"not_seen":[k for k in old_items if k not in items],"note":"not_seen is not deletion or expiry; coverage is bounded"})
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--config",type=Path,default=ROOT/"github_sources.json")
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--previous",type=Path)
    p.add_argument("--limit",type=int,default=40)
    p.add_argument("--max-sources",type=int,default=10)
    a=p.parse_args()
    if not 1<=a.limit<=60: p.error("limit must be 1..60")
    result=snapshot(read_json(a.config),a.limit,a.max_sources,os.environ.get("GH_TOKEN",""))
    if a.previous: result["changes"]=compare(read_json(a.previous),result)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"sources":[{"repo":x["repo"],"state":x["state"],"count":len(x["items"])} for x in result["sources"]],"published":False},ensure_ascii=False))
    return 0 if any(x["state"]=="completed" for x in result["sources"]) else 1

if __name__=="__main__":
    raise SystemExit(main())
