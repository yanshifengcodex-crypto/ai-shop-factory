"""Read-only daily production evidence evaluation. No network or database writes."""
from datetime import date, timedelta, datetime, timezone

FIRST = date(2026, 12, 9)

def due_days(now):
    """Seven-day receipt window; first historical package is due immediately.
    New daily runs are expected by 10:00 Beijing; this is an acceptance cutoff,
    not a claim that the agent actually executed at that time."""
    today = now.date()
    end = today if now.hour >= 10 or today == FIRST else today-timedelta(days=1)
    start = max(FIRST, today-timedelta(days=6))
    return [(start+timedelta(days=i)).isoformat() for i in range(max(0,(end-start).days+1))]

def evaluate_day(day, packages, skill_status, material_status, editorial, benefits, goods, now):
    result = {'day':day,'tracks':{},'passed':False}
    start = int(datetime.fromisoformat(day+'T00:00:00+08:00').timestamp())
    for key,status in [('editorial',skill_status),('material',material_status)]:
        pack = packages.get(key)
        if not isinstance(pack,dict) or pack.get('day')!=day or pack.get('published') is not False or pack.get('state')!='review-required':
            result['tracks'][key]={'state':'manifest-missing-or-invalid','passed':False}
            continue
        try:
            if key=='editorial':
                es,bs,ms = pack['editorial'],pack['benefits'],[pack['material']] if pack['material'] is not None else []
                expected={'editorial':len(es),'benefits':len(bs),'materials':len(ms)}
                matches = all(any(x.get('title')==y['title'] and x.get('source')==y['source'] for x in editorial) for y in es) and all(any(x.get('title')==y['title'] and x.get('source')==y['source'] for x in benefits) for y in bs)
            else:
                es,bs,ms=[],[],pack['materials']
                expected={'sources':len(pack['sources']),'materials':len(ms),'awaiting_files':len(pack['collections'])}
                matches=True
            matches=matches and all(any(x.get('id')==y['id'] and x.get('title')==y['kit']['title'] for x in goods) for y in ms)
        except (KeyError,TypeError,AttributeError):
            result['tracks'][key]={'state':'manifest-invalid','passed':False}
            continue
        receipt=next((r for r in status.get('runs',[]) if r.get('day')==day),None) or {}
        count=sum(expected.values())
        checked=receipt.get('checked')
        fresh=isinstance(checked,int) and start<=checked<=now+300
        expected_state='stored-draft' if count else 'no-qualified-content'
        ingested=status.get('enabled') is True and fresh and receipt.get('state')==expected_state and receipt.get('skipped')==0 and all(receipt.get(k)==v for k,v in expected.items())
        # Metadata-only collections have not proved actual file delivery.
        pending_files=expected.get('awaiting_files',0)>0
        state='not-ingested' if not ingested else 'awaiting-review-or-publication' if not matches else 'file-delivery-unverified' if pending_files else 'no-qualified-content' if not count else 'passed'
        result['tracks'][key]={'state':state,'passed':state in ('passed','no-qualified-content'),'expected':expected,'receipt_state':receipt.get('state'),'checked':checked,'public_verified':matches and ingested}
    result['passed']=all(result['tracks'][key]['passed'] for key in ('editorial','material'))
    return result
