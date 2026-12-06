"""Operator-imported platform statement snapshots. Not a platform API."""
import csv,io,re
from ledger import cents
FIELDS=('platform','settlement_id','status','amount')
PLATFORMS={'夸克','百度','UC','迅雷','其他'}
STATUSES={'pending','settled','cancelled'}
def parse(raw):
    if not isinstance(raw,str) or not 0<len(raw)<=200000:raise ValueError('CSV 无效或超出大小限制')
    reader=csv.DictReader(io.StringIO(raw.lstrip('\ufeff')))
    if not reader.fieldnames or len(reader.fieldnames)!=4 or set(reader.fieldnames)!=set(FIELDS):raise ValueError('CSV 必须且仅包含 platform,settlement_id,status,amount；金额人民币')
    out={}
    for i,r in enumerate(reader,1):
        if i>1000:raise ValueError('每批最多1000行')
        if None in r:raise ValueError('CSV 列数错误')
        platform=(r['platform'] or '').strip();sid=(r['settlement_id'] or '').strip();status=(r['status'] or '').strip()
        if platform not in PLATFORMS or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}',sid) or status not in STATUSES:raise ValueError('平台、项目归属结算编号或状态无效')
        amount=cents(r['amount'])
        if status=='cancelled' and amount!=0:raise ValueError('取消记录金额必须为0')
        k=platform+'|'+sid;row=dict(platform=platform,settlement_id=sid,status=status,amount=amount)
        if k in out and out[k]!=row:raise ValueError('同批编号冲突')
        out[k]=row
    if not out:raise ValueError('无结算记录')
    return out
def merge(project,raw,all_projects,replace=False):
    if not project.get('commission_mode') and any(m.get('commission',0) for m in project['metrics']):raise ValueError('已有手工佣金；请使用独立项目避免重复入账')
    incoming=parse(raw);existing=dict(project.get('commission_ledger',{}));stats=dict(added=0,updated=0,skipped=0)
    others={k for p in all_projects if p['id']!=project['id'] for k in p.get('commission_ledger',{})}
    for k,row in incoming.items():
        if k in others:raise ValueError('结算编号已属于另一商品；不得跨商品重复计入')
        if k not in existing:stats['added']+=1
        elif existing[k]==row:stats['skipped']+=1;continue
        elif not replace:raise ValueError('结算快照发生变化；核对最新账单后才可允许覆盖')
        else:stats['updated']+=1
        existing[k]=row
    if len(existing)>20000:raise ValueError('项目结算记录达到上限')
    return existing,stats
def totals(rows):
    values=list(rows.values())
    return {'settled':sum(r['amount'] for r in values if r['status']=='settled')/100,'pending':sum(r['amount'] for r in values if r['status']=='pending')/100,'records':len(values)}
