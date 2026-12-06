"""Bounded, auditable business workflow. No autonomous spending or publishing."""
import hashlib,json
MODES=('offline','home','office','math','ai','home_pro')
def fingerprint(item):
    return hashlib.sha256(json.dumps(item,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
def quality(item):
    sections=item['sections']; rows=item['rows']
    issues=[]
    if len(sections)<4: issues.append('至少四节')
    if any(len(s['body'].strip())<30 for s in sections): issues.append('部分正文过短，需要补充具体操作和示例')
    if len({s['heading'].strip() for s in sections})!=len(sections): issues.append('章节标题重复')
    if len({r[0].strip() for r in rows})!=len(rows): issues.append('任务名称重复')
    if not item['limitations'].strip(): issues.append('缺少使用限制')
    if any(not r[0].strip() for r in rows): issues.append('存在空任务')
    return {'status':'需修订' if issues else '结构检查通过','issues':issues,'sections':len(sections),'rows':len(rows),'fingerprint':fingerprint(item),'note':'仅检查结构和基本完整性，不能判断原创版权、专业事实、安全性或真实市场需求；必须人工审核。'}
def options(d):
    mode=d.get('mode','offline')
    if mode not in MODES: raise ValueError('未知生产模式')
    search=d.get('search') is True
    generate=d.get('generate') is True
    if (search or (generate and mode=='ai')) and d.get('allow_external') is not True:
        raise ValueError('外部 API 可能消耗额度，必须明确允许本次调用')
    query=d.get('query','')
    if search and (not isinstance(query,str) or not 1<=len(query.strip())<=200): raise ValueError('搜索词需为1–200字')
    return {'mode':mode,'search':search,'generate':generate,'query':query.strip() if isinstance(query,str) else ''}
def plan(project,research,report):
    verified=research.get('verified_count',0)
    steps=[{'stage':'调研','action':'核实用户需求和同类价格','state':'待核实' if verified<5 else '已有人工核实来源'},
           {'stage':'商品','action':'生产具体、有执行步骤的原创数字商品','state':'已有草稿' if project.get('product') else '待生产'},
           {'stage':'质检','action':'结构检查后人工核对原创性、事实和平台规则','state':'人工已审核' if project.get('approved') else '待人工审核'},
           {'stage':'经营','action':report['decision']['action'],'state':report['decision']['status']}]
    return {'topic':project['topic'],'steps':steps,'research_queries':research['queries'],'test_price':project['price'],'evidence_count':research['count'],'verified_count':verified,'financial_basis':'经营者录入或订单快照；不预测销量、不保证利润。'}
def record(project,entry):
    project['runs']=(project.get('runs',[])+[entry])[-30:]
    return project
