"""Read public source fingerprints and release readiness. Never write, claim, or approve."""
import json
import re
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError

ORIGIN="https://aiwaik.cn"
OUT=Path("live-release-evidence")
OUT.mkdir(exist_ok=True)

def get(path):
    req=Request(ORIGIN+path,headers={"User-Agent":"WAIKUAI-experience-readonly/1","Cache-Control":"no-cache"})
    with urlopen(req,timeout=12) as response:
        if not response.geturl().startswith(ORIGIN+"/"):
            raise ValueError("unexpected redirect")
        return response.read(2_000_000)

def j(path):return json.loads(get(path))
def source(kind,id):
    data=j("/api/experience/source?"+urlencode({"kind":kind,"id":id}))
    if data.get("kind")!=kind or data.get("source_id")!=id or not re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}",data.get("source_sha","")):
        raise ValueError("source fingerprint unavailable")
    # Only exact public identifiers and version metadata. No full content or private delivery.
    item={k:data[k] for k in ("kind","source_id","source_sha","source_url","next_editorial_version")}
    # Read the exact public offer/kit record for grounded editorial work. Do not
    # include customer data, private delivery credentials, or arbitrary fields.
    record=data.get("source_record") or {}
    if kind=="benefit":
        allowed=("title","provider","summary","conditions","category","source","claim","promoted","expires")
        item["source_record"]={k:record.get(k) for k in allowed}
    elif kind=="material":
        kit=record.get("kit") or {}
        item["source_record"]={"material_id":record.get("material_id"),"version":record.get("version"),"kit":{k:kit.get(k) for k in ("title","summary","sections","rows","limitations")}}
    # A public catalogue link still must not accidentally disclose query secrets.
    if re.search(r"(?i)(?:[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=|-----BEGIN [A-Z ]*PRIVATE KEY-----)",json.dumps(item,ensure_ascii=False)):
        raise ValueError("unsafe public source record")
    return item

report={"state":"incomplete","origin":ORIGIN,"sources":{},"errors":{},"published_readback":{}}
try:
    for attempt in range(12):
        h=j("/health")
        if h.get("experience_content_revision",0)>=6 and h.get("experience_admin_revision",0)>=1:break
        if attempt<11:time.sleep(5)
    report["content_revision"]=h.get("experience_content_revision")
    report["admin_revision"]=h.get("experience_admin_revision")
    report["publication_transport_revision"]=h.get("publication_transport_revision")
    report["opportunity_feedback_revision"]=h.get("opportunity_feedback_revision")
    report["autonomous_publication_enabled"]=h.get("autonomous_publication_enabled")
    schema=j("/api/experience/schema")
    report["kinds"]=schema.get("implemented_kinds")
    assert {"handbook","benefit","learn","material"}<=set(report["kinds"] or [])
    if h.get("opportunity_research_revision",0)>=1:
        assert "opportunity" in report["kinds"]
        assert isinstance(j("/api/opportunities").get("items"),list)
        report["opportunity_directory"]=True
    assert report["content_revision"]>=6 and report["admin_revision"]>=1
    # Access controls checked without a user session. Never inspect protected drafts.
    body=get("/admin/experience").decode("utf-8")
    assert "登录经营工作台" in body
    for path in ("/api/admin/experience/inventory","/api/admin/experience/detail?id=ch0448.md&version=3"):
        try:
            get(path)
            raise AssertionError("private endpoint unexpectedly accessible")
        except HTTPError as ex:
            assert ex.code==401,ex.code
    report["unauthenticated_review_protected"]=True
    catalogs={
      "handbook":lambda:[("ch0448.md","")],
      "benefit":lambda:[(x["id"],x.get("title","")) for x in j("/api/benefits?limit=5").get("items",[])][:3],
      "learn":lambda:[("learn-"+x["id"],x.get("title","")) for x in j("/api/learn").get("lessons",[])][:3],
      "material":lambda:[("material-"+x["id"],x.get("title","")) for x in j("/api/customer/catalog").get("goods",[]) if x.get("state")=="published"][:3]
    }
    for kind,lookup in catalogs.items():
        report["sources"][kind]=[]
        try:
            for id,title in lookup():
                try:
                    item=source(kind,id)
                    item["title"]=title
                    if report["sources"][kind]:item.pop("source_record",None)
                    report["sources"][kind].append(item)
                except Exception as e:
                    report["errors"][kind+":"+id]=type(e).__name__
            if not report["sources"][kind]:report["errors"][kind]="no-current-source"
        except Exception as e:report["errors"][kind]=type(e).__name__
    detail=j("/api/handbook?id=ch0448.md")
    experience=(detail.get("items") or [{}])[0].get("experience")
    report["published_readback"]["ch0448.md"]={"visible":bool(experience),"version":experience.get("editorial_version") if experience else None}
    report["state"]="sources-ready" if not report["errors"] else "partial"
except Exception as e:
    report["errors"]["release"]=type(e).__name__
finally:
    (OUT/"experience-public-inventory.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False),flush=True)
raise SystemExit(0 if report["state"]=="sources-ready" else 1)
