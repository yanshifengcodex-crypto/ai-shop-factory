"""Inspect an original daily draft and prepare separate user delivery and review files.
No network requests, account access, sharing or publishing.
"""
import csv
import hashlib
import html
import io
import json
import re
from datetime import date
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from xml.etree import ElementTree

REQUIRED = {
    "material/使用指南.md", "material/可打印指南.html",
    "material/空白表格.csv", "material/填写示例.csv",
    "promotion/封面.svg", "promotion/小红书草稿.md", "promotion/X草稿.md",
    "manifest.json"
}

def prepare(pack, output):
    pack, output = Path(pack), Path(output)
    output.mkdir(parents=True, exist_ok=True)
    with ZipFile(pack) as z:
        names = z.namelist()
        if set(names) != REQUIRED or len(names) != len(REQUIRED):
            raise ValueError("unexpected files or duplicate archive entries")
        if any(i.file_size > 200000 for i in z.infolist()):
            raise ValueError("oversized draft entry")
        if z.testzip() is not None:
            raise ValueError("corrupt archive")
        files = {n:z.read(n) for n in names}
    m = json.loads(files["manifest.json"])
    day = date.fromisoformat(m["date"])
    topic = m["topic"]
    if not re.fullmatch(r"[a-z0-9-]{1,80}", topic):
        raise ValueError("invalid topic")
    expected = {n:hashlib.sha256(b).hexdigest() for n,b in files.items() if n!="manifest.json"}
    if expected != m.get("sha256"):
        raise ValueError("source manifest hash mismatch")
    if m.get("state") != "draft-ready-for-review" or m.get("external_posts") != 0 or m.get("cloud_uploads") != 0 or m.get("verified_revenue") is not None:
        raise ValueError("unexpected source state")
    def rows(name):
        return list(csv.reader(io.StringIO(files[name].decode("utf-8-sig"))))
    empty = rows("material/空白表格.csv")
    example = rows("material/填写示例.csv")
    if len(empty)!=1 or len(example)!=2 or empty[0]!=example[0] or len(example[1])!=len(empty[0]) or len(empty[0])<5:
        raise ValueError("invalid table")
    if not any("示例" in v or "DEMO" in v or "虚构" in v for v in example[1]):
        raise ValueError("unlabelled example")
    for row in empty+example:
        if any(v.lstrip().startswith(("=", "+", "-", "@")) or v.startswith(("\t","\r")) for v in row):
            raise ValueError("unsafe CSV cell")
    root=ElementTree.fromstring(files["promotion/封面.svg"])
    if root.tag!="{http://www.w3.org/2000/svg}svg" or root.get("width")!="1080" or root.get("height")!="1440":
        raise ValueError("invalid cover dimensions")
    allowed={"svg","rect","text"}
    for node in root.iter():
        if node.tag.split("}")[-1] not in allowed or any(k.lower().startswith("on") or "href" in k.lower() for k in node.attrib):
            raise ValueError("unexpected SVG element")
    page=files["material/可打印指南.html"].decode()
    if any(s in page.lower() for s in ("<script","<iframe","javascript:","<form","<object","<embed","<link")):
        raise ValueError("unexpected active content")
    guide=files["material/使用指南.md"].decode()
    if len(guide)<200 or "使用限制" not in guide:
        raise ValueError("incomplete guide")
    title=m["title"]
    prefix=f"{day}-{topic}"
    delivery=output/f"{prefix}-delivery-candidate.zip"
    userfiles={n.removeprefix("material/"):b for n,b in files.items() if n.startswith("material/")}
    userfiles["阅读须知.txt"]=("本包为原创整理工具，示例均为虚构，仅供一般记录使用。请阅读指南中的使用限制，按实际情况填写。不要在公开渠道上传含个人信息的已填写表格。\n").encode()
    with ZipFile(delivery,"w",compression=ZIP_DEFLATED) as z:
        for n,b in sorted(userfiles.items()):
            info=ZipInfo(n,date_time=(day.year,day.month,day.day,0,0,0))
            info.compress_type=ZIP_DEFLATED
            z.writestr(info,b)
    promo=output/f"{prefix}-promotion"
    promo.mkdir(exist_ok=True)
    for n,b in files.items():
        if n.startswith("promotion/"):
            (promo/n.removeprefix("promotion/")).write_bytes(b)
    report={
        "date":day.isoformat(),"topic":topic,"title":title,
        "state":"review-required","automated_checks":"passed",
        "delivery_file":delivery.name,
        "delivery_sha256":hashlib.sha256(delivery.read_bytes()).hexdigest(),
        "source_sha256":hashlib.sha256(pack.read_bytes()).hexdigest(),
        "human_review":["原创及授权","事实准确性","实际使用价值","表格与封面视觉检查","平台规则及交付授权"],
        "channels":[
            {"channel":"小红书","state":"draft-only","next":"检查内容及平台允许的交付形式"},
            {"channel":"X","state":"draft-only","next":"检查文案长度、真实性与发布规则"},
            {"channel":"授权网盘","state":"not-uploaded","next":"核对合法推广资格、文件及交付链接"}
        ],
        "external_posts":0,"cloud_uploads":0,"verified_revenue":None
    }
    (output/f"{prefix}-quality.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    return report

if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument("pack")
    p.add_argument("--output",default="review")
    a=p.parse_args()
    print(json.dumps(prepare(a.pack,a.output),ensure_ascii=False,indent=2))
