"""Evidence-based portfolio comparison and bounded batch search."""
import radar
def queries(d):
    raw=d.get('queries')
    if not isinstance(raw,list) or not 1<=len(raw)<=3:raise ValueError('每次允许1–3个搜索词')
    out=[]
    for q in raw:
        if not isinstance(q,str) or not 1<=len(q.strip())<=200:raise ValueError('搜索词长度需为1–200字')
        if q.strip() not in out:out.append(q.strip())
    if d.get('allow_external') is not True:raise ValueError('请确认本次外部搜索可能消耗额度')
    return out
def scan(existing,d,stamp,search=None):
    search=search or radar.search
    merged=list(existing);steps=[]
    for q in queries(d):
        try:
            found=search(q)
            merged,n=radar.merge(merged,found,stamp)
            steps.append({'query':q,'state':'completed','added':n})
        except ValueError:
            steps.append({'query':q,'state':'failed','added':0})
            break # no further spending after provider/validation failure
    return merged,steps
def portfolio(projects,research,report,review):
    cards=[]
    for p in projects:
        r=research(p);m=report(p);e=review(p.get('experiments',[]))
        verified=r['verified_count'];demand=r.get('verified_demand',0)
        if e['decision']=='暂停投入':priority=0;stage='暂停投入'
        elif m['orders']>0 and m['net']>0:priority=4;stage='已录入正结余订单，待核对结算'
        elif e['orders']>0:priority=3;stage='已有试销订单记录，待复验'
        elif demand>=3 and verified>=5:priority=2;stage='具备小额验证条件'
        else:priority=1;stage='证据不足，继续调研'
        cards.append(dict(id=p['id'],topic=p['topic'],stage=stage,verified=verified,demand=demand,orders=m['orders'],net=m['net'],experiment_orders=e['orders'],priority=priority))
    return sorted(cards,key=lambda c:(-c['priority'],-c['demand'],-c['verified'],c['topic']))
