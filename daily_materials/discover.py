"""Independent topic candidate discovery. Output is a research hypothesis, never a publication.
Read only public HN Algolia results through a fixed endpoint; no account or API key.
"""
import argparse
import datetime as dt
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

DIRECTIONS = [
    ("freelance-client", "自由职业者客户需求与变更跟踪", "freelance client project"),
    ("document-review", "文档版本审阅与修订记录", "document review workflow"),
    ("study-project", "学生课程项目协作交付清单", "student project collaboration"),
    ("personal-backup", "个人文件备份核对清单", "personal backup organization"),
    ("small-team-handoff", "小团队交接依赖与待办清单", "team handoff checklist"),
    ("household-maintenance", "家庭日常维修事项记录表", "home maintenance checklist"),
    ("software-release", "独立开发者版本发布检查表", "software release checklist"),
    ("research-organization", "公开资料来源与事实核对记录表", "research source organization"),
    ("ai-learning-resources", "AI 学习资源与实际使用案例", "AI learning resources"),
    ("solo-business", "独立开发与小型产品商业案例", "side project revenue"),
    ("freelance-automation", "自由职业与自动化服务机会", "freelance automation"),
    ("micro-saas", "小型软件服务市场研究", "micro SaaS"),
    ("open-source-business", "开源产品商业模式研究", "open source business model"),
]
MAX_BYTES = 262144
MAX_RESULTS = 6

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("redirect not permitted")

def public_query(query, day, opener=None):
    lower = int(dt.datetime.combine(day-dt.timedelta(days=365), dt.time.min, dt.timezone.utc).timestamp())
    url = "https://hn.algolia.com/api/v1/search?" + urllib.parse.urlencode({
        "query": query, "tags": "story", "hitsPerPage": MAX_RESULTS,
        "numericFilters": f"created_at_i>{lower},num_comments>0"
    })
    request = urllib.request.Request(url, headers={"Accept":"application/json","User-Agent":"OriginalMaterialResearch/1.0"})
    opener = opener or urllib.request.build_opener(NoRedirect())
    with opener.open(request, timeout=10) as response:
        raw = response.read(MAX_BYTES+1)
    if len(raw)>MAX_BYTES:
        raise ValueError("response limit")
    data = json.loads(raw)
    if not isinstance(data.get("hits"),list):
        raise ValueError("unexpected response")
    result, seen = [], set()
    upper = int(dt.datetime.combine(day+dt.timedelta(days=1),dt.time.min,dt.timezone.utc).timestamp())
    for item in data["hits"][:MAX_RESULTS]:
        if not isinstance(item,dict):
            continue
        key = item.get("objectID")
        title = item.get("title")
        comments = item.get("num_comments")
        created = item.get("created_at_i")
        if not isinstance(key,str) or not re.fullmatch(r"\d{1,16}",key) or key in seen:
            continue
        if not isinstance(title,str) or not title.strip() or type(comments) is not int or comments<1 or type(created) is not int or not lower<created<upper:
            continue
        seen.add(key)
        result.append({"url":"https://news.ycombinator.com/item?id="+key,
                       "title":title.strip()[:180],"comments":comments,
                       "published":dt.datetime.fromtimestamp(created,dt.timezone.utc).date().isoformat(),
                       "kind":"unverified-public-discussion"})
    return result

def propose(day, topics, fetcher=public_query):
    known={t["id"] for t in topics}
    options=[d for d in DIRECTIONS if d[0] not in known]
    if not options:
        return {"date":day.isoformat(),"state":"needs-new-directions","candidates":[]}
    key,title,query=options[day.toordinal()%len(options)]
    state="hypothesis-only"
    evidence=[]
    try:
        evidence=fetcher(query,day)
        if evidence:
            state="public-leads"
    except (OSError,ValueError,TypeError):
        state="research-unavailable"
    return {"date":day.isoformat(),"state":state,"candidate":{"id":key,"title":title,
            "query":query,"status":"requires-original-content-review",
            "evidence":evidence,"next":"核实讨论相关性和目标用户，设计独立可用交付物，不复制原始帖子内容"},
            "verified_demand":False,"verified_revenue":None,
            "note":"Public English-language technical discussions are only leads, not China market evidence or sales."}

if __name__=="__main__":
    from build import load_topics
    p=argparse.ArgumentParser()
    p.add_argument("--date",type=dt.date.fromisoformat,default=dt.date.today())
    p.add_argument("--output",default="research-candidate.json")
    args=p.parse_args()
    out=Path(args.output)
    out.parent.mkdir(parents=True,exist_ok=True)
    result=propose(args.date,load_topics())
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    print(result["state"])
