"""Opt-in domestic runner for the official Quark Drive Skill.
Requires an installed and authorized official CLI, reviewed file and explicit directory.
No posting, paid upgrade, automatic retries or sharing outside this isolated receipt store.
"""
import argparse
import hashlib
import json
import os
import re
import secrets
import sqlite3
import subprocess
import time
from pathlib import Path
from urllib.parse import urlsplit

HASH=re.compile(r"[a-f0-9]{64}")
FID=re.compile(r"[A-Za-z0-9_-]{1,128}")

def result(stdout, action):
    if len(stdout)>2_000_000:raise ValueError("oversized provider output")
    rows=[]
    for line in stdout.splitlines():
        try:row=json.loads(line)
        except ValueError:continue
        if isinstance(row,dict) and row.get("type")=="result":rows.append(row)
    if len(rows)!=1 or rows[0].get("action")!=action or rows[0].get("code")!=0 or not isinstance(rows[0].get("data"),dict):
        raise ValueError("provider did not confirm action")
    return rows[0]["data"]

def upload_receipt(data, size):
    fids=data.get("fids")
    if data.get("fileCount")!=1 or data.get("successCount")!=1 or data.get("totalSize")!=size or not isinstance(fids,list) or len(fids)!=1 or not isinstance(fids[0],str) or not FID.fullmatch(fids[0]):
        raise ValueError("upload receipt mismatch")
    return fids[0]

def share_receipt(data):
    url,code=data.get("share_url"),data.get("passcode")
    if not isinstance(url,str) or not isinstance(code,str) or not re.fullmatch(r"[A-Za-z0-9]{4,16}",code):raise ValueError("missing private share receipt")
    u=urlsplit(url)
    if u.scheme!="https" or u.netloc!="pan.quark.cn" or not re.fullmatch(r"/s/[A-Za-z0-9_-]+",u.path) or u.query or u.fragment:raise ValueError("unexpected share URL")
    return url,code

def init(db):
    db.execute("""CREATE TABLE IF NOT EXISTS sf_quark_delivery(
      sha256 TEXT PRIMARY KEY, state TEXT NOT NULL, parent_fid TEXT NOT NULL,
      remote_fid TEXT, share_url TEXT, passcode TEXT, updated INTEGER NOT NULL
    )""")
    db.commit()

def lookup(db, digest):
    db.row_factory=sqlite3.Row
    if not HASH.fullmatch(digest):raise ValueError("invalid hash")
    row=db.execute("SELECT * FROM sf_library WHERE sha256=? AND state='delivery-review-passed' AND stored IS NOT NULL",(digest,)).fetchone()
    if not row or not row["rights_note"]:raise ValueError("file not cleared for delivery")
    return row

def local_file(dbpath,digest,size):
    p=dbpath.parent/"private-materials"/(digest+".pdf")
    if not p.is_file() or p.stat().st_size!=size:raise ValueError("private file absent")
    h=hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):h.update(block)
    if h.hexdigest()!=digest:raise ValueError("private file hash mismatch")
    return p.resolve()

def official_cli(skill,args):
    cli=skill/"scripts"/"quark-drive.cjs"
    if not cli.is_file():raise ValueError("official CLI not installed")
    session=str(int(time.time()))+"-"+secrets.token_hex(3)
    # Scheduled non-conversation action; no private conversation text is sent.
    run=subprocess.run(["node",str(cli),*args,"--session-id",session],cwd=skill,capture_output=True,text=True,timeout=900,check=False)
    if run.returncode!=0:raise ValueError("provider command unsuccessful")
    return result(run.stdout,args[0])

def perform(db,dbpath,digest,parent,skill,mode,execute=False,call=official_cli):
    row=lookup(db,digest)
    p=local_file(dbpath,digest,row["bytes"])
    if not FID.fullmatch(parent) or parent=="0":raise ValueError("explicit dedicated non-root directory FID required")
    init(db)
    previous=db.execute("SELECT * FROM sf_quark_delivery WHERE sha256=?",(digest,)).fetchone()
    if not execute:return {"state":"ready-for-authorized-execution","mode":mode,"bytes":row["bytes"],"external_spend":0}
    if os.environ.get("SHOP_QUARK_UPLOAD")!="1":raise ValueError("authorized upload disabled")
    if mode=="upload":
        if previous:raise ValueError("existing attempt; reconcile it with provider before any retry")
        db.execute("INSERT INTO sf_quark_delivery VALUES(?,?,?,NULL,NULL,NULL,?)",(digest,"upload-attempted",parent,int(time.time())));db.commit()
        try:
            data=call(skill,["upload",str(p),"--parent-fid",parent])
            fid=upload_receipt(data,row["bytes"])
        except Exception:
            db.execute("UPDATE sf_quark_delivery SET state='upload-unknown',updated=? WHERE sha256=?",(int(time.time()),digest));db.commit();raise
        db.execute("UPDATE sf_quark_delivery SET state='upload-receipt',remote_fid=?,updated=? WHERE sha256=?",(fid,int(time.time()),digest));db.commit()
        return {"state":"upload-receipt","bytes":row["bytes"],"readback_verified":False}
    if mode=="share":
        if os.environ.get("SHOP_QUARK_SHARE")!="1":raise ValueError("private sharing disabled")
        if not previous or previous["state"]!="upload-receipt" or previous["parent_fid"]!=parent or not FID.fullmatch(previous["remote_fid"] or ""):raise ValueError("confirmed upload receipt required")
        # A separate explicit operation. Private 7-day link; never public or permanent by default.
        changed=db.execute("UPDATE sf_quark_delivery SET state='share-attempted',updated=? WHERE sha256=? AND state='upload-receipt'",(int(time.time()),digest)).rowcount;db.commit()
        if changed!=1:raise ValueError("share already attempted")
        try:
            data=call(skill,["share",previous["remote_fid"],"--url-type","2","--expired-type","3"])
            url,code=share_receipt(data)
        except Exception:
            db.execute("UPDATE sf_quark_delivery SET state='share-unknown',updated=? WHERE sha256=?",(int(time.time()),digest));db.commit();raise
        db.execute("UPDATE sf_quark_delivery SET state='private-share-receipt',share_url=?,passcode=?,updated=? WHERE sha256=?",(url,code,int(time.time()),digest));db.commit()
        return {"state":"private-share-receipt","readback_verified":False,"expiry_days":7}
    raise ValueError("unknown mode")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("mode",choices=["upload","share"]);p.add_argument("--db",required=True);p.add_argument("--sha256",required=True);p.add_argument("--parent-fid",required=True);p.add_argument("--skill-dir",required=True);p.add_argument("--execute",action="store_true")
    a=p.parse_args();path=Path(a.db).resolve()
    if not path.is_file():raise SystemExit("private database missing")
    with sqlite3.connect(path) as db:
        print(json.dumps(perform(db,path,a.sha256,a.parent_fid,Path(a.skill_dir).resolve(),a.mode,a.execute)))
