# 四个知识矿藏拆解为可执行副业任务（预研）
2026-12-09 北京时间；用户要求读完能做。状态 research-only，未投递/上架；不覆盖今日已入库清单。以下是原创设计，不是来源仓库声称的成功案例；没有实际工具运行、客户、账户、招聘投递或收入。四个来源不是全部可直接商用的材料。

## A AI Money Maker Handbook → 报价咨询整理服务
来源：https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/README.md ，具体案例入口 https://github.com/XiaomingX/ai-money-maker-handbook/blob/main/程序员的副业赚钱宝典/ch0443.md （图文创作工具需求验证线索，不直接背书报价咨询方案）。原创设计：先找一个愿意协助的摄影师/设计师，问每周咨询数、重复问题与手工整理耗时。今天不用做SaaS。
1. 用本地表格新建列 id、服务、预算、日期、状态、待确认问题。输入三个虚构咨询：A01 海报 300 元 12-15；A02 摄影 预算未知 12-16；A03 海报 500 元 日期未知。输出应分别是待报价、待确认预算、待确认日期。
2. 先手工整理三条，再使用下一节的自动化；保留原始文本并确认缺项不自动承诺报价或交期。目标交付物：咨询记录表、规则说明、三组试例、异常处理说明。
3. 经同意展示给一个潜在使用者，询问“你每周需要整理多少咨询？我可以用虚构数据演示一个归类清单，你是否愿意看看？无需提供客户信息。”若对方不愿意，停止，不群发。
4. 让对方用自己的非敏感样例估算节省时间。预算建议：有电脑且不用额外软件时新增费用0元；45–90分钟。报价示例仅为假设：自定时薪100元、2小时交付加1小时修改预留，基础试报价300元，列明不含服务器、付费API、长期维护。只有双方确认范围/成本后才报价，不声称已成交。
验收：三条均正确分类，未知字段不被补造，使用者确认是否有价值；没有重复需求或许可不明则不投入付费。

## B n8n → 30–60分钟做一个咨询分类工作流（完整跟做样稿）
来源：https://github.com/n8n-io/n8n ，https://github.com/n8n-io/n8n/blob/master/docker/images/n8n/README.md ，https://docs.n8n.io/code/cookbook/code-node/ ，https://github.com/n8n-io/n8n-docs/blob/main/docs/n8n-community-license/README.md 。n8n 是 fair-code 而非无限制商用开源；许可咨询/支持与收费托管区分。已有 Docker、能拉官方镜像、仅本地练习时预计新增软件费用0，实际下载/设备/许可仍需核对。
1. 在终端执行 `docker volume create n8n_data`，再执行：
```sh
docker run --rm -it --name sidedo-n8n-demo -p 127.0.0.1:5678:5678 -v n8n_data:/home/node/.n8n docker.n8n.io/n8nio/n8n
```
仅绑定本机，打开 http://localhost:5678；按界面创建本地管理员账号，勿输入真实客户数据。若端口占用换宿主端口5679；镜像下载失败停止，核对官方镜像与网络，不使用未知镜像。首次拉取版本不固定，正式发布前记录并复验实际版本。
2. 新建 workflow，添加 Manual Trigger，连接 Code 节点。语言 JavaScript，运行模式 Run Once for All Items；先粘贴：
```js
return [
 {json:{id:'A01',service:'海报',budget:300,date:'2026-12-15'}},
 {json:{id:'A02',service:'摄影',budget:null,date:'2026-12-16'}},
 {json:{id:'A03',service:'海报',budget:500,date:null}}
];
```
执行节点，预期输出3个 items。再接第二个 Code 节点，同样模式，粘贴：
```js
return $input.all().map(({json:x})=>({json:{
 ...x, status: !x.service ? '待确认服务' :
 !Number.isFinite(x.budget)||x.budget<=0 ? '待确认预算' :
 !x.date ? '待确认日期' : '待报价'
}}));
```
3. 点 Execute workflow；检查3条分别得到待报价、待确认预算、待确认日期。若第二节点未执行，确认连线及第一节点输出；若出现异常，检查实际字段类型。把A01 budget改成0重跑，预期待确认预算；恢复原样。不要发布/激活工作流或接真实邮件、表单。只在本地截图、记录实际版本及结果。导出工作流 JSON 前清理凭据、个人信息。停止容器后保留本地 volume；不提供收费托管。
4. 最终交付：工作流JSON、三条样例及结果、规则说明和改造需求清单；可扩展至用户授权的咨询表单，但需独立复查权限和数据安全。此次只验证逻辑练习，未执行 Docker/n8n 或外部节点。先试做一次再询问用户真实需求，不承诺客户或收益。

