"""Optional import-only sync. Never grants publication, sharing or payment rights."""
import argparse
import hashlib
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise ValueError("unexpected redirect")

def destination(raw):
    u=urllib.parse.urlsplit(raw)
    if u.scheme!="https" or not u.hostname or u.username or u.password or u.path not in ("","/") or u.query or u.fragment or u.port not in (None,443):
        raise ValueError("SHOP_SYNC_ORIGIN must be an HTTPS origin")
    return "https://"+u.netloc

def post(origin, token, endpoint, data, binary=False, response_json=False):
    payload=data if binary else json.dumps(data,ensure_ascii=False).encode()
    if not binary and len(payload)>32768:
        raise ValueError("research JSON too large")
    req=urllib.request.Request(origin+endpoint,data=payload,method="PUT" if binary else "POST",headers={"Authorization":"Bearer "+token,"Content-Type":"application/pdf" if binary else "application/json"})
    try:
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=90) as r:
            if response_json:
                raw=r.read(32769)
                if len(raw)>32768: raise ValueError("response too large")
                return json.loads(raw)
            return r.status
    except urllib.error.HTTPError as e:
        # 409 for editorial duplicate only; no secret, response body or full URL in logs.
        if endpoint=="/api/research/editorial" and e.code==409:
            return 409
        raise RuntimeError("sync rejected: HTTP "+str(e.code)) from None

def sources(state):
    out=[];seen=set()
    def add(title,url,kind):
        if not isinstance(title,str) or not title.strip() or not isinstance(url,str) or not url.startswith("https://") or url in seen or len(url)>500:
            return
        seen.add(url);out.append({"title":title.strip()[:120],"url":url,"kind":kind})
    for x in (state.get("demand_research") or {}).get("sources",[]):
        add(x.get("title"),x.get("url"),"tutorial")
    for x in (state.get("demand_research") or {}).get("textbook_candidates",[]):
        add(x.get("title"),x.get("url"),"tutorial")
    for x in state.get("sources",[]):
        add(x.get("name"),x.get("url"),"ai")
    return out[:20]

def sync_daily(origin,token,root,send=post):
    state=json.loads((root/"state.json").read_text(encoding="utf-8"))
    editorial=json.loads((root/"editorial-review.json").read_text(encoding="utf-8"))
    print("Source import HTTP",send(origin,token,"/api/research/sources",{"sources":sources(state)}))
    if editorial.get("state")=="review-required" and editorial.get("published") is False:
        print("Editorial import HTTP",send(origin,token,"/api/research/editorial",editorial))
    else:
        print("No supported editorial candidate to import")

def sync_collection(origin,token,root,send=post):
    manifest=json.loads((root/"collection.json").read_text(encoding="utf-8"))
    print("Collection manifest HTTP",send(origin,token,"/api/research/collection",manifest))
    for row in manifest["materials"]:
        if row.get("state")!="downloaded-review-required":
            continue
        name=row["file"]
        if Path(name).name!=name or not name.endswith(".pdf"):
            raise ValueError("invalid PDF path")
        path=root/name
        if path.stat().st_size!=row["bytes"] or path.stat().st_size>40*1024*1024:
            raise ValueError("invalid PDF size")
        data=path.read_bytes()
        digest=hashlib.sha256(data).hexdigest()
        if digest!=row["sha256"]:
            raise ValueError("invalid PDF hash")
        print("Private file sync HTTP",send(origin,token,"/api/research/file/"+digest,data,True))

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("mode",choices=["daily","collection","feedback"]);p.add_argument("--root",required=True)
    a=p.parse_args()
    origin=os.environ.get("SHOP_SYNC_ORIGIN","");token=os.environ.get("SHOP_RESEARCH_TOKEN","")
    if not origin or not token:
        print("Research sync blocked: origin or scoped secret not configured; local artifacts retained.")
    elif not 32<=len(token)<=256:
        raise SystemExit("Invalid scoped research secret length")
    else:
        if a.mode=="feedback":
            root=Path(a.root);root.mkdir(parents=True,exist_ok=True)
            feedback=post(destination(origin),token,"/api/research/feedback",{},response_json=True)
            (root/"feedback.json").write_text(json.dumps(feedback,ensure_ascii=False,indent=2),encoding="utf-8")
            print("Aggregate feedback retrieved; no personal identifiers.")
        else:
            (sync_daily if a.mode=="daily" else sync_collection)(destination(origin),token,Path(a.root))
