"""Daily original material pack, offline, no external calls or publishing."""
import argparse
import csv
import hashlib
import html
import io
import json
import re
from datetime import date, datetime
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
START = date(2026, 12, 6)

def topic_for(day, topics):
    offset = (day - START).days
    return topics[offset] if 0 <= offset < len(topics) else None

def validate(t):
    if not re.fullmatch(r"[a-z0-9-]+", t["id"]):
        raise ValueError("invalid id")
    for key in ("title", "audience", "problem", "goal", "limit"):
        if not isinstance(t[key], str) or not t[key].strip():
            raise ValueError("empty field")
    fields, example, steps = t["fields"], t["example"], t["steps"]
    if len(fields) < 5 or len(fields) != len(set(fields)) or len(fields) != len(example):
        raise ValueError("invalid table")
    if len(steps) < 6 or len(set(x[0] for x in steps)) != len(steps):
        raise ValueError("invalid steps")
    if any(len(x) != 2 or len(x[1]) < 12 for x in steps):
        raise ValueError("insufficient action guidance")
    if not any("示例" in s or "DEMO" in s or "虚构" in s for s in example):
        raise ValueError("example must be labelled")
    return t

def csv_bytes(rows):
    out = io.StringIO(newline="")
    def cell(v):
        s = str(v)
        return "'" + s if s.lstrip().startswith(("=", "+", "-", "@")) or s.startswith(("\t", "\r")) else s
    csv.writer(out).writerows([[cell(v) for v in row] for row in rows])
    return out.getvalue().encode("utf-8-sig")

def contents(t, day):
    validate(t)
    title = t["title"]
    guide = f"# {title}\n\n适用对象：{t['audience']}\n\n实际问题：{t['problem']}\n\n目标：{t['goal']}\n\n"
    guide += "\n".join(f"## {i}. {h}\n\n{body}\n" for i, (h, body) in enumerate(t["steps"], 1))
    guide += "\n## 如何使用表格\n\n打开空白表格，逐行记录真实情况。示例表格仅演示填写方式，请勿把示例当成真实记录。未知信息留空或标记待确认。使用后保存独立备份。\n\n## 使用限制\n\n"+t["limit"]+"\n"
    e = html.escape
    page = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(title)+'</title><style>body{font:17px/1.8 system-ui,sans-serif;max-width:800px;margin:40px auto;padding:20px;color:#173c32}h1{line-height:1.3}section{border-top:1px solid #ddd;padding:12px 0}small{color:#555}@media print{body{margin:0;padding:0}}</style><h1>'+e(title)+'</h1><p>'+e(t["problem"])+'</p><p>'+e(t["goal"])+'</p>'+''.join('<section><h2>'+e(h)+'</h2><p>'+e(b)+'</p></section>' for h,b in t["steps"])+'<small>'+e(t["limit"])+'</small></html>'
    cover = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440"><rect width="1080" height="1440" fill="#edf4ee"/><rect x="80" y="85" width="920" height="1270" rx="40" fill="#fff"/><text x="140" y="200" font-family="sans-serif" font-size="36" fill="#376c55">拾用 · 原创实用资料</text>'
    for i, line in enumerate([title[:12], title[12:]]):
        cover += f'<text x="140" y="{340+i*86}" font-family="sans-serif" font-size="68" font-weight="bold" fill="#173c32">{e(line)}</text>'
    for i,(h,_) in enumerate(t["steps"]):
        cover += f'<rect x="140" y="{550+i*105}" width="800" height="75" rx="18" fill="#e8f1e9"/><text x="175" y="{601+i*105}" font-family="sans-serif" font-size="38" fill="#173c32">{i+1:02d}  {e(h)}</text>'
    cover += '<text x="140" y="1270" font-family="sans-serif" font-size="32" fill="#376c55">免费样品 · 指南与可编辑表格</text></svg>'
    xhs = f"# {title}｜一个实用的整理方法\n\n{t['problem']}\n\n我整理了一套可直接填写的原创表格，使用时先：\n" + "\n".join(f"{i}. {h}：{b}" for i,(h,b) in enumerate(t["steps"][:3],1)) + f"\n\n完整指南和空白表格可通过平台允许的方式提供。{t['limit']}\n\n#实用工具 #清单整理\n\n审核提示：不得添加不被平台允许的站外导流信息；不使用虚假互动或强制关注。"
    x = f"{title}：{t['goal']}。包含原创指南、空白表格、填写示例。{t['limit']}\n\n如平台允许，审核后附合法交付链接，并在有佣金时明确披露。"
    manifest = {"date":day.isoformat(),"topic":t["id"],"title":title,"state":"draft-ready-for-review","origin":"original-curated-template","external_posts":0,"cloud_uploads":0,"verified_revenue":None,"note":"No external activity performed; not proof of demand or earnings."}
    return {"material/使用指南.md":guide.encode(),"material/可打印指南.html":page.encode(),"material/空白表格.csv":csv_bytes([t["fields"]]),"material/填写示例.csv":csv_bytes([t["fields"],t["example"]]),"promotion/封面.svg":cover.encode(),"promotion/小红书草稿.md":xhs.encode(),"promotion/X草稿.md":x.encode(),"manifest.json":json.dumps(manifest,ensure_ascii=False,indent=2).encode()}

def load_topics():
    topics = []
    for name in ("topics.json", "next_topics.json"):
        topics.extend(json.loads((ROOT/name).read_text(encoding="utf-8")))
    ids = [t["id"] for t in topics]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate topic id")
    for t in topics:
        validate(t)
    return topics

def build(day, output, topics=None):
    topics = topics if topics is not None else load_topics()
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    t = topic_for(day, topics)
    if t is None:
        p = output/f"{day}-review.json"
        p.write_text(json.dumps({"date":day.isoformat(),"state":"needs-new-topic","detail":"已审核模板选题队列已用完；核对真实反馈并补充审核后的选题，不重复假装新品。"},ensure_ascii=False,indent=2),encoding="utf-8")
        return p
    files = contents(t, day)
    manifest = json.loads(files["manifest.json"])
    manifest["sha256"] = {name:hashlib.sha256(data).hexdigest() for name,data in files.items() if name != "manifest.json"}
    files["manifest.json"] = json.dumps(manifest,ensure_ascii=False,indent=2).encode()
    p = output/f"{day}-{t['id']}.zip"
    with ZipFile(p,"w",compression=ZIP_DEFLATED) as z:
        for name,data in sorted(files.items()):
            info = ZipInfo(name,date_time=(day.year,day.month,day.day,0,0,0))
            info.compress_type = ZIP_DEFLATED
            z.writestr(info,data)
    return p

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--date",type=date.fromisoformat,default=datetime.now(ZoneInfo("Asia/Shanghai")).date())
    parser.add_argument("--output",default="out")
    parser.add_argument("--prepare",action="store_true",help="also check and separate candidate delivery files")
    args = parser.parse_args()
    result = build(args.date,args.output)
    print(result)
    if args.prepare and result.suffix == ".zip":
        from prepare import prepare
        print(json.dumps(prepare(result,Path(args.output)/"review"),ensure_ascii=False))
