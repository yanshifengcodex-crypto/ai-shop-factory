"""Bounded actual local prototypes. Synthetic fixtures measure functionality, not demand."""
import csv
import json
import time
from pathlib import Path

def reconcile(invoices,payments):
    totals={}
    for row in payments:
        k=row["invoice"]
        if type(row["cents"]) is not int or row["cents"]<0:raise ValueError("invalid cents")
        totals[k]=totals.get(k,0)+row["cents"]
    out=[]
    seen=set()
    for invoice in invoices:
        k=invoice["id"]
        if k in seen or type(invoice["cents"]) is not int or invoice["cents"]<0:raise ValueError("invalid invoice")
        seen.add(k);paid=totals.get(k,0);due=invoice["cents"]
        out.append({"invoice":k,"due":due,"paid":paid,"difference":due-paid,"status":"matched" if due==paid else "under" if due>paid else "over"})
    return out,sorted(set(totals)-seen)

def validate_records(rows):
    errors=[];seen=set()
    for i,row in enumerate(rows,1):
        if not isinstance(row,dict) or not isinstance(row.get("id"),str) or not row["id"].strip():
            errors.append((i,"missing-id"));continue
        if row["id"] in seen:errors.append((i,"duplicate-id"))
        seen.add(row["id"])
        if type(row.get("amount")) is not int or row["amount"]<0:errors.append((i,"invalid-amount"))
    return errors

def grade(keys,answers):
    if set(keys)!=set(answers):raise ValueError("answer keys mismatch")
    return {k:answers[k].strip().casefold()==v.strip().casefold() for k,v in keys.items()}

