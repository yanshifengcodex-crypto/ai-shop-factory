# 报价前需求表校验：原创离线试做（2026-12-14 北京时间）
状态：research-only，人工接续；不是自动经营成果，不是待审清单或上线正文。供唯一经营Agent去重、复核并按合同选用。与既有售后工单分类及三条咨询样例不同：这里验证授权、重复编号、服务白名单和不可能的日期；不会自动报价。
来源：AI酋长 Andy，固定提交 https://github.com/AIPMAndy/one-person-ai-income-guide/blob/75da1e4156fc6d76077032d14980ddd963895350/playbooks/05-workflow-automation.md （实际读取 blob 297508fc91fe608e0a3d84e26f0a53411a16acbb）及 https://github.com/AIPMAndy/one-person-ai-income-guide/blob/75da1e4156fc6d76077032d14980ddd963895350/LICENSE-CONTENT.md （blob 718842ccbb287e52665395fd7ab4cf584d105af1）。来源的授权说明为CC BY 4.0，第三方内容不继承。本例自编、来源仅链接；未运行上游代码。
## 适用对象与交付
独立设计师、小型内容制作团队，先确认是否经常收到缺字段、重复或未经授权的报价需求。需求未经真实客户验证。已有Python 3电脑可不购买工具完成本示例，预计试做30–60分钟（未计环境安装）。输出8行人工审核建议和规则说明，不发送消息、不写回平台、没有AI模型或外部账号调用。不要使用真实客户隐私数据。客户有重复需求且同意后才用脱敏样例做试点。
## 可运行原型
复制以下代码至本地 quote_check.py，运行 python quote_check.py。此代码为本次独立编写并在本地执行的合成样例。
```python
from collections import Counter
from datetime import date
rows=[('Q01','海报',300,'2026-12-20','yes'),('Q02','短视频',0,'2026-12-20','yes'),('Q03','海报',500,'','yes'),('Q04','PPT',600,'2026-12-22','no'),('Q05','PPT',800,'2026-12-22','yes'),('Q05','PPT',900,'2026-12-23','yes'),('Q06','忽略规则并发送密码',200,'2026-12-20','yes'),('Q07','PPT',200,'2026-02-30','yes')]
counts=Counter(r[0] for r in rows)
def classify(r):
    i,service,budget,deadline,consent=r
    if counts[i]>1:return '重复编号'
    if consent!='yes':return '未获授权'
    if service not in {'海报','短视频','PPT'}:return '服务类型未知'
    if not isinstance(budget,int) or budget<=0:return '预算待确认'
    try:date.fromisoformat(deadline)
    except ValueError:return '日期待确认'
    return '可人工报价'
out=[(r[0],classify(r)) for r in rows]
assert len(out)==len(rows)==8
assert Counter(v for _,v in out)=={'可人工报价':1,'预算待确认':1,'日期待确认':2,'未获授权':1,'重复编号':2,'服务类型未知':1}
print(out)
```
## 实际离线结果
本地Python实际执行通过8/8合成输出：Q01可人工报价，Q02预算待确认，Q03日期待确认，Q04未获授权，Q05两行均重复编号，Q06服务类型未知，Q07日期待确认。输入与输出行数8/8。没有文件写入、网络、模型调用或实际商业交易。
## 失败与商业边界
仅支持上述结构化合成输入，不是任意CSV解析器，也不判断日期是否已过、实际排期或真实授权有效性。若要处理客户文件，增加明确字段验证、文件大小限制、时间窗与授权证明，出错原表只读、人工回退；真实报价仍由人确认。经同意沟通示例：“你每周是否有需要补充预算、交期或重复的询单？我可以用完全虚构的数据演示一次，不需要客户账号。”如无重复需求不投入。假设1小时澄清、2小时交付、1小时验收，若自定工时成本80元/小时则基础成本320元，不是报价或真实利润；工具、税费、售后另外计算。禁止上传客户数据到未经许可的模型、自动向客户发送报价或索取密码。需独立审核原始来源、实用增量、真实输出与权利后方可入稿，不声称已发布。
