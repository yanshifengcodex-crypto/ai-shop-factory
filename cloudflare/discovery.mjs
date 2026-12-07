// Unified discovery is a public, bounded index. Never read user records or private drafts.
import {PRODUCTS,initCustomers} from './customer.mjs';
import {listGoods} from './goods.mjs';
import {initEditorial} from './editorial.mjs';
import {publicBenefits} from './benefits.mjs';
const seed=[
 ['intel-1','网盘 Skill：资料整理能否变成持续交付服务？','官方公布了 AI 助手经授权后管理网盘文件的能力。','网盘 夸克 资料整理'],
 ['intel-2','餐饮门店的对账自动化：从重复劳动寻找服务需求','客户案例介绍餐饮经营者借助 AI 改善现金核对等日常流程。','餐饮 对账 自动化'],
 ['intel-3','独立开发者尝试面向创业团队的 AI 客服助手','公开访谈摘要，原文待进一步核对。','客服 创业 案例'],
 ['intel-4','别先造复杂 Agent：从一个可测量的工作流开始','官方文章区分预定义工作流与模型动态决定路径的 Agent。','Agent 工作流 实操'],
 ['intel-5','微软 Agent 系统课程：从学习到可运行原型','课程提供 Agent 开发的系统教程与代码示例。','Microsoft 微软 学习 课程'],
 ['intel-6','AI 商业应用：寻找高价值、低投入的真实场景','官方指南提供商业应用机会识别、重复流程和优先级方法。','商业应用 OpenAI 方法']
];
const categories=new Set(['benefit','insight','resource','tool']);
const normalized=x=>String(x??'').normalize('NFKC').trim().toLowerCase();
const item=(kind,id,title,summary,href,keywords='',date=null)=>({kind,id,title,summary,href,keywords,date});
export async function discovery(db){
 const b=await publicBenefits(db);
 const benefits=b.items.map(x=>item('benefit',x.id,x.provider+' · '+x.title,x.quota,'/benefits?id='+encodeURIComponent(x.id),[x.category,x.type,x.use,x.steps,x.risk].join(' '),x.reviewed));
 const insights=seed.map(([id,title,summary,words])=>item('insight',id,title,summary,'/insights?article='+id+'#'+id,words));
 const sources={benefit:true,insight:false,resource:false,tool:false};
 const goods=[],tools=[];
 if(db){
  const attempts=await Promise.allSettled([
   (async()=>{await initEditorial(db);const r=await db.prepare("SELECT id,title,summary,category,source_label,day FROM sf_editorial WHERE state='published' ORDER BY published DESC,id LIMIT 60").all();for(const x of r.results)insights.push(item('insight','edition-'+x.id,x.title,x.summary,'/insights?article=edition-'+x.id+'#edition-'+x.id,x.category+' '+x.source_label,x.day));sources.insight=true})(),
   (async()=>{await initCustomers(db);const r=await listGoods(db);for(const x of r)goods.push(item('resource',x.id,x.title,x.summary,'/p/'+x.id));sources.resource=true})(),
   (async()=>{await initCustomers(db);const r=await db.prepare("SELECT pid FROM sf_drafts WHERE state='published'").all();const published=new Set(r.results.map(x=>x.pid));for(const x of PRODUCTS.filter(p=>!p.draft||published.has(p.id)))tools.push(item('tool',x.id,x.name,x.description,'/tools?q='+encodeURIComponent(x.name),x.tag));sources.tool=true})()
  ]);
 }
 return {items:[...benefits,...insights,...goods,...tools],sources};
}
export function searchDiscovery(index,query='',kind=''){
 const q=normalized(query);if(q.length>100||kind&&!categories.has(kind))throw Error('搜索条件无效');
 const terms=q.split(/\s+/).filter(Boolean).slice(0,8);
 const scored=index.items.filter(x=>!kind||x.kind===kind).map(x=>{
  const title=normalized(x.title),body=normalized(x.summary+' '+x.keywords),joined=title+' '+body;
  if(!terms.every(t=>joined.includes(t)))return null;
  return {x,score:q?(title===q?100:0)+(title.includes(q)?30:0)+terms.reduce((n,t)=>n+(title.includes(t)?10:1),0):0};
 }).filter(Boolean).sort((a,b)=>b.score-a.score);
 return {items:scored.slice(0,100).map(({x})=>({kind:x.kind,id:x.id,title:x.title,summary:x.summary,href:x.href,date:x.date})),total:scored.length,sources:index.sources,limit:100};
}
