"""Opt-in Quark original-kit delivery. Run on an authorized persistent machine.
No passwords, auth codes, private links, or provider stdout in GitHub/logs.
The first external readback is an explicit downloaded-file check; never infer bytes from metadata.
"""
import argparse,hashlib,json,os,re,secrets,sqlite3,subprocess,time
from pathlib import Path
from ops_agent.independent_review import validate_review
from ops_agent.review_release import playwright_http
from drive_loop.quark_delivery import result,upload_receipt
from ops_agent.bundle import verify_download

UUID=re.compile(r"[a-f0-9-]{36}")
FID=re.compile(r"[A-Za-z0-9_|-]{1,256}")
ROOT=Path(__file__).resolve().parents[1]

def prepare(manifest,review,gid,folder,fetch=playwright_http):
    raw=Path(manifest).read_bytes()
    assessment=json.loads(Path(review).read_bytes())
    validate_review(raw,assessment,"material")
    items=json.loads(raw)["materials"]
    found=[(i,m) for i,m in enumerate(items) if m["id"]==gid and m["kind"]=="original-kit"]
    if not UUID.fullmatch(gid) or len(found)!=1:raise ValueError("original kit required")
    i,m=found[0]
    if not any(x["kind"]=="material" and x["index"]==i and x["decision"]=="recommend-approve" for x in assessment["items"]):raise ValueError("review approval required")
    payload=fetch("/api/materials/detail/"+gid)
    if payload!={"id":gid,"version":1,"kit":m["kit"]}:raise ValueError("public reviewed content mismatch")
    folder=Path(folder);folder.mkdir(mode=0o700,parents=True,exist_ok=True)
    name="sidedo-"+gid+"-v1.zip"
    out=folder/name
    if out.exists():raise ValueError("use a new preparation directory")
    inp=folder/"published-kit.json"
    with inp.open("x",encoding="utf-8") as f:json.dump(payload,f,ensure_ascii=False)
    subprocess.run(["node",str(ROOT/"drive_loop/prepare_kit.mjs"),str(inp),str(out)],check=True)
    data=out.read_bytes()
    receipt={"id":gid,"version":1,"filename":name,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest(),"state":"public-kit-prepared","rights_scope":"original-kit-only","external_drive":False}
    with (folder/"prepared.json").open("x",encoding="utf-8") as f:json.dump(receipt,f,ensure_ascii=False)
    return receipt

def cli(skill,args):
    entry=Path(skill).resolve()/"scripts/quark-drive.cjs"
    if not entry.is_file():raise ValueError("install and authorize official Skill on this machine")
    cmd=["node",str(entry),*args,"--session-id",str(int(time.time()))+"-"+secrets.token_hex(3)]
    run=subprocess.run(cmd,capture_output=True,text=True,timeout=900)
    if run.returncode:raise ValueError("provider command failed; reconcile before retry")
    return result(run.stdout,args[0])

def authorization_status(skill, call=cli):
    """Expose only the outcome of the official read-only account probe."""
    if not (Path(skill) / "scripts/quark-drive.cjs").is_file():
        return {"state": "missing-official-cli"}
    try:
        call(skill, ["get-user-info"])
    except (ValueError, OSError, subprocess.TimeoutExpired):
        return {"state": "authorization-unverified"}
    return {"state": "authorized", "directory_access_verified": False}


def delivery_status(folder, now=None):
    """Read the local checkpoint without returning share URLs or provider identifiers."""
    folder = Path(folder).resolve()
    if folder == ROOT or ROOT in folder.parents:
        raise ValueError("private state must be outside repository")
    prepared = folder / "prepared.json"
    if not prepared.is_file():
        return {"state": "not-prepared"}
    kit = json.loads(prepared.read_bytes())
    dbpath = folder / "private-quark.sqlite"
    if not dbpath.is_file():
        return {"state": "public-kit-prepared"}
    with sqlite3.connect(dbpath.as_uri() + "?mode=ro", uri=True) as db:
        row = db.execute("SELECT sha,state,valid_until FROM delivery WHERE id=?", (kit["id"],)).fetchone()
    if row is None:
        return {"state": "public-kit-prepared"}
    digest, state, valid_until = row
    if digest != kit["sha256"]:
        raise ValueError("receipt identity mismatch")
    if valid_until is not None and valid_until <= (time.time() if now is None else now):
        return {"state": "share-verification-expired"}
    return {"state": state, "needs_reconciliation": state in ("upload-attempted", "share-attempted")}


