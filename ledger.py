"""Order snapshot import. Never imports personal customer information."""
import csv,io,re
from decimal import Decimal,InvalidOperation
FIELDS=('platform','order_id','paid','refund','fee')
def cents(value):
    try:
        d=Decimal(str(value))
        if not d.is_finite() or not 0<=d<=1000000 or d!=d.quantize(Decimal('.01')): raise ValueError('金额需为0至100万元、最多两位小数')
        return int(d*100)
    except (InvalidOperation,TypeError) as exc: raise ValueError('金额无效') from exc
def parse(raw):
    if not isinstance(raw,str) or not 0<len(raw)<=200000: raise ValueError('CSV 无效或超出大小限制')
    reader=csv.DictReader(io.StringIO(raw.lstrip('\ufeff')))
    if not reader.fieldnames or len(reader.fieldnames)!=5 or set(reader.fieldnames)!=set(FIELDS): raise ValueError('仅允许 platform,order_id,paid,refund,fee 五列；不要导入个人信息')
    out={}
    for n,row in enumerate(reader,1):
        if n>1000: raise ValueError('每批最多1000条')
        if None in row: raise ValueError('列数错误')
        platform=(row['platform'] or '').strip()
        oid=(row['order_id'] or '').strip()
        if not re.fullmatch(r'[\w .-]{1,40}',platform) or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,100}',oid): raise ValueError('平台或订单编号无效')
        paid,refund,fee=(cents(row[k]) for k in ('paid','refund','fee'))
        if paid<=0 or refund>paid: raise ValueError('只导入已付款订单快照；退款不能超过实付')
        k=platform+'|'+oid
        data={'platform':platform,'order_id':oid,'paid':paid,'refund':refund,'fee':fee}
        if k in out and out[k]!=data: raise ValueError('同批存在冲突订单，请先修正')
        out[k]=data
    if not out: raise ValueError('无订单')
    return out
def merge(project,raw,replace=False):
    # Manual historical figures and order snapshots must never count the same money.
    if not project.get('order_mode') and any(any(m.get(k,0) for k in ('orders','sales','refunds','cost','commission')) for m in project['metrics']):
        raise ValueError('该项目已有手工财务数据；请为订单对账创建独立商品项目，避免双计')
    incoming=parse(raw); current=dict(project.get('order_ledger',{}))
    added=changed=skipped=0
    for k,row in incoming.items():
        if k not in current: added+=1
        elif current[k]==row: skipped+=1; continue
        elif not replace: raise ValueError('已存在不同金额的订单；请核对最新平台快照后勾选覆盖')
        else: changed+=1
        current[k]=row
    if len(current)>20000: raise ValueError('项目订单上限20000条')
    return current,{'added':added,'updated':changed,'skipped':skipped}
def total(rows):
    rows=list(rows.values())
    return {'orders':len(rows),'sales':sum(r['paid'] for r in rows)/100,'refunds':sum(r['refund'] for r in rows)/100,'fees':sum(r['fee'] for r in rows)/100}
