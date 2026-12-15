function triage(rows,today){
 const day=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return NaN;const d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?+d/86400000:NaN};
 const now=day(today);if(!Number.isFinite(now))throw Error("invalid today");
 if(!Array.isArray(rows)||rows.length>1000)throw Error("expected up to 1000 rows");
 const counts=new Map();for(const r of rows){const id=String(r?.id??"").trim();counts.set(id,(counts.get(id)||0)+1)}
 return rows.map(r=>{
 const id=String(r?.id??"").trim(),result=(state,stage=null)=>({id,state,stage});
 if(!id||counts.get(id)>1)return result("check_id");
 if(["won","lost","declined","replied"].includes(r.status))return result("closed");
 if(r.status!=="open"||r.consent!==true)return result("manual_only");
 const sent=day(r.sent),pause=r.pause_until?day(r.pause_until):null;
 if(!Number.isFinite(sent)||sent>now||(pause!==null&&!Number.isFinite(pause))||![0,3,7,14].includes(r.last_stage))return result("check_data");
 if(pause!==null&&pause>=now)return result("paused");
 const age=now-sent,stage=[14,7,3].find(x=>age>=x)||0;
 if(stage<=r.last_stage)return result("not_due");
 return result("review_draft",stage);
 });
}
const rows=[
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-10",
    "last_stage": 0,
    "id": "Q01"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-01",
    "last_stage": 0,
    "id": "Q02"
  },
  {
    "status": "replied",
    "consent": true,
    "sent": "2026-12-10",
    "last_stage": 0,
    "id": "Q03"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-10",
    "last_stage": 0,
    "id": "Q04",
    "pause_until": "2026-12-16"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-10",
    "last_stage": 3,
    "id": "Q05"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-02-30",
    "last_stage": 0,
    "id": "Q06"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-10",
    "last_stage": 0,
    "id": "Q07"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-10",
    "last_stage": 0,
    "id": "Q07"
  },
  {
    "status": "open",
    "consent": false,
    "sent": "2026-12-10",
    "last_stage": 0,
    "id": "Q08"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-16",
    "last_stage": 0,
    "id": "Q09"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-14",
    "last_stage": 0,
    "id": "Q10"
  },
  {
    "status": "open",
    "consent": true,
    "sent": "2026-12-07",
    "last_stage": 7,
    "id": "Q11"
  }
];
const result=triage(rows,'2026-12-15');
const expected=["review_draft:3","review_draft:14","closed:","paused:","not_due:","check_data:","check_id:","check_id:","manual_only:","check_data:","not_due:","not_due:"];
if(JSON.stringify(result.map(x=>x.state+':'+(x.stage??'')))!==JSON.stringify(expected))throw Error('fixture mismatch');
if(JSON.stringify(triage(rows,'2026-12-15'))!==JSON.stringify(result))throw Error('repeat mismatch');
console.log(JSON.stringify(result,null,2));