def execute(folder,skill,parent,stage,download=None,call=cli):
    folder=Path(folder).resolve();p=json.loads((folder/"prepared.json").read_text())
    if not UUID.fullmatch(p["id"]) or p["version"]!=1 or p["filename"]!="sidedo-"+p["id"]+"-v1.zip" or p["rights_scope"]!="original-kit-only":raise ValueError("invalid prepared kit")
    archive=folder/p["filename"]
    if verify_download(archive,p["sha256"])["bytes"]!=p["bytes"]:raise ValueError("prepared size mismatch")
    if not FID.fullmatch(parent) or parent=="0":raise ValueError("dedicated authorized directory required")
    # This DB must live outside the repository and have restrictive permissions.
    if folder==ROOT or ROOT in folder.parents:raise ValueError("private state must be outside repository")
    if os.environ.get("SHOP_QUARK_UPLOAD")!="1":raise ValueError("explicit upload permission required")
    dbpath=folder/"private-quark.sqlite"
    fd=os.open(dbpath,os.O_CREAT|os.O_RDWR,0o600);os.close(fd);os.chmod(dbpath,0o600)
    with sqlite3.connect(dbpath) as db:
        db.row_factory=sqlite3.Row
        db.execute("CREATE TABLE IF NOT EXISTS delivery(id TEXT PRIMARY KEY,sha TEXT,parent TEXT,state TEXT,fid TEXT,url TEXT,code TEXT,valid_until INTEGER)")
        old=db.execute("SELECT * FROM delivery WHERE id=?",(p["id"],)).fetchone()
        if old and (old["sha"]!=p["sha256"] or old["parent"]!=parent):raise ValueError("receipt identity mismatch")
        if stage=="upload":
            if old:raise ValueError("existing attempt; reconcile, do not reupload")
            db.execute("INSERT INTO delivery VALUES(?,?,?,'upload-attempted',NULL,NULL,NULL,NULL)",(p["id"],p["sha256"],parent));db.commit()
            fid=upload_receipt(call(skill,["upload",str(archive),"--parent-fid",parent]),p["bytes"])
            db.execute("UPDATE delivery SET state='uploaded',fid=? WHERE id=?",(fid,p["id"]));db.commit()
            return {"state":"uploaded","readback_verified":False}
        if stage=="verify":
            if not old or old["state"]!="uploaded" or not download or Path(download).resolve()==archive:raise ValueError("independent downloaded file required")
            if verify_download(download,p["sha256"])["bytes"]!=p["bytes"]:raise ValueError("readback mismatch")
            db.execute("UPDATE delivery SET state='readback-verified' WHERE id=?",(p["id"],));db.commit()
            return {"state":"readback-verified","sha256":p["sha256"],"bytes":p["bytes"]}
        if stage=="share":
            if os.environ.get("SHOP_QUARK_SHARE")!="1" or not old or old["state"]!="readback-verified":raise ValueError("separate share permission and readback required")
            db.execute("UPDATE delivery SET state='share-attempted' WHERE id=?",(p["id"],));db.commit()
            d=call(skill,["share",old["fid"],"--url-type","1","--expired-type","3"])
            url=d.get("share_url","")
            if not re.fullmatch(r"https://pan\.quark\.cn/s/[A-Za-z0-9_-]{4,128}",url):raise ValueError("unexpected provider share URL")
            # Keep URL private until the provider share detail has been checked.
            db.execute("UPDATE delivery SET state='share-created',url=?,code='',valid_until=? WHERE id=?",(url,int(time.time())+6*86400,p["id"]));db.commit()
            return {"state":"share-created","share_verified":False}
        if stage=="check-share":
            if not old or old["state"]!="share-created":raise ValueError("share receipt required")
            d=call(skill,["share-detail","--url",old["url"]])
            rows=d.get("files",[])
            if len(rows)!=1 or rows[0].get("filename")!=p["filename"] or rows[0].get("size")!=p["bytes"]:raise ValueError("share listing mismatch")
            db.execute("UPDATE delivery SET state='share-verified' WHERE id=?",(p["id"],));db.commit()
            return {"state":"share-verified","sha256":p["sha256"],"bytes":p["bytes"],"production_bound":False,"attribution_verified":False}
        raise ValueError("unknown stage")

def main():
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest="command",required=True)
    a=sub.add_parser("prepare");a.add_argument("--manifest",required=True);a.add_argument("--review",required=True);a.add_argument("--id",required=True);a.add_argument("--folder",required=True)
    a=sub.add_parser("auth-status");a.add_argument("--skill-dir",required=True)
    a=sub.add_parser("delivery-status");a.add_argument("--folder",required=True)
    for name in ("upload","verify","share","check-share"):
        a=sub.add_parser(name);a.add_argument("--folder",required=True);a.add_argument("--skill-dir",required=True);a.add_argument("--parent-fid",required=True)
        if name=="verify":a.add_argument("--download",required=True)
    a=p.parse_args()
    if a.command == "auth-status":
        receipt = authorization_status(a.skill_dir)
    elif a.command == "delivery-status":
        receipt = delivery_status(a.folder)
    elif a.command == "prepare":
        receipt = prepare(a.manifest, a.review, a.id, a.folder)
    else:
        receipt = execute(a.folder, a.skill_dir, a.parent_fid, a.command, getattr(a, "download", None))
    print(json.dumps(receipt, ensure_ascii=False))
if __name__=="__main__":main()
