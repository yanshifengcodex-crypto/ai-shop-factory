"""Build a deterministic, review-only ZIP of explicitly inventoried resource files.

No networking, arbitrary directory collection, third-party code execution, or share creation.
The manifest's licence fields are evidence, not an automatic legal or security approval.
"""
import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

MAX_BYTES = 40 * 1024 * 1024
MAX_FILES = 80
FORMATS = {".md", ".txt", ".csv", ".json", ".yaml", ".yml", ".py", ".js", ".ts",
           ".html", ".css", ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mp3",
           ".wav", ".srt", ".svg", ".ipynb", ".xlsx", ".docx", ".pptx"}
SPECIAL = {"LICENSE", "NOTICE", "COPYING"}

def sha256(data):
    return hashlib.sha256(data).hexdigest()

def git_blob(data):
    return hashlib.sha1(("blob %d\0" % len(data)).encode() + data).hexdigest()

def safe_relative(name):
    if not isinstance(name, str) or not 1 <= len(name) <= 200 or "\\" in name or any(ord(c)<32 or ord(c)==127 for c in name):
        raise ValueError("invalid file name")
    p = PurePosixPath(name)
    if p.is_absolute() or str(p) != name or any(x in (".", "..") or x.startswith(".") or ":" in x for x in p.parts):
        raise ValueError("invalid relative path")
    if p.name.upper() not in SPECIAL and p.suffix.lower() not in FORMATS:
        raise ValueError("file format not supported for review packaging")
    if p.name.casefold() in {"manifest.json", "bundle.json"}:
        raise ValueError("reserved manifest name")
    return p

def read_local(root, name):
    p = safe_relative(name)
    current = root
    for part in p.parts:
        current = current / part
        if current.is_symlink():
            raise ValueError("symlink not allowed")
    if not current.is_file() or current.stat().st_size > MAX_BYTES:
        raise ValueError("missing or oversized file")
    with current.open("rb") as handle:
        data = handle.read(MAX_BYTES+1)
    if not data or len(data)>MAX_BYTES:
        raise ValueError("empty or oversized file")
    return data

def build(manifest_path, output):
    manifest_path, output = Path(manifest_path), Path(output)
    if manifest_path.is_symlink() or manifest_path.stat().st_size > 64*1024:
        raise ValueError("invalid manifest")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if (manifest.get("schema_version") != 1 or manifest.get("state") != "review-required"
            or manifest.get("published") is not False or not re.fullmatch(r"[a-z0-9][a-z0-9-]{2,79}", manifest.get("id",""))
            or not isinstance(manifest.get("title"),str) or not manifest["title"].strip()
            or not isinstance(manifest.get("limitations"),str) or not manifest["limitations"].strip()):
        raise ValueError("invalid review manifest")
    entries=manifest.get("files")
    if not isinstance(entries,list) or not 1<=len(entries)<=MAX_FILES:
        raise ValueError("invalid file count")
    contents, names, rows = {}, set(), []
    size = 0
    for item in entries:
        name = str(safe_relative(item["path"]))
        if name.casefold() in names:
            raise ValueError("duplicate file")
        names.add(name.casefold())
        origin, license = item.get("origin"), item.get("license")
        if not isinstance(license,str) or not license.strip() or len(license)>300:
            raise ValueError("missing license evidence")
        if origin != "SideDo original":
            u=urlsplit(origin or "")
            if u.scheme!="https" or not u.hostname or u.username or u.password or u.query or u.fragment or u.port not in (None,443):
                raise ValueError("invalid origin")
            if not item.get("license_path"):
                raise ValueError("third-party license file required")
        data=read_local(manifest_path.parent,name)
        if git_blob(data)!=item.get("git_blob"):
            raise ValueError("file differs from pinned manifest: "+name)
        size+=len(data)
        if size>MAX_BYTES:
            raise ValueError("bundle exceeds size limit")
        contents[name]=data
        rows.append({**{k:item[k] for k in ("path","origin","license","git_blob")},**({"license_path":item["license_path"]} if item.get("license_path") else {}),"bytes":len(data),"sha256":sha256(data)})
    for row in rows:
        if row.get("license_path") and row["license_path"] not in contents:
            raise ValueError("missing included license")
    record={k:manifest[k] for k in ("schema_version","id","title","limitations")}
    record.update(state="review-required",published=False,files=sorted(rows,key=lambda x:x["path"]))
    contents["manifest.json"]=(json.dumps(record,ensure_ascii=False,indent=2,sort_keys=True)+"\n").encode()
    if output.exists() or output.is_symlink() or output.suffix.lower()!=".zip":
        raise ValueError("use a new ZIP output path")
    output.parent.mkdir(parents=True,exist_ok=True)
    try:
        with zipfile.ZipFile(output,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
            for name,data in sorted(contents.items()):
                info=zipfile.ZipInfo(name,date_time=(2020,1,1,0,0,0))
                info.compress_type=zipfile.ZIP_DEFLATED
                info.create_system=3
                info.external_attr=(stat.S_IFREG|0o644)<<16
                archive.writestr(info,data)
        if output.stat().st_size>MAX_BYTES:
            raise ValueError("compressed package exceeds limit")
        with zipfile.ZipFile(output) as archive:
            if archive.testzip() is not None or sorted(archive.namelist())!=sorted(contents) or any(archive.read(name)!=data for name,data in contents.items()):
                raise ValueError("archive readback mismatch")
    except Exception:
        output.unlink(missing_ok=True)
        raise
    return {"state":"archive-readback-passed-review-required","id":manifest["id"],"file":output.name,"files":len(rows),"bytes":output.stat().st_size,"sha256":sha256(output.read_bytes()),"published":False,"drive_uploaded":False,"share_url":None,"rights_approved":False}

def verify_download(path, expected):
    path=Path(path)
    if not re.fullmatch(r"[a-f0-9]{64}",expected) or path.is_symlink() or not path.is_file() or not 0<path.stat().st_size<=MAX_BYTES:
        raise ValueError("invalid download or digest")
    if sha256(path.read_bytes())!=expected:
        raise ValueError("download hash mismatch")
    return {"state":"download-bytes-match","sha256":expected,"bytes":path.stat().st_size}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    b=sub.add_parser("build");b.add_argument("--manifest",required=True);b.add_argument("--output",required=True)
    v=sub.add_parser("verify");v.add_argument("--file",required=True);v.add_argument("--sha256",required=True)
    a=p.parse_args()
    print(json.dumps(build(a.manifest,a.output) if a.command=="build" else verify_download(a.file,a.sha256),ensure_ascii=False))

if __name__=="__main__":
    main()
