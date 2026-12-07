"""First drive-business loop: bounded public research, original starter pack, local memory.
No third-party files copied; no upload, posting, payment or model calls.
"""
import argparse
import csv
import datetime as dt
import hashlib
import html
import io
import json
import os
import urllib.error
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "daily_materials"))
from discover import public_query

TOPICS = [
    ("agent-start", "AI Agent 入门与实践", "agent tutorial in:name,description stars:>100 is:public fork:false", [
        ("microsoft/ai-agents-for-beginners", "按课程顺序理解 Agent 的工具、规划与记忆；先完成单一小任务。"),
        ("huggingface/agents-course", "对照教程验证工具调用；记录环境、模型和实际输出。"),
        ("microsoft/generative-ai-for-beginners", "补齐提示词、模型调用和生成式 AI 基础。"),
        ("datawhalechina/hello-agents", "中文系统教程，有官方 PDF 下载入口；CC BY-NC-SA 4.0，商业经营仅链接，不重新打包。"),
        ("anthropics/courses", "官方提示词与实际应用课程；练习与课程文件的授权需逐项核对。"),
    ]),
    ("ai-workflow", "AI 工作流与自动化", "AI automation in:name,description stars:>100 is:public fork:false", [
        ("microsoft/generative-ai-for-beginners", "先拆分输入、输出及验证条件，避免直接把整个业务交给模型。"),
        ("microsoft/ai-agents-for-beginners", "学习如何组织任务、工具和人工审批。"),
        ("anthropics/courses", "官方实战提示词课程，适合验证工作流输入和输出。"),
        ("openai/openai-cookbook", "真实 API 实践示例；先核对当前模型和接口文档。"),
    ]),
    ("ai-learning", "AI 应用开发学习路径", "LLM course in:name,description stars:>100 is:public fork:false", [
        ("microsoft/generative-ai-for-beginners", "逐章练习，比较提示词与输出差异。"),
        ("huggingface/agents-course", "用最小任务检验模型与工具的边界。"),
        ("datawhalechina/self-llm", "中文部署与微调教程；仓库 Apache-2.0 许可线索，仍需逐文件核对。"),
        ("datawhalechina/happy-llm", "中文大模型原理、训练与应用教程；仅收录官方入口。"),
    ]),
]
OPPORTUNITIES = [
    ("small-business-automation", "小团队重复工作自动化", "small business workflow automation",
     "列举一项重复任务，制作离线示例；记录手工耗时与工具耗时，暂不承诺节省比例。"),
    ("developer-tools", "独立开发工具", "developer tools indie business",
     "研究公开替代品，制作一项明确输入输出的工具样例，比较可用性。"),
    ("learning-support", "AI 学习辅助服务", "AI learning tools",
     "设计一段可复用练习及答案核验标准，使用匿名样例测试。"),
]
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")
MAX_RESPONSE = 1_000_000

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("redirect forbidden")

def get_json(path):
    url = "https://api.github.com/" + path
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "AI-Shop-Factory-Resource-Research/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    # Read-only workflow token, fixed official API origin, no redirects or secret logging.
    token = os.environ.get("GH_TOKEN")
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=12) as response:
        raw = response.read(MAX_RESPONSE + 1)
    if len(raw) > MAX_RESPONSE:
        raise ValueError("response too large")
    return json.loads(raw)

def source(item, annotation="", kind="discovered"):
    name = item.get("full_name")
    if not isinstance(name, str) or not REPO.fullmatch(name) or ".." in name or item.get("private") is not False or item.get("archived") is True:
        return None
    if item.get("fork") is True:
        return None
    stars = item.get("stargazers_count")
    stars = stars if type(stars) is int and stars >= 0 else None
    lic = item.get("license")
    spdx = lic.get("spdx_id") if isinstance(lic, dict) else None
    return {"name": name, "url": "https://github.com/" + name,
            "license_hint": spdx if isinstance(spdx, str) and re.fullmatch(r"[A-Za-z0-9.+-]{1,40}", spdx) else "unknown",
            "updated": str(item.get("pushed_at") or "")[:10],
            "kind": kind, "annotation": annotation,
            "stars": stars, "quality_state": "editorial-candidate" if kind == "curated-anchor" else "metadata-candidate",
            "rights": "link-only", "redistribution_verified": False}

