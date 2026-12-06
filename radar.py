"""Evidence ingestion, optional real search and decision support. No scraping."""
import csv, io, json, os, re
from decimal import Decimal, InvalidOperation
from urllib.parse import urlparse, urlunparse
from urllib.request import Request, urlopen

KINDS={'同类商品','用户需求','平台规则','价格证据','搜索线索'}
def url_key(value):
    if not isinstance(value,str) or len(value)>1000: raise ValueError('URL 无效')
    value=value.strip(); p=urlparse(value)
    if p.scheme not in ('http','https') or not p.hostname or p.username or p.password: raise ValueError('仅支持公开 HTTP(S) 来源')
    return urlunparse((p.scheme.lower(),p.netloc.lower(),p.path or '/',p.params,p.query,''))

def price(value):
    if value is None or value=='': return None
    if isinstance(value,bool): raise ValueError('价格无效')
    try:
        d=Decimal(str(value))
        if not d.is_finite() or not 0<=d<=100000: raise ValueError('价格无效')
        return float(d.quantize(Decimal('.01')))
    except InvalidOperation as exc: raise ValueError('价格无效') from exc

def normalize(row, stamp):
    if not isinstance(row,dict): raise ValueError('证据必须为对象')
    u=url_key(row.get('url'))
    note=row.get('note',''); kind=row.get('kind','搜索线索')
    if not isinstance(note,str) or not note.strip() or len(note)>1500: raise ValueError('观察记录长度应为1–1500字')
    if kind not in KINDS: raise ValueError('来源类型无效')
    return dict(url=u,note=note.strip(),kind=kind,date=stamp,verified=False,observed_price=price(row.get('observed_price')))

def parse_csv(raw):
    if not isinstance(raw,str) or len(raw)>100000: raise ValueError('CSV 太大或格式无效')
    try:
        reader=csv.DictReader(io.StringIO(raw.lstrip('\ufeff')))
        if not reader.fieldnames or not {'url','kind','note'}<=set(reader.fieldnames): raise ValueError('CSV 必须包含 url,kind,note 列')
        rows=[]
        for r in reader:
            if None in r: raise ValueError('CSV 存在多余列，请检查引号')
            rows.append(r)
            if len(rows)>100: raise ValueError('每次最多导入100条')
        if not rows: raise ValueError('没有证据')
        return rows
    except csv.Error as exc: raise ValueError('CSV 格式无效') from exc

def merge(existing, rows, stamp):
    if not isinstance(rows,list) or not 1<=len(rows)<=100: raise ValueError('每次导入1–100条证据')
    # Validate whole batch before any change. Imported data always unverified.
    normalized=[normalize(row,stamp) for row in rows]
    seen={url_key(e['url']) for e in existing}
    added=[]
    for row in normalized:
        if row['url'] not in seen:
            seen.add(row['url']); added.append(row)
    if len(existing)+len(added)>2000: raise ValueError('每个商品最多2000条证据')
    return existing+added,len(added)

def search(query, key=None, opener=urlopen):
    key=key or os.getenv('SHOP_SEARCH_KEY','')
    if not key: raise ValueError('尚未配置搜索 API；可使用 CSV 导入，无需付费')
    if not isinstance(query,str) or not 1<=len(query.strip())<=200: raise ValueError('检索词长度应为1–200字')
    body=json.dumps({'query':query.strip(),'max_results':5,'search_depth':'basic','include_answer':False,'include_raw_content':False}).encode()
    req=Request('https://api.tavily.com/search',data=body,headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'},method='POST')
    try:
        with opener(req,timeout=20) as res:
            payload=json.loads(res.read(500000))
        results=payload.get('results',[])
        if not isinstance(results,list): raise ValueError('响应结构异常')
        rows=[]
        for item in results[:5]:
            if not isinstance(item,dict): continue
            try:
                url=url_key(item.get('url'))
                title=str(item.get('title') or '')[:200]
                snippet=str(item.get('content') or '')[:1100]
                if title or snippet: rows.append(dict(url=url,kind='搜索线索',note=(title+'：'+snippet).strip()))
            except ValueError: continue
        if not rows: raise ValueError('没有可导入的搜索结果')
        return rows
    except Exception as exc:
        raise ValueError('搜索失败或无有效结果，请核对配置、额度及服务状态；未写入虚构数据') from exc

def decision(project,report):
    # Financial numbers are operator-entered, not third-party market data.
    views=report.get('views',0); orders=report.get('orders',0); net=report.get('net',0)
    verified=len({url_key(e['url']) for e in project['evidence'] if e.get('verified') and e.get('kind')=='用户需求'})
    if orders and net>0: status,action='初步盈利','核对真实结算及退款，针对同一商品再做一轮小规模复验'
    elif orders: status,action='有订单但未盈利','检查定价、平台费用与获客成本，控制投入'
    elif views>=100: status,action='有曝光未成交','检查购买理由和预览，修改单一变量后复测'
    elif verified>=3: status,action='可验证付费','发布合法商品并小规模测试，不预设销量'
    else: status,action='证据不足','收集真实需求证据及同类价格，再决定是否制作'
    return {'status':status,'action':action,'basis':'阈值为经营实验规则，不是统计显著性或收益预测；收入数据由经营者录入。'}
