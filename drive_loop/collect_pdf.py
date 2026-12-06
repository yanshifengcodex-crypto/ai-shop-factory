"""Bounded collection of reviewed publisher PDF sources, for internal file-level review.
A successful download is not commercial clearance or publication.
"""
import argparse
import datetime as dt
import hashlib
import json
import re
import subprocess
import urllib.request
import urllib.error
from urllib.parse import urlsplit
from pathlib import Path

SOURCES = [
    {"id":"business-technical-math","title":"Business/Technical Mathematics",
     "authors":"Izabela Mazur and Kim Moshenko; edited by Harper Friedman",
     "source":"https://pressbooks.bccampus.ca/mycopy/",
     "download":"https://pressbooks.bccampus.ca/mycopy/open/download?type=pdf",
     "hosts":["pressbooks.bccampus.ca"],
     "license":"CC BY 4.0, except where otherwise noted",
     "license_url":"https://creativecommons.org/licenses/by/4.0/",
     "review_basis":"Publisher explicitly permits copying and redistribution of the book with attribution; inspect embedded exceptions before any commercial distribution.",
     "category":"university-courses",
     "relevance":"English business mathematics, algebra, statistics and financial mathematics; not Chinese postgraduate examination-specific."},
]
MAX_BYTES=40*1024*1024

def allowed(url, hosts):
    u=urlsplit(url)
    return u.scheme=="https" and u.hostname in hosts and not u.username and not u.password and u.port in (None,443)

class PublisherRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self,hosts):
        self.hosts=hosts
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not allowed(newurl,self.hosts):
            raise ValueError("publisher redirect outside allowed origin")
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def fetch_pdf(source):
    url=source["download"]
    if not allowed(url,source["hosts"]):
        raise ValueError("unapproved origin")
    req=urllib.request.Request(url,headers={"Accept":"application/pdf","User-Agent":"AI-Shop-Factory-public-resource-review/1.0"})
    with urllib.request.build_opener(PublisherRedirect(source["hosts"])).open(req,timeout=30) as r:
        if not allowed(r.geturl(),source["hosts"]):
            raise ValueError("unapproved final origin")
        if r.headers.get_content_type() not in ("application/pdf","application/octet-stream"):
            raise ValueError("unexpected content type")
        data=r.read(MAX_BYTES+1)
    return data

def validate_pdf(data):
    if not isinstance(data,bytes) or not 1024<=len(data)<=MAX_BYTES or not data.startswith(b"%PDF-") or b"%%EOF" not in data[-2048:]:
        raise ValueError("invalid PDF bytes")

def inspect(path):
    # Actual parser and first-page renderer, no document modification.
    p=subprocess.run(["pdfinfo",str(path)],capture_output=True,text=True,timeout=20,check=True)
    count=re.search(r"^Pages:\s+(\d+)",p.stdout,re.M)
    if not count or int(count.group(1))<1:
        raise ValueError("no readable pages")
    if re.search(r"^Encrypted:\s+yes",p.stdout,re.M):
        raise ValueError("encrypted PDF")
    preview=path.with_suffix("")
    subprocess.run(["pdftoppm","-f","1","-l","1","-scale-to","900","-png","-singlefile",str(path),str(preview)],capture_output=True,timeout=30,check=True)
    image=preview.with_suffix(".png")
    if not image.is_file() or image.stat().st_size<100:
        raise ValueError("first-page render missing")
    return int(count.group(1))

def collect(day,out,fetch=fetch_pdf,check=inspect):
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    rows=[]
    for source in SOURCES:
        row={**source,"date":day.isoformat(),"state":"download-blocked","commercial_clearance":False,
             "external_posts":0,"cloud_uploads":0,"verified_revenue":None}
        path=out/(source["id"]+".pdf")
        # Never overwrite a previously collected file; CI uses a fresh review directory.
        try:
            if path.exists():
                raise FileExistsError("review file already exists")
            data=fetch(source)
            validate_pdf(data)
            path.write_bytes(data)
            try:
                pages=check(path)
            except Exception:
                path.unlink(missing_ok=True)
                path.with_suffix(".png").unlink(missing_ok=True)
                raise
            row.update(state="downloaded-review-required",file=path.name,bytes=len(data),
                       sha256=hashlib.sha256(data).hexdigest(),pages=pages)
            (out/(source["id"]+"-attribution.txt")).write_text(
                source["title"]+"\nAuthors: "+source["authors"]+"\nOriginal: "+source["source"]+"\nLicense: "+source["license"]+"\n"+source["license_url"]+"\nUnmodified original; free at publisher. Internal review only, not approved for resale.\n",encoding="utf-8")
        except urllib.error.HTTPError as exc:
            row["error"]="http-"+str(exc.code)
        except (OSError,ValueError,subprocess.SubprocessError) as exc:
            row["error"]=type(exc).__name__
        rows.append(row)
        print("Collection:",row["id"],row["state"],"pages",row.get("pages"),"bytes",row.get("bytes"),"error",row.get("error"))
    result={"date":day.isoformat(),"materials":rows,"review_required":True,"published":False}
    (out/"collection.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    return result

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--date",type=dt.date.fromisoformat,required=True)
    p.add_argument("--output",required=True)
    a=p.parse_args()
    collect(a.date,a.output)