def discover(topic, known, fetch=get_json):
    selected, errors, seen = [], [], set()
    for name, annotation in topic[3]:
        try:
            item = fetch("repos/" + name)
            row = source(item, annotation, "curated-anchor")
            if row is None or row["name"].lower() != name.lower():
                raise ValueError("unexpected repository")
            selected.append(row)
            seen.add(row["name"].lower())
        except (OSError, ValueError, TypeError, AttributeError):
            errors.append("anchor-unavailable:" + name)
    try:
        data = fetch("search/repositories?" + urllib.parse.urlencode({
            "q": topic[2], "sort": "stars", "order": "desc", "per_page": 10}))
        if not isinstance(data.get("items"), list):
            raise ValueError("invalid search response")
        for item in data["items"][:10]:
            if not isinstance(item, dict):
                continue
            row = source(item)
            if not row or row["stars"] is None or row["stars"] < 100:
                continue
            key = row["name"].lower()
            if key in seen or key in known:
                continue
            seen.add(key)
            selected.append(row)
            if len(selected) >= 8:
                break
    except urllib.error.HTTPError as exc:
        errors.append("search-http-" + str(exc.code))
    except (OSError, ValueError, TypeError, AttributeError):
        errors.append("search-unavailable")
    return selected, errors

def choose_topic(day, prior):
    if not prior:
        return TOPICS[0]
    previous = prior.get("topic")
    if prior.get("state") == "research-blocked":
        return next((t for t in TOPICS if t[0] == previous), TOPICS[0])
    i = next((i for i, t in enumerate(TOPICS) if t[0] == previous), -1)
    return TOPICS[(i + 1) % len(TOPICS)]

def csv_data(rows):
    out = io.StringIO(newline="")
    def safe(v):
        v = str(v)
        return "'" + v if v.lstrip().startswith(("=", "+", "-", "@")) or v.startswith(("\t", "\r")) else v
    csv.writer(out).writerows([[safe(v) for v in row] for row in rows])
    return out.getvalue().encode("utf-8-sig")

