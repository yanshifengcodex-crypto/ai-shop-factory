"""Read-only daily production evidence evaluation. No network or database writes."""
import json
from collections import Counter
from datetime import date, timedelta, datetime, timezone

FIRST = date(2026, 12, 9)
BEIJING = timezone(timedelta(hours=8))

def due_days(now):
    """Seven-day receipt window; first historical package is due immediately.
    New daily runs are expected by 10:00 Beijing; this is an acceptance cutoff,
    not a claim that the agent actually executed at that time."""
    today = now.date()
    end = today if now.hour >= 10 or today == FIRST else today-timedelta(days=1)
    start = max(FIRST, today-timedelta(days=6))
    return [(start+timedelta(days=i)).isoformat() for i in range(max(0,(end-start).days+1))]

def load_daily_manifests(day, root):
    packages = {}
    for track, folder in (('editorial', 'inbox'), ('material', 'material-inbox')):
        path = root / folder / (day + '.json')
        try:
            packages[track] = json.loads(path.read_text(encoding='utf-8'))
        except FileNotFoundError:
            continue
        except (OSError, ValueError, RecursionError):
            packages[track] = None
    return packages


def evaluate_day(day, packages, skill_status, material_status, editorial, benefits, goods, now, radar_catalog=False):
    result = {'day':day,'tracks':{},'passed':False}
    start = int(datetime.fromisoformat(day+'T00:00:00+08:00').timestamp())
    for key,status in [('editorial',skill_status),('material',material_status)]:
        if key not in packages:
            result['tracks'][key]={'state':'manifest-missing','passed':False}
            continue
        pack = packages[key]
        if not isinstance(pack,dict) or pack.get('day')!=day or pack.get('published') is not False or pack.get('state')!='review-required':
            result['tracks'][key]={'state':'manifest-invalid','passed':False}
            continue
        try:
            if key=='editorial':
                es,bs,material = pack['editorial'],pack['benefits'],pack['material']
                if not isinstance(es,list) or not isinstance(bs,list) or (material is not None and not isinstance(material,dict)):
                    raise TypeError('invalid editorial manifest collections')
                ms=[material] if material is not None else []
                expected={'editorial':len(es),'benefits':len(bs),'materials':len(ms)}
                matches = all(any(x.get('title')==y['title'] and x.get('source')==y['source'] for x in editorial) for y in es) and (radar_catalog or all(any(x.get('title')==y['title'] and x.get('source')==y['source'] for x in benefits) for y in bs))
            else:
                sources,ms,collections=pack['sources'],pack['materials'],pack['collections']
                if not all(isinstance(rows,list) for rows in (sources,ms,collections)):
                    raise TypeError('invalid material manifest collections')
                expected={'sources':len(sources),'materials':len(ms),'awaiting_files':len(collections)}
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
    if radar_catalog:
        result['benefit_catalog']='freebie-radar; historical packages verified for ingestion only'
    result['passed']=all(result['tracks'][key]['passed'] for key in ('editorial','material'))
    return result


def evaluate_operating_records(day, root):
    """Check durable plan/result coverage, not the truth of reported research or income."""
    from ops_agent.knowledge_plan import read, validate_plan, validate_result
    plan_path=root/'plans'/(day+'.json')
    result_path=root/'plan-results'/(day+'.json')
    daily_path=root/'daily'/(day+'.md')
    evidence={'plan_saved':plan_path.is_file(),'result_saved':result_path.is_file(),'daily_record_saved':daily_path.is_file(),'passed':False,'truth_verified':False}
    if not all(evidence[k] for k in ('plan_saved','result_saved','daily_record_saved')):
        evidence['state']='plan-result-or-daily-record-missing'
        return evidence
    try:
        plan=read(plan_path);result=read(result_path)
        validate_plan(plan);validate_result(result,plan)
        if plan['day']!=day or not daily_path.read_text(encoding='utf-8').strip():raise ValueError('record day or daily text invalid')
    except (OSError,ValueError,TypeError,KeyError,AttributeError) as exc:
        evidence['state']='record-structure-invalid'
        # Only fixed validator messages; never expose arbitrary input or URLs.
        known={'invalid metrics','invalid list','invalid text','invalid public evidence URL','invalid header','invalid day','invalid/duplicate task id','invalid track','invalid delivery mode','expected 3..8 tasks','both revenue tracks and review required','day mismatch','result must cover each task','invalid task result','invalid metric','observed provider metrics need evidence references','record day or daily text invalid','input too large'}
        evidence['validation_error']=str(exc) if isinstance(exc,ValueError) and str(exc) in known else type(exc).__name__
        return evidence
    evidence['state']='record-structure-valid-not-truth-verified'
    evidence['passed']=True
    evidence['task_states']={state:sum(r['state']==state for r in result['results']) for state in ('completed','blocked','partial','no-qualified-content')}
    return evidence


