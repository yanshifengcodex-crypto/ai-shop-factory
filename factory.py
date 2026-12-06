"""V0.2 local-first product templates, radar, promotion and auth."""
import base64,hmac,html,os
import pilot
from urllib.parse import urlparse
TEMPLATES={
'home':('精装房验收记录工具包',[
('验收准备','准备购房合同、交付约定、户型图、现场记录工具。按房间建立编号，将合同约定与实际观察分开记录。不要自行拆开配电箱、燃气设施或进行破坏性测试。'),
('现场观察','按入户、客厅、卧室、厨房、卫生间逐间记录墙顶地可见裂纹、渗水痕迹或损伤，以及门窗外观与开合。记录事实，不直接作未经核实的质量结论。'),
('问题台账','记录房间、位置、现象、照片编号、日期、合同依据（待核实）、反馈及复验状态。例：卧室窗框右下角有可见水迹，照片 W-01，原因待核实。'),
('复验与交付','确认整改记录、期限及复验安排。核对整改前后照片，保存书面沟通。涉及结构、水电、燃气安全的事项委托专业人员。')],['核对合同约定','观察入户门','观察墙顶地','观察门窗','记录渗水痕迹','复验整改']),
'office':('项目进度与预算工具包',[
('项目定义','写明交付物、负责人、验收条件与预算上限。将工作分解为一至三天可验证的任务。例：完成商品预览页，并核对手机端效果。'),
('任务跟踪','记录任务、状态、截止日期、依赖、阻塞原因和下一步。每周对比计划和实际完成数。'),
('预算管理','记录预计支出和实际支出，包括平台手续费、订阅费及素材授权，单独统计人工时间。未到账收入不能计作现金。'),
('经营复盘','汇总完成数、逾期数、预算差额和未解决风险。每轮只选择一个变量作可验证的改进实验。')],['确定验收条件','建立任务清单','确定预算上限','记录实际支出','检查阻塞','周度复盘']),
'math':('20以内加减法练习包',[
('学习方法','先用画圆圈表示数量，再增加或划掉相应数量。请成人陪同，不使用幼儿可吞咽的小物件。'),
('加法练习','计算：2+3，4+5，6+2，7+4，8+6，9+5，10+7，12+6。尝试凑十法。'),
('减法练习','计算：5-2，9-4，8-6，11-7，14-8，14-9，17-10，18-12。把减法和加法联系起来。'),
('答案与复习','加法：5，9，8，11，14，14，17，18。减法：3，5，2，4，6，5，7，6。记录错题，隔天复习，不以速度评价孩子。')],['完成加法','完成减法','对照答案','记录错题','隔日复习'])}
TEMPLATES['home_pro']=pilot.HOME_PRO

def template_product(p,key):
    if key not in TEMPLATES: raise ValueError('模板不存在')
    title,sections,rows=TEMPLATES[key]
    return dict(title=p['topic']+' · '+title,summary='适用人群：'+p['audience']+'。提供具体原创练习或记录内容。',sections=[dict(heading=h,body=b) for h,b in sections],rows=[[r,'待完成','',''] for r in rows],marketing='面向'+p['audience']+'的'+title+'，包含实用步骤与记录清单。先看免费体验版，再决定是否购买。',limitations='固定领域原创示例，需人工核对适配性和内容；不提供专业认证或效果保证。')
def radar(p,base):
    ev=p['evidence']; unique={x['url'] for x in ev}; verified=[x for x in ev if x.get('verified')]
    prices=[x['observed_price'] for x in verified if x.get('observed_price') is not None]
    demand=len({x['url'] for x in verified if x['kind']=='用户需求'})
    base.update(unique_sources=len(unique),verified_count=len({x['url'] for x in verified}),verified_demand=demand,price_range=[min(prices),max(prices)] if prices else None,decision='验证真实付费' if demand>=3 and len({x['url'] for x in verified})>=5 else '继续收集并人工核验',queries=[p['topic']+' 资料 模板 价格',p['problem']+' 怎么解决',p['topic']+' 用户需求 评价',p['topic']+' 平台 原创规则'],note='覆盖度不是成功概率；价格仅来自人工核验的观察记录，非市场平均价。')
    return base
def link_data(d):
    if d.get('platform') not in ('夸克','百度','UC','迅雷','其他'): raise ValueError('网盘类型无效')
    u=d.get('url','')
    if not isinstance(u,str) or len(u)>1500: raise ValueError('链接无效')
    q=urlparse(u)
    if q.scheme!='https' or not q.hostname or q.username or q.password: raise ValueError('需要合法 HTTPS 推广链接')
    if d.get('authorized') is not True: raise ValueError('请核实推广授权和资源版权')
    return dict(platform=d['platform'],url=u,authorized=True,note='人工登记；未核实归因、佣金或平台授权')
def cover_svg(item):
    lines=[html.escape(item['title'][i:i+16]) for i in range(0,min(len(item['title']),64),16)]
    title=''.join(f'<text x="70" y="{240+i*65}" font-size="45" font-weight="700">{v}</text>' for i,v in enumerate(lines))
    return '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#f5f2e9"/><rect x="40" y="40" width="820" height="1120" rx="26" fill="#fff" stroke="#173f38" stroke-width="2"/><g font-family="sans-serif" fill="#173f38"><text x="70" y="150" font-size="28">原创数字商品 / PRODUCT KIT</text>'+title+'<rect x="70" y="700" width="760" height="280" rx="20" fill="#e3eee6"/><text x="100" y="790" font-size="34">实用步骤 · 清单 · 记录模板</text><text x="100" y="880" font-size="28">先体验，再决定是否购买</text><text x="70" y="1090" font-size="25">AI SHOP FACTORY</text></g></svg>'
def authorized(header,env=None):
    env=os.environ if env is None else env
    password=env.get('SHOP_PASSWORD','')
    cloud=bool(env.get('RAILWAY_ENVIRONMENT_ID') or env.get('SHOP_REQUIRE_AUTH')=='1')
    if not password: return not cloud
    if not isinstance(header,str) or not header.startswith('Basic '): return False
    try: raw=base64.b64decode(header[6:],validate=True)
    except (ValueError,TypeError): return False
    return hmac.compare_digest(raw,('shop:'+password).encode())