## C Awesome Remote Job → 筛出5个自己真正能申请的远程职位
来源：https://github.com/lukasz-madon/awesome-remote-job/blob/master/README.md ，其 Job boards/aggregators 包含 We Work Remotely、Remote OK 等。入口 https://weworkremotely.com/ 和 https://remoteok.com/ 为目录列出的站点；此次不声称具体岗位正在招聘或接受中国申请，正式发布前打开实际岗位页面再核对。
1. 写清工作类型（如中文内容编辑/后端开发）、英语水平、时区重叠、国家/地区、合同类型及期望。打开一个招聘站，搜索实际技能关键词；记录原始招聘详情，不只看聚合标题。
2. 建表：岗位URL、公司官网、发布时间、允许工作国家、时区、必需技能、雇佣/承包关系、报酬是否公开、官方申请入口、状态。筛除国家不适用/已关闭/需要预付费/身份不明。目标5条；若不足就记实际数量，不编造。
3. 为一个匹配岗位准备英文三句简介（真实技能、一个可验证的成果、可重叠时间）和与职位相关的自有样例链接；不要虚构工作经历。经自己确认后在雇主认可的渠道提交一次申请。此处未执行投递。
4. 验收：每条实际可申请职位有雇主原页与地域条件；保存申请状态与日期。七日后按实际回复率复盘，没回复也不是失败证明。避免发送证件、押金、验证码或支付招聘费用。工作资格、税务和合同按实际所在地核对。预算：已有电脑时可先不购买课程或会员。

## D Awesome → 本地录音转写与字幕交付的小实验
来源：https://github.com/sindresorhus/awesome/blob/main/readme.md → https://github.com/sindresorhus/awesome-whisper → https://github.com/openai/whisper 。Awesome 是目录，应从实际工具和官方使用文档继续深挖，而非列出数百工具。拟用场景：个人播客/课程作者把授权录音变成可编辑文字与SRT。
1. 先用自己的30秒录音做样例，不用客户录音；安装兼容 Python、FFmpeg，按 Whisper 官方 README 核验安装与模型依赖。创建隔离虚拟环境，执行 `python -m pip install -U openai-whisper`（需要网络和磁盘）。
2. 命令示例：`whisper demo.wav --model tiny --language Chinese --output_format srt --output_dir output`；第一次需下载模型，实际版本、内存、执行时间待核验。输出预期 output/demo.srt；若命令找不到/FFmpeg 缺失，核对环境和官方安装说明，不下载未知二进制。该命令为待实测设计，未运行。
3. 手工回听并修改字幕，检查专有名词与时间戳。验收：30秒录音的每一段可对应原音、人工标记无法确认处，字幕时间顺序正确；不能保证原始准确率。交付 SRT、修订说明及实际耗时。只在同意范围内处理/保存录音，不上传私密数据；正式承接收费项目需核验模型/代码/素材许可与数据规则。
4. 先把样例展示给一名自愿协助的创作者，问是否有反复转写需求；不购买显卡或服务之前先核对耗时、成本与质量。没有实际需求就暂停。

## 后续
以上作为候选研究与编辑标准输入，下一轮按资源与时效选取1–2个做更深验证，不要求四份都发布。页面可完整阅读，实际可导入的JSON、SRT样例等合法文件可选附件；未运行/未上传不标已交付。不得覆盖12月9日已投递清单。