def run(opportunity,out):
    out=Path(out);out.mkdir(parents=True,exist_ok=True);started=time.perf_counter_ns()
    results=[]
    def check(name,actual,expected):
        results.append({"name":name,"passed":actual==expected,"actual":actual,"expected":expected})
    if opportunity=="small-business-automation":
        invoices=[{"id":"DEMO-1","cents":10000},{"id":"DEMO-2","cents":8000},{"id":"DEMO-3","cents":5000}]
        payments=[{"invoice":"DEMO-1","cents":6000},{"invoice":"DEMO-1","cents":4000},{"invoice":"DEMO-2","cents":1000},{"invoice":"DEMO-3","cents":6000},{"invoice":"UNMATCHED","cents":500}]
        rows,unknown=reconcile(invoices,payments)
        check("split payment and discrepancy",[r["status"] for r in rows],["matched","under","over"])
        check("unmatched payment",unknown,["UNMATCHED"])
        check("empty data",reconcile([],[]),([],[]))
        with (out/"reconciliation-demo.csv").open("w",encoding="utf-8-sig",newline="") as f:
            w=csv.DictWriter(f,fieldnames=["invoice","due","paid","difference","status"]);w.writeheader();w.writerows(rows)
    elif opportunity=="developer-tools":
        rows=[{"id":"A","amount":100},{"id":"A","amount":-1},{"amount":2},{"id":"B","amount":"2"}]
        errors=validate_records(rows)
        check("multiple invalid rows",errors,[(2,"duplicate-id"),(2,"invalid-amount"),(3,"missing-id"),(4,"invalid-amount")])
        check("valid row",validate_records([{"id":"A","amount":0}]),[])
        check("empty input",validate_records([]),[])
        (out/"validation-demo.json").write_text(json.dumps({"input":rows,"errors":errors},indent=2),encoding="utf-8")
    elif opportunity=="learning-support":
        keys={"one":"tool","two":"review","three":"test"};answers={"one":" Tool ","two":"wrong","three":"TEST"}
        score=grade(keys,answers)
        check("case and whitespace",score,{"one":True,"two":False,"three":True})
        check("empty input",grade({},{}),{})
        try:grade(keys,{"one":"tool"});rejected=False
        except ValueError:rejected=True
        check("missing answer rejected",rejected,True)
        (out/"learning-demo.json").write_text(json.dumps({"keys":keys,"answers":answers,"result":score},indent=2),encoding="utf-8")
    else:
        return {"state":"unsupported","opportunity":opportunity,"verified_revenue":None,"external_spend":0}
    elapsed=(time.perf_counter_ns()-started)/1_000_000
    result={"opportunity":opportunity,"state":"prototype-passed" if all(x["passed"] for x in results) else "prototype-failed","fixture":"synthetic","elapsed_ms":round(elapsed,3),"checks":results,"external_spend":0,"verified_revenue":None,"note":"Local functional experiment only; no external users, revenue, model use or paid-market validation."}
    if result["state"]=="prototype-passed":
        result["tool_candidate"]=write_tool_candidate(opportunity,out)
    (out/"experiment.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    return result


def execute_user_input(opportunity,data):
    """Local, deterministic operations. No network, model, or account required."""
    if not isinstance(data,dict):raise ValueError("input must be a JSON object")
    def rows(key):
        v=data.get(key)
        if not isinstance(v,list) or len(v)>10000 or not all(isinstance(x,dict) for x in v):
            raise ValueError("invalid rows: "+key)
        return v
    if opportunity=="small-business-automation":
        invoices,payments=rows("invoices"),rows("payments")
        for row,key in [(r,"id") for r in invoices]+[(r,"invoice") for r in payments]:
            if not isinstance(row.get(key),str) or not row[key].strip() or len(row[key])>200:
                raise ValueError("invalid invoice identifier")
        results,unknown=reconcile(invoices,payments)
        return {"reconciliation":results,"unmatched_payment_ids":unknown}
    if opportunity=="developer-tools":
        return {"errors":validate_records(rows("rows"))}
    if opportunity=="learning-support":
        keys,answers=data.get("keys"),data.get("answers")
        if not all(isinstance(x,dict) and len(x)<=10000 and all(isinstance(v,str) for v in x.values()) for x in (keys,answers)):
            raise ValueError("invalid keys or answers")
        return {"result":grade(keys,answers)}
    raise ValueError("unsupported opportunity")

def write_tool_candidate(opportunity,out):
    """Package the tested implementation as an offline user trial candidate."""
    from hashlib import sha256
    from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
    examples={
        "small-business-automation":{"invoices":[{"id":"EXAMPLE-1","cents":10000}],"payments":[{"invoice":"EXAMPLE-1","cents":6000}]},
        "developer-tools":{"rows":[{"id":"A","amount":100},{"id":"A","amount":-1}]},
        "learning-support":{"keys":{"one":"tool"},"answers":{"one":" Tool "}},
    }
    sample=examples[opportunity]
    # Execute the same entry point with the shipped example before packaging.
    expected=execute_user_input(opportunity,sample)
    readme=(
        "# 离线工具试用候选\n\n"
        "需要 Python 3.10 或更高版本，仅使用标准库。\n"
        "解压后执行：python prototype-tool.py "+opportunity+" example-input.json\n"
        "复制示例并按同一 JSON 结构填写自己的数据；输出为 JSON。\n"
        "输入上限 1 MiB，每组记录最多 10000 条。\n"
        "金额使用整数分，不进行实际收付款。\n"
        "工具仅执行本地规则，不联网、不上传、不调用 AI 模型。\n"
        "示例为合成数据；尚无真实客户试用、购买或收入证据。\n"
        "该候选须经过内容质量与交付审核后才能公开推广。\n"
    )
    files={"prototype-tool.py":Path(__file__).read_bytes(),
           "example-input.json":json.dumps(sample,ensure_ascii=False,indent=2).encode(),
           "example-output.json":json.dumps(expected,ensure_ascii=False,indent=2).encode(),
           "README.md":readme.encode()}
    manifest={"opportunity":opportunity,"state":"review-required",
              "fixture":"synthetic","published":False,"verified_revenue":None,
              "sha256":{n:sha256(b).hexdigest() for n,b in files.items()}}
    files["manifest.json"]=json.dumps(manifest,ensure_ascii=False,sort_keys=True,indent=2).encode()
    pack=Path(out)/"offline-tool-candidate.zip"
    with ZipFile(pack,"w",compression=ZIP_DEFLATED) as z:
        for name,data in sorted(files.items()):
            info=ZipInfo(name,(2026,1,1,0,0,0))
            info.compress_type=ZIP_DEFLATED
            z.writestr(info,data)
    with ZipFile(pack) as z:
        if z.testzip() is not None or set(z.namelist())!=set(files) or any(z.read(n)!=b for n,b in files.items()):
            raise ValueError("tool candidate readback mismatch")
    return {"state":"review-required","file":pack.name,"sha256":sha256(pack.read_bytes()).hexdigest(),
            "fixture":"synthetic","published":False,"verified_revenue":None}

def main():
    import argparse
    import sys
    parser=argparse.ArgumentParser(description="Offline prototype trial; no network or payment")
    parser.add_argument("opportunity",choices=["small-business-automation","developer-tools","learning-support"])
    parser.add_argument("input",type=Path)
    args=parser.parse_args()
    try:
        with args.input.open("rb") as f:
            raw=f.read(1048577)
        if len(raw)>1048576:raise ValueError("input exceeds 1 MiB")
        output=execute_user_input(args.opportunity,json.loads(raw.decode("utf-8-sig")))
        print(json.dumps(output,ensure_ascii=False,indent=2))
    except (OSError,ValueError,TypeError,KeyError,OverflowError,RecursionError):
        # Do not print user-supplied data, paths, or raw exceptions.
        print("Invalid input; check the example schema and limits.",file=sys.stderr)
        return 2
    return 0

if __name__=="__main__":
    raise SystemExit(main())
