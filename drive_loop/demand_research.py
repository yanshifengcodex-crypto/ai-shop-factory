"""Demand-led source planning and public textbook metadata research. No file copying."""
import argparse
import datetime as dt
import json
import re
import urllib.request
import urllib.error
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASE = "https://open.umn.edu/opentextbooks"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("redirect not permitted")

def load():
    return json.loads((ROOT/"demand_sources.json").read_text(encoding="utf-8"))["categories"]

def plan(day, categories, previous=None):
    previous = previous or {}
    prev = previous.get("selected")
    ranks = []
    for c in categories:
        end = c.get("urgent_until")
        if end and day > dt.date.fromisoformat(end):
            continue
        signals = [e for e in c["evidence"] if 0 <= (day-dt.date.fromisoformat(e["date"])).days <= 180 and e["kind"] in ("official-population-and-event","official-population-estimate")]
        urgent = bool(end and 0 <= (dt.date.fromisoformat(end)-day).days <= 21)
        score = c["priority"] + (2 if signals else 0) + (3 if urgent else 0) - (2 if prev == c["id"] else 0)
        ranks.append({"id":c["id"],"title":c["title"],"score":score,"urgent":urgent,"fresh_population_signals":len(signals),
                      "reason":"initial priority + recent population signal + event urgency - previous selection; heuristic, not sales evidence"})
    ranks.sort(key=lambda r:(-r["score"],r["id"]))
    return ranks

def search_textbooks(query):
    url=BASE+"/textbooks.json?"+urllib.parse.urlencode([("term",query),("licenses[]","Attribution"),("formats[]","PDF"),("order_by","rating"),("page",1)])
    req=urllib.request.Request(url, headers={"Accept":"application/json","User-Agent":"AI-Shop-Factory-open-textbook-discovery/1.0"})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=15) as r:
        raw=r.read(2_000_001)
    if len(raw)>2_000_000:
        raise ValueError("response too large")
    return json.loads(raw)

def normalize(data):
    items=data if isinstance(data,list) else data.get("textbooks") if isinstance(data,dict) else None
    if not isinstance(items,list):
        raise ValueError("unexpected textbook catalog schema")
    out,seen=[],set()
    for item in items[:30]:
        if not isinstance(item,dict):
            continue
        title=item.get("title")
        link=item.get("url")
        if not isinstance(title,str) or not 1<=len(title)<=250 or not isinstance(link,str):
            continue
        u=urllib.parse.urlsplit(link)
        if u.scheme not in ("https","http") or u.netloc!="open.umn.edu" or not re.fullmatch(r"/opentextbooks/textbooks/[a-zA-Z0-9_-]+",u.path):
            continue
        link="https://open.umn.edu"+u.path
        if link in seen:
            continue
        seen.add(link)
        out.append({"title":title,"url":link,"format":"PDF-filtered textbook catalog result; file not checked",
                    "rights":"link-only","license_hint":"Attribution filter requested; actual item and file terms not verified",
                    "state":"metadata-candidate"})
        if len(out)>=10:
            break
    return out


# Original, actionable companion sheets for the actual selected audience.
# Public references remain links; no externally sourced documents are copied.
TASKS = {
    "graduate-exam-2027": [
        ("核对准考证与考点公告", "从研招网及实际考点官方公告确认，记录核对日期"),
        ("确认考试科目与时间", "以本人准考证为准，逐科记录开始时间"),
        ("规划出行路线", "记录交通方式、备用路线及到达时间"),
        ("核对可携带物品", "以本考点公告为准，区分必带与禁止携带物品"),
        ("安排最后复习", "列出三个薄弱知识点及对应合法学习入口"),
        ("考前一天复查", "重新查看考点通知，检查证件及设备"),
    ],
    "graduate-employment": [
        ("筛选目标岗位", "记录岗位原始链接、截止日期及必要条件"),
        ("整理经历证据", "每项经历记录职责、行动、实际结果，不编造数字"),
        ("匹配简历", "针对岗位逐条核对技能与事实证据"),
        ("准备面试", "为三项岗位能力准备真实实例"),
        ("辨别招聘风险", "核对招聘主体、收费要求及个人信息范围"),
        ("跟踪投递", "记录投递日期、回执、下一步及实际反馈"),
    ],
    "university-courses": [
        ("确定课程范围", "记录课程大纲、目标及先修知识"),
        ("筛选教材入口", "核对出版社、版本、语言及授权"),
        ("制定阅读计划", "将一章分解为可完成的学习目标"),
        ("练习并自测", "记录题目来源、答案及错因"),
        ("核对引用", "保留原始链接、页码及必要署名"),
    ],
    "office-practice": [
        ("选择重复任务", "记录输入、输出及手工完成时间"),
        ("建立处理模板", "先用匿名示例验证字段"),
        ("检验异常场景", "测试空输入、重复值和格式错误"),
        ("复测节省时间", "以实际测量替代估计"),
        ("整理操作说明", "记录适用范围、失败处理与人工复核"),
    ],
    "industry-research": [
        ("定义研究问题", "明确地区、时间、对象及统计口径"),
        ("寻找官方数据", "保存原始数据入口和发布日期"),
        ("核对口径", "检查单位、修订日期及缺失值"),
        ("对照其他来源", "解释差异，不合并不同统计口径"),
        ("记录结论边界", "区分数据事实、推断及未证实假设"),
    ],
    "ai-skills": [
        ("定义一个小任务", "写清输入、输出、预期结果"),
        ("筛选学习入口", "核对项目版本、许可及依赖"),
        ("执行匿名用例", "记录命令、真实输出及失败原因"),
        ("对照手工方法", "测量两种方法的耗时及错误"),
        ("复盘成本与边界", "记录额度和数据风险，不默认购买服务"),
    ],
    "business-learning": [
        ("提出商业假设", "明确目标用户、问题及替代方案"),
        ("搜集公开证据", "区分公开线索与真实付费意愿"),
        ("设计零新增成本试验", "设定触达、反馈和停止条件"),
        ("记录实际结果", "保存渠道回执、用户反馈与实际成本"),
        ("复盘下一轮", "未知保持未知，不把样品或待结算当利润"),
    ],
}