def make_files(day, topic, rows):
    e = html.escape
    anchors = [r for r in rows if r["kind"] == "curated-anchor"]
    leads = [r for r in rows if r["kind"] == "discovered"]
    guide = f"""# {topic[1]}：七天动手路线

这是原创学习导航及实践记录工具，不是转载课程。原课程可直接在原网站免费查看（访问条件由原站决定）。只收录链接；仓库许可证标识不代表每项材料均可再分发。本包未复制第三方代码、图片、课件或全文。

## 七天任务

1. 确定一个匿名小任务，例如整理三条虚构待办，写下输入、输出和通过条件。
2. 选择下列一门课程的入门章节，记录环境要求；没有模型额度时先使用手工示例，不购买服务。
3. 写出任务的正常输入、空输入和异常输入三种用例，比较输出与预期。
4. 设计一个只读工具或本地转换步骤；不连接私人账户，不赋予付款、发布或删除权限。
5. 对照同一任务的手工流程，分别记录实际耗时和错误；不要用估算冒充测量。
6. 检查输出是否引用可靠来源、是否遗漏边界条件；修改一个变量再复测，保留失败记录。
7. 用练习表完成复盘：保留可重复的步骤，说明尚未验证的假设，制定下一次练习目标。

## 推荐学习入口
"""
    for r in anchors:
        guide += f"\n- {r['name']}：{r['url']}\n  学习建议：{r['annotation']}\n"
    guide += "\n## 如何判断是否真的学会\n\n用三个不同输入验证同一流程，输出可检查且不泄漏秘密；失败应有清晰原因，不应自动重试无穷次。记录实际开销及人工复核步骤。\n\n## 使用限制\n\n仅供学习及一般实践，不承诺获利、就业或模型免费额度；操作前核对各平台当前条款。"
    items = "".join(f'<li><a href="{e(r["url"], quote=True)}" rel="noopener noreferrer">{e(r["name"])}</a><p>{e(r["annotation"])}</p></li>' for r in anchors)
    page = f'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(topic[1])}</title><style>body{{max-width:760px;margin:32px auto;padding:20px;font:17px/1.7 system-ui;color:#21483b}}h1{{line-height:1.3}}li{{margin:14px 0}}a{{color:#246b55;overflow-wrap:anywhere}}pre{{white-space:pre-wrap;font:inherit}}</style><h1>{e(topic[1])}</h1><p>原创学习路线 · {day.isoformat()} · 第三方资源仅链接</p><ul>{items}</ul><pre>{e(guide)}</pre></html>'
    headers = ["练习日期", "目标", "输入类型", "通过条件", "实际耗时", "结果", "错误与原因", "下一步"]
    sources = [["来源", "原始链接", "仓库许可线索", "Stars", "最近推送", "状态", "学习建议"]]
    sources.extend([[r["name"], r["url"], r["license_hint"], r["stars"] if r["stars"] is not None else "", r["updated"], "仅链接；逐项许可待核对", r["annotation"] or "新发现候选；相关性与质量待核验"] for r in rows])
    return {"七天学习路线.md": guide.encode(), "离线阅读页.html": page.encode(),
            "实践记录表.csv": csv_data([headers]), "填写示例.csv": csv_data([headers, ["虚构示例", "整理待办", "空列表", "返回空结果", "未测", "待验证", "无", "补测"]]),
            "资源来源清单.csv": csv_data(sources)}

def choose_research(day, feedback):
    default = OPPORTUNITIES[day.toordinal() % len(OPPORTUNITIES)]
    # Small, explicit heuristic: no feedback means exploration, not rejection.
    mapping = {
        "resource": ("learning-support", "AI 学习辅助服务", "AI learning course resources", OPPORTUNITIES[2][3]),
        "guide": ("small-business-automation", "小团队重复工作自动化", "AI workflow practical tutorial", OPPORTUNITIES[0][3]),
        "case": ("developer-tools", "独立开发工具", "AI indie business case study", OPPORTUNITIES[1][3]),
        "opportunity": ("small-business-automation", "小团队重复工作自动化", "AI small business opportunities", OPPORTUNITIES[0][3])
    }
    rows = (feedback or {}).get("categories", [])
    qualified = []
    for r in rows if isinstance(rows,list) else []:
        if not isinstance(r,dict) or r.get("category") not in mapping: continue
        voters,yes,no = (r.get(k) for k in ("voters","interested","not_interested"))
        if all(type(x) is int and x>=0 for x in (voters,yes,no)) and yes>=3 and voters>=yes and voters>=no and yes>no:
            qualified.append((yes-no,yes,r["category"]))
    if qualified:
        _,_,category=max(qualified)
        return mapping[category], {"mode":"feedback-priority","category":category,"note":"至少3位注册账号主动感兴趣且正向多于负向；不代表购买意愿"}
    return default, {"mode":"explore","note":"反馈不足或未连接；按默认探索计划，不判定需求失败"}

