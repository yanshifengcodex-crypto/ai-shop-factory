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
    (out/"experiment.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    return result