def make_demand_pack(day, out, selected):
    """Create a verified original checklist ZIP; not a publication or sales receipt."""
    key=selected["id"]
    tasks=TASKS.get(key)
    if not tasks:
        return {"state":"unsupported-topic"}
    from csv import writer
    from io import StringIO
    from hashlib import sha256
    from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
    title=selected["title"]
    links=[]
    for source in selected["sources"]:
        url=source.get("url","")
        u=urllib.parse.urlsplit(url)
        if u.scheme!="https" or not u.hostname or u.username or u.password or any(c.isspace() for c in url):
            continue
        links.append((source["title"],url))
    if not links:
        return {"state":"no-source-references"}
    rows=StringIO(newline="")
    w=writer(rows)
    w.writerow(["事项","验收要求","计划完成时间","实际核对日期","证据链接或记录","状态","下一步"])
    for task,criterion in tasks:
        w.writerow([task,criterion,"","","","待核对",""])
    guide=[
        "# "+title+" · 实操清单",
        "",
        "面向："+selected["audience"],
        "场景："+selected["need"],
        "生成日期："+day.isoformat(),
        "",
        "本包为原创行动清单，不包含第三方课程、PDF、公告全文或收费内容。",
        "以下链接来自已登记的公开来源；本次打包未重新核实链接可达性。",
        "请以原站最新正式信息为准。该需求方向不等于已验证购买意愿。",
        "",
        "## 操作步骤",
    ]
    guide.extend("- "+task+"："+criterion for task,criterion in tasks)
    guide.extend(["","## 原始来源（仅链接）"])
    guide.extend("- "+name+"："+url for name,url in links)
    guide.extend(["","## 使用方法","打开 CSV，用每项的实际核对日期、证据及状态完成自查。不要将个人证件、账号密钥或客户数据上传到公开仓库。"])
    files={"原创操作指南.md":("\n".join(guide)+"\n").encode("utf-8"),
           "行动记录表.csv":rows.getvalue().encode("utf-8-sig")}
    manifest={"date":day.isoformat(),"topic":key,"state":"review-required",
              "third_party_files_copied":0,"source_links_rechecked":False,
              "sha256":{name:sha256(data).hexdigest() for name,data in files.items()}}
    files["manifest.json"]=json.dumps(manifest,ensure_ascii=False,sort_keys=True,indent=2).encode("utf-8")
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    pack=out/f"{day}-{key}-demand-candidate.zip"
    # Build deterministically, verify readback before reporting a candidate.
    with ZipFile(pack,"w",compression=ZIP_DEFLATED) as z:
        for name,data in sorted(files.items()):
            info=ZipInfo(name,(day.year,day.month,day.day,0,0,0))
            info.compress_type=ZIP_DEFLATED
            z.writestr(info,data)
    with ZipFile(pack) as z:
        if z.testzip() is not None or set(z.namelist())!=set(files) or any(z.read(n)!=b for n,b in files.items()):
            raise ValueError("demand pack readback mismatch")
    return {"state":"review-required","file":pack.name,"sha256":sha256(pack.read_bytes()).hexdigest(),
            "tasks":len(tasks),"source_links":len(links),"source_links_rechecked":False,
            "third_party_files_copied":0,"published":False,"verified_revenue":None}

def run(day,out,previous=None,fetch=search_textbooks,categories=None):
    categories=load() if categories is None else categories
    ranked=plan(day,categories,previous)
    selected=next(c for c in categories if c["id"]==ranked[0]["id"])
    # Do not misrepresent English textbooks as exam-specific Chinese materials.
    query=selected["query"]
    try:
        candidates=normalize(fetch(query))
        status="public-metadata" if candidates else "no-matching-metadata"
    except urllib.error.HTTPError as exc:
        candidates,status=[],"provider-http-"+str(exc.code)
    except (OSError,ValueError,TypeError,AttributeError):
        candidates,status=[],"provider-unavailable"
    result={"date":day.isoformat(),"selected":selected["id"],"audience":selected["audience"],"need":selected["need"],
            "ranking":ranked,"sources":selected["sources"],"evidence":selected["evidence"],
            "textbook_query":query,"textbook_status":status,"textbook_candidates":candidates,
            "note":"Population and supply are not purchasing intent. English textbooks are supplemental candidates, not exam papers or syllabus alignment. Only source references; no file downloaded or redistributed.",
            "verified_revenue":None,"cloud_uploads":0,"external_posts":0}
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    result["demand_pack"]=make_demand_pack(day,out,selected)
    (out/"demand-research.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    print("Demand focus:",selected["id"],"; textbook status:",status,"; candidates:",len(candidates))
    for row in candidates: print("Textbook:",row["title"],row["url"])
    return result

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--date",type=dt.date.fromisoformat,required=True);p.add_argument("--output",required=True);p.add_argument("--previous")
    a=p.parse_args();previous=json.loads(Path(a.previous).read_text(encoding="utf-8")) if a.previous else None
    run(a.date,a.output,previous)