def build(day, out, prior=None, fetch=get_json, opportunity_fetch=public_query, feedback=None):
    prior = prior or {}
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    topic = choose_topic(day, prior)
    known = set(prior.get("known_sources", []))
    rows, errors = discover(topic, known, fetch)
    anchors = sum(r["kind"] == "curated-anchor" for r in rows)
    state = "review-required" if anchors >= 2 else "research-blocked"
    record = {"schema": 1, "date": day.isoformat(), "topic": topic[0], "title": topic[1],
              "previous_date": prior.get("date"), "previous_state": prior.get("state"),
              "state": state, "sources": rows, "errors": errors,
              "known_sources": sorted(known | {r["name"].lower() for r in rows})[-1000:],
              "cloud_uploads": 0, "external_posts": 0, "verified_revenue": None,
              "next": "review original pack and obtain authorized delivery" if state == "review-required" else "retry source research on next day; no pack"}
    if state == "review-required":
        files = make_files(day, topic, rows)
        manifest = {"date": day.isoformat(), "topic": topic[0], "state": state, "third_party_files_copied": 0,
                    "sha256": {n: hashlib.sha256(b).hexdigest() for n, b in files.items()}}
        files["manifest.json"] = json.dumps(manifest, ensure_ascii=False, indent=2).encode()
        pack = out / f"{day}-{topic[0]}-drive-candidate.zip"
        with ZipFile(pack, "w", compression=ZIP_DEFLATED) as z:
            for name, data in sorted(files.items()):
                info = ZipInfo(name, (day.year, day.month, day.day, 0, 0, 0))
                info.compress_type = ZIP_DEFLATED
                z.writestr(info, data)
        record["pack"] = pack.name
        record["pack_sha256"] = hashlib.sha256(pack.read_bytes()).hexdigest()
        (out / "promotion-review.md").write_text(f"# {topic[1]}｜七天实践路线\n\n我整理了一份原创练习导航、记录表与公开课程入口。先用匿名小任务验证输出、测量耗时，再决定下一步。原课程可在原站阅读。\n\n待审核：仅使用平台允许的分享方式；不得承诺收益、虚假互动或未经授权的站外引流。\n", encoding="utf-8")
    opp, selection = choose_research(day, feedback)
    record['research_selection'] = selection
    try:
        evidence = opportunity_fetch(opp[2], day)
        opp_state = "public-leads" if evidence else "hypothesis-only"
    except (OSError, ValueError, TypeError):
        evidence, opp_state = [], "research-unavailable"
    record["opportunity"] = {"id": opp[0], "title": opp[1], "state": opp_state,
                             "evidence": evidence, "experiment_proposal": opp[3],
                             "execution": "not-run", "verified_revenue": None}
    (out / "state.json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    return record

if __name__ == "__main__":
    from zoneinfo import ZoneInfo
    p = argparse.ArgumentParser()
    p.add_argument("--date", type=dt.date.fromisoformat, default=dt.datetime.now(ZoneInfo("Asia/Shanghai")).date())
    p.add_argument("--output", default="out")
    p.add_argument("--previous")
    p.add_argument("--feedback")
    p.add_argument("--research-only", action="store_true", help="read-only catalog refresh; never regenerate a pack or change daily memory")
    a = p.parse_args()
    previous = json.loads(Path(a.previous).read_text(encoding="utf-8")) if a.previous else None
    if a.research_only:
        topic = TOPICS[0]
        rows, errors = discover(topic, set((previous or {}).get("known_sources", [])))
        out = Path(a.output)
        out.mkdir(parents=True, exist_ok=True)
        report = {"date": a.date.isoformat(), "topic": topic[0], "sources": rows, "errors": errors,
                  "state": "review-required", "external_posts": 0, "cloud_uploads": 0,
                  "note": "Stars and metadata are screening signals, not content quality or permission verification."}
        (out / "resource-research.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print("Resource research:", len(rows), "sources; errors:", errors)
        for r in rows:
            print("Candidate:", r["name"], r["stars"], r["license_hint"], r["quality_state"])
        raise SystemExit(0)
    if previous and previous.get("date", "") >= a.date.isoformat():
        raise SystemExit("Prior day must be earlier; same-day runs require explicit replay in a separate test directory.")
    feedback = json.loads(Path(a.feedback).read_text(encoding="utf-8")) if a.feedback and Path(a.feedback).is_file() else None
    r = build(a.date, a.output, previous, feedback=feedback)
    print(json.dumps({k: r.get(k) for k in ("date", "topic", "state", "pack", "pack_sha256", "errors")}, ensure_ascii=False))
    print("Actual source links:", len(r["sources"]), "Opportunity:", r["opportunity"]["state"])
