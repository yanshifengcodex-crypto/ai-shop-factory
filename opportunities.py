"""Curated public-source opportunity seeds and operator-recorded commercial experiments.
A search excerpt, complaint, free competitor and paid offer are different evidence classes.
No invented order data. No spending, advertising or external publishing.
"""
from datetime import date
from decimal import Decimal, InvalidOperation
import pilot
OBSERVED='2026-12-06'
CATALOG=[
{'id':pilot.PILOT_ID,'topic':pilot.TOPIC,'audience':pilot.AUDIENCE,'problem':pilot.PROBLEM,'price':pilot.PRICE,'mode':'home_pro','priority':1,'rationale':'已有差异化离线工具样品，优先验证；未获得真实付款证据。','hypothesis':'业主愿为整改跟踪与报告付费。','sources':pilot.rows()},
{'id':'renovation-change-20261206','topic':'装修增项与预算差额管理','audience':'正在比价或施工中的装修业主','problem':'报价范围不清、临时增项与实际支出难以对账','price':19.9,'mode':None,'priority':2,'rationale':'有公开投诉调查及消费者提示，但免费预算表竞争明显。先验证增项确认、预算差额而非通用预算表。','hypothesis':'消费者愿为变更记录、增项对照与预算差额工具付费。','sources':[
{'url':'https://legalinfo.moj.gov.cn/zhfxfzzx/fzzxyw/202406/t20240604_499865.html','kind':'搜索线索','note':'2024-06公开调查报道装修临时增项争议；属于问题存在的证据，不代表资料成交。'},
{'url':'https://www.zs.gov.cn/zjj/spypaqxxgk/aqxf/xfzs/content/post_2634735.html','kind':'搜索线索','note':'中山市消费者提示的搜索摘要涉及低价套餐后续增项与费用超预算。'},
{'url':'https://htsfwb.samr.gov.cn/View?id=05895ac2-b210-4189-9973-75ac64d50b2c','kind':'平台规则','note':'官方合同示范文本含预算清单与增项约定；仅作为设计参考，不将地方示范条款当作全国统一规则。'},
{'url':'https://www.officeplus.cn/EXCEL/detail/ExcelContent-37911/','kind':'同类商品','note':'公开页面标题显示有免费装修费用预算 Excel 模板；是免费替代品，不是付费订单。'},
{'url':'https://www.gpt.com.cn/s/core-renovation-budget-checklist','kind':'同类商品','note':'公开搜索摘要显示存在AI生成装修预算对照表及积分下载方式；未验证人民币价格或订单。'}]},
{'id':'job-tracker-20261206','topic':'求职投递与面试复盘','audience':'集中投递多个岗位的求职者','problem':'多岗位投递、面试安排和复盘难以统一跟进','price':9.9,'mode':None,'priority':3,'rationale':'免费在线工具与开源模板已经较丰富。优先研究，不立即生产普通投递表。','hypothesis':'仅当面试复盘有明显差异化时才值得试销。','sources':[
{'url':'https://github.com/Dinosaur-Marr/job-application-tracker','kind':'同类商品','note':'公开仓库描述为求职投递 Excel 模板，说明免费开源替代存在；无付费证据。'},
{'url':'https://www.pandaresume.cn/job-tracker','kind':'同类商品','note':'公开页面摘要显示免费投递追踪与面试看板，已有较完整替代功能。'},
{'url':'https://www.gpt.com.cn/s/leaf-1laec4i','kind':'同类商品','note':'公开搜索摘要显示可生成带筛选的求职跟踪 Excel，未验证标价和成交。'},
{'url':'https://jinliqiuzhi.com/application-tracker.html','kind':'同类商品','note':'公开页面摘要提供可复制的校招投递记录模板；没有验证购买数据。'}]}]
def catalog():
    return [dict(x,observed=OBSERVED,paid_orders_verified=0,source_status='公开搜索线索，待人工打开核实') for x in CATALOG]
def find(oid):
    for x in catalog():
        if x['id']==oid:return x
    raise ValueError('商机不存在')
def money(value):
    if isinstance(value,bool): raise ValueError('金额无效')
    try:
        d=Decimal(str(value))
        if not d.is_finite() or not 0<=d<=100000 or d!=d.quantize(Decimal('.01')): raise ValueError('金额需为0–100000，最多两位小数')
        return int(d*100)
    except (InvalidOperation,TypeError) as exc: raise ValueError('金额无效') from exc
def integer(d,k):
    try: v=Decimal(str(d.get(k,0)))
    except InvalidOperation as exc: raise ValueError(k+'无效') from exc
    if not v.is_finite() or v!=v.to_integral_value() or not 0<=v<=1000000: raise ValueError(k+'无效')
    return int(v)
def text(d,k,n):
    v=d.get(k,'')
    if not isinstance(v,str) or not v.strip() or len(v)>n: raise ValueError(k+'无效')
    return v.strip()
def experiment(d):
    try: day=date.fromisoformat(text(d,'date',10)).isoformat()
    except ValueError as exc: raise ValueError('日期格式无效') from exc
    if day>date.today().isoformat(): raise ValueError('不能录入未来实验结果')
    out=dict(date=day,channel=text(d,'channel',50),variant=text(d,'variant',100),notes=text(d,'notes',1000))
    out.update({k:integer(d,k) for k in ('visits','trials','orders')})
    if out['trials']>out['visits'] or out['orders']>out['visits']:raise ValueError('试用和订单不得超过同口径访问量')
    out.update({k:money(d.get(k,0)) for k in ('price','budget','spend','revenue','refund')})
    if out['price']<=0 or out['refund']>out['revenue'] or (out['orders']==0 and out['revenue']!=0) or (out['orders']>0 and out['revenue']<=0):raise ValueError('成交与金额不一致')
    out['budget_exceeded']=out['spend']>out['budget']
    return out
def review(rows):
    if not rows:return {'decision':'未验证','reason':'先做用户试用与小额试销；没有实际实验记录。','visits':0,'orders':0,'net':0}
    visits=sum(r['visits'] for r in rows); orders=sum(r['orders'] for r in rows)
    net=sum(r['revenue']-r['refund']-r['spend'] for r in rows)
    over=any(r['budget_exceeded'] for r in rows)
    if over: label,reason='暂停投入','有实验超过预算；先查明成本并复核。'
    elif orders and net>0:label,reason='复验','出现正结余的自报订单；核对平台结算，再重复小规模验证。'
    elif orders:label,reason='优化成本','有成交但实验结余非正；不扩大投放。'
    elif visits>=100:label,reason='调整或淘汰','累计100次访问无订单；检查流量质量与购买理由，再考虑停止。'
    else:label,reason='继续验证','当前样本不足，不认定需求成立。'
    return {'decision':label,'reason':reason,'visits':visits,'orders':orders,'net':net/100,'basis':'仅为人工记录的独立试销实验，不加入经营总账；非预测或统计显著性结论。'}