def daily_coverage(report):
    """Verify the report includes each date due at the recorded Beijing cutoff."""
    expected = []
    try:
        evaluated_at = datetime.fromisoformat(report.get('daily_evaluated_at'))
        if evaluated_at.utcoffset() is not None:
            expected = due_days(evaluated_at.astimezone(BEIJING))
    except (TypeError, ValueError, OverflowError):
        pass

    rows = report.get('daily_content_acceptance')
    counts = Counter()
    failed_days = []
    invalid_rows = 0
    for row in rows if isinstance(rows, list) else ():
        day = row.get('day') if isinstance(row, dict) else None
        try:
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError
        except (TypeError, ValueError):
            invalid_rows += 1
            continue
        counts[day] += 1
        if row.get('passed') is not True and day not in failed_days:
            failed_days.append(day)

    missing = [day for day in expected if day not in counts]
    unexpected = sorted(counts.keys() - set(expected)) if expected else []
    duplicates = sorted(day for day, count in counts.items() if count > 1)
    return {
        'complete': bool(expected) and not (invalid_rows or missing or unexpected or duplicates),
        'expected_days': expected,
        'missing_days': missing,
        'unexpected_days': unexpected,
        'duplicate_days': duplicates,
        'invalid_rows': invalid_rows,
        'failed_days': failed_days,
    }


def release_gate(report, require_material, expected_skill_release=None):
    """Separate strict daily acceptance from proven public route observations."""
    if report.get('public_routes_verified') is not True:
        return False
    if expected_skill_release:
        skill=report.get('skill_production')
        if not isinstance(skill,dict) or (skill.get('reviewed_release') or {}).get('id')!=expected_skill_release or skill.get('database_verified') is not True or skill.get('public_verified') is not True:
            return False
    if not require_material:
        return True
    coverage = daily_coverage(report)
    material = report.get('material_v2')
    return (
        coverage['complete'] and not coverage['failed_days']
        and isinstance(material, dict)
        and material.get('diagnostics_deployed') is True
        and material.get('business_state') == 'passed'
    )

if __name__=='__main__':
    import argparse
    from pathlib import Path
    p=argparse.ArgumentParser(description='Validate the strict gate from this run’s actual report.')
    p.add_argument('--report',type=Path,required=True)
    p.add_argument('--config',type=Path,default=Path('cloudflare/wrangler.jsonc'))
    a=p.parse_args()
    config=json.loads(a.config.read_text(encoding='utf-8'))
    required=config['vars'].get('SHOP_SKILL_MATERIAL_INBOX')=='1'
    report=json.loads(a.report.read_text(encoding='utf-8'))
    passed=release_gate(report,required,config['vars'].get('SHOP_SKILL_RELEASE'))
    coverage = daily_coverage(report)
    failed_days = sorted(set(coverage['failed_days']) | set(coverage['missing_days']))
    print(json.dumps({
        'strict_release_passed': passed,
        'public_routes_verified': report.get('public_routes_verified') is True,
        'historical_skill_acceptance': (report.get('skill_production') or {}).get('database_verified'),
        'failed_days': failed_days,
        'daily_coverage': coverage if required else None,
    }, ensure_ascii=False), flush=True)
    raise SystemExit(0 if passed else 1)
