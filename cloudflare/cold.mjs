import {canonicalOrigin,SITE_ROUTES} from './site-domain.mjs';
import {publicOpportunitySitemap} from './experience-enrichment.mjs';
// Independent zero-user acquisition loop. Public research, no synthetic user signals.
const q=(db,s,...v)=>db.prepare(s).bind(...v);
export const SEEDS=[
 {id:'meeting',topic:'会议纪要与行动追踪',query:'meeting notes',name:'会议行动追踪工具包',tasks:[['会前','明确会议目标、议题和参会角色，提前整理待讨论事项'],['议程','逐项记录讨论目标与需要做出的决定'],['决策','区分已确认决定、待核实事实和未解决分歧'],['行动','为每项任务记录负责人、截止日期及完成标准'],['核对','会后确认记录与实际决定一致，避免把假设当成结论'],['复盘','下一次会议核对行动结果并调整未完成事项']]},
 {id:'job',topic:'求职投递与面试准备',query:'job search',name:'求职行动复盘工具包',tasks:[['筛选','记录目标岗位、主要要求和需要核实的招聘来源'],['匹配','整理与岗位要求相关的真实项目经历和证据'],['投递','记录投递日期、材料版本和预计跟进日期'],['准备','列出岗位相关问题并用实际经历练习回答'],['复盘','记录面试问题、回答不足和下一步改进'],['跟进','核对面试反馈与招聘进度，避免重复投递']]},
 {id:'project',topic:'个人项目任务交付',query:'project management',name:'个人项目交付工具包',tasks:[['目标','定义项目成果、范围及不在本次交付的事项'],['拆解','将工作拆成具有可检查产物的任务'],['优先级','标记关键依赖、阻塞因素和预计工作量'],['执行','记录任务状态、完成证据及下一步行动'],['验收','按预定标准检查交付物，记录遗留问题'],['复盘','比较计划与实际结果，保留可复用做法']]},
 {id:'knowledge',topic:'个人知识整理与复盘',query:'personal knowledge management',name:'个人知识整理工具包',tasks:[['收集','记录需要解决的问题与资料原始出处'],['筛选','区分可信材料、待核实内容和重复信息'],['摘要','用自己的话整理关键观点与适用范围'],['应用','记录可以尝试的具体任务与预期结果'],['核对','对照原始资料检查理解偏差，不复制未授权内容'],['复习','安排下一次回顾，记录仍未解决的疑问']]}
];
export async function initCold(db){await db.batch([
 'CREATE TABLE IF NOT EXISTS sf_cold_runs(day TEXT PRIMARY KEY, seed TEXT NOT NULL, state TEXT NOT NULL, evidence TEXT NOT NULL, detail TEXT NOT NULL, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_cold_pilots(seed TEXT PRIMARY KEY, gid TEXT NOT NULL UNIQUE REFERENCES sf_goods(id), day TEXT NOT NULL, basis TEXT NOT NULL, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_cold_tasks(gid TEXT PRIMARY KEY REFERENCES sf_goods(id), code TEXT NOT NULL UNIQUE, copy TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sf_cold_settings(id INTEGER PRIMARY KEY CHECK(id=1),auto_publish INTEGER NOT NULL DEFAULT 0)'
 ].map(s=>db.prepare(s)))}
export function coldKit(seed){
 return {title:seed.name,summary:'用于'+seed.topic+'的原创行动指南和记录表，帮助把任务变成可核对的结果。',sections:seed.tasks.map(([heading,body])=>({heading,body})),rows:seed.tasks.map(([h,b])=>[h,b,'待完成','']),limitations:'一般个人效率整理工具；不承诺收益、录用或特定结果。请核对具体情况。'};
}
export async function research(seed,day,fetcher=fetch){
 const u=new URL('https://hn.algolia.com/api/v1/search');
 u.searchParams.set('query',seed.query);u.searchParams.set('tags','story');u.searchParams.set('hitsPerPage','10');
 u.searchParams.set('numericFilters','created_at_i>'+Math.floor(Date.parse(day+'T00:00:00Z')/1000-365*86400)+',num_comments>0');
 const r=await fetcher(u.toString(),{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});
 if(!r.ok)throw Error('HTTP '+r.status);
 const d=await r.json();if(!Array.isArray(d.hits))throw Error('invalid results');
 const seen=new Set(),out=[];
 for(const h of d.hits.slice(0,10)){
  if(typeof h.objectID!=='string'||!/^\d{1,16}$/.test(h.objectID)||seen.has(h.objectID)||!Number.isSafeInteger(h.num_comments)||h.num_comments<1||typeof h.title!=='string'||!h.title.trim())continue;
  seen.add(h.objectID);out.push({url:'https://news.ycombinator.com/item?id='+h.objectID,title:h.title.slice(0,180),comments:h.num_comments,date:typeof h.created_at==='string'?h.created_at.slice(0,10):'',verified:false});
 }
 return out;
}
export async function prepareDistribution(db,now){
 const rows=(await db.prepare("SELECT p.gid,g.title,g.summary FROM sf_cold_pilots p JOIN sf_goods g ON g.id=p.gid WHERE g.state='published' AND NOT EXISTS(SELECT 1 FROM sf_cold_tasks t WHERE t.gid=g.id) LIMIT 3").all()).results;
 for(const g of rows){
  const code='cold-'+g.gid.replace(/-/g,'').slice(0,20);
  const copy=g.title+'｜免费原创指南与行动表格。'+g.summary+' 适合先体验、再反馈。无收费或效果承诺。';
  await db.batch([q(db,"INSERT INTO sf_campaigns SELECT ?,?,'owned-content',?,?,1 WHERE (SELECT COUNT(*) FROM sf_campaigns)<100 ON CONFLICT(code) DO NOTHING",code,g.title,g.gid,now),q(db,"INSERT INTO sf_cold_tasks SELECT ?,?,?,'ready-to-share',? WHERE EXISTS(SELECT 1 FROM sf_campaigns WHERE code=? AND product=?) ON CONFLICT(gid) DO NOTHING",g.gid,code,copy,now,code,g.gid)]);
 }
}
export async function runCold(db,env,day,validate,fetcher=fetch,now=Math.floor(Date.now()/1000)){
 if(env.SHOP_COLD_START==='off')return {state:'disabled'};
 await initCold(db);await prepareDistribution(db,now);
 const prior=await q(db,'SELECT * FROM sf_cold_runs WHERE day=?',day).first();if(prior)return {...prior,duplicate:true};
 const [counts]=await db.batch([db.prepare('SELECT (SELECT COUNT(*) FROM sf_cold_pilots) active,(SELECT COUNT(*) FROM sf_goods) inventory')]);
 const {active,inventory}=counts.results[0];
 // Cap exploratory inventory: do not churn out endless products without a real experiment.
 if(active>=3||inventory>=200)return {state:'pilot-cap',detail:'已达3个冷启动试验上限或商品库存上限；优先推广、核对反馈与收入'};
 const [existing,recentRows]=await db.batch([
  db.prepare('SELECT seed FROM sf_cold_pilots'),
  db.prepare('SELECT seed,MAX(created) last FROM sf_cold_runs GROUP BY seed')
 ]);
 const used=new Set(existing.results.map(x=>x.seed));
 const recent=recentRows.results;
 const last=Object.fromEntries(recent.map(x=>[x.seed,x.last]));
 const candidates=SEEDS.filter(s=>!used.has(s.id)&&(!last[s.id]||now-last[s.id]>=7*86400)).sort((a,b)=>(last[a.id]||0)-(last[b.id]||0)||a.id.localeCompare(b.id));
 const seed=candidates[0];if(!seed)return {state:'cooldown'};
 const lock=await q(db,"INSERT INTO sf_cold_runs VALUES(?,?,'reserved','[]','一次公开研究，失败不重试',?) ON CONFLICT(day) DO NOTHING",day,seed.id,now).run();if(!lock.meta.changes)return {state:'duplicate'};
 let evidence=[],state='research-failed',detail='公开研究失败；未生成假线索或假用户';
 if(env.SHOP_COLD_RESEARCH==='off'){state='hypothesis';detail='当前运行环境未启用海外研究来源；仅生成待验证原创探索样品'}else try{evidence=await research(seed,day,fetcher);state=evidence.length>=2?'research-leads':'hypothesis';detail=evidence.length>=2?'找到相关公开讨论线索；不是已核验需求或付费证据':'公开讨论线索不足；仅作为零成本探索假设'}catch{}
 // Even absent signals, one low-risk original pilot is allowed. Failure is visible.
 const basis=detail,kit=validate(coldKit(seed)),gid=crypto.randomUUID();
 const setting=await db.prepare('SELECT auto_publish FROM sf_cold_settings WHERE id=1').first();
 const publish=!!setting?.auto_publish;
 const result=await db.batch([
 q(db,"INSERT INTO sf_goods SELECT ?,?,?,?,'cold-template',?,1,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_goods)<200 AND (SELECT COUNT(*) FROM sf_cold_pilots)<3 ON CONFLICT(topic) DO NOTHING",gid,seed.topic,kit.title,kit.summary,publish?'published':'draft',JSON.stringify(kit),'冷启动：'+basis,now,publish?now:null),
 q(db,'INSERT INTO sf_cold_pilots SELECT ?,id,?,?,? FROM sf_goods WHERE id=? ON CONFLICT(seed) DO NOTHING',seed.id,day,basis,now,gid),
 q(db,'UPDATE sf_cold_runs SET state=?,evidence=?,detail=? WHERE day=?',state,JSON.stringify(evidence),detail,day)
 ]);
 await prepareDistribution(db,now);
 return {state,detail,evidence,created_draft:result[0].meta.changes===1,published:publish&&result[0].meta.changes===1};
}
export async function coldStatus(db){
 await initCold(db);
 const [runs,pilots,tasks,settings]=await db.batch([
  db.prepare('SELECT * FROM sf_cold_runs ORDER BY day DESC LIMIT 30'),
  db.prepare('SELECT p.*,g.title,g.state FROM sf_cold_pilots p JOIN sf_goods g ON g.id=p.gid ORDER BY p.created DESC'),
  db.prepare('SELECT t.*,g.title FROM sf_cold_tasks t JOIN sf_goods g ON g.id=t.gid ORDER BY t.created DESC'),
  db.prepare('SELECT auto_publish FROM sf_cold_settings WHERE id=1')
 ]);
 const setting=settings.results[0];
 return {auto_publish:!!setting?.auto_publish,seed_catalog:SEEDS.map(s=>({id:s.id,topic:s.topic,kit:coldKit(s)})),runs:runs.results.map(r=>({...r,evidence:JSON.parse(r.evidence)})),pilots:pilots.results,tasks:tasks.results};
}
function esc(v){return String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
export async function publicContent(db,req,headers){
 const u=new URL(req.url),origin=canonicalOrigin(req);
 if(u.pathname==='/robots.txt')return new Response('User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /login\nSitemap: '+origin+'/sitemap.xml\n',{headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
 if(u.pathname==='/sitemap.xml'){
  const rows=(await db.prepare("SELECT id FROM sf_goods WHERE state='published' ORDER BY published DESC LIMIT 200").all()).results;
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...SITE_ROUTES.map(path=>origin+path),...rows.map(r=>origin+'/p/'+r.id),...(await publicOpportunitySitemap(db)).map(r=>origin+'/research?id='+encodeURIComponent(r.id))].map(x=>'<url><loc>'+esc(x)+'</loc></url>').join('')+'</urlset>',{headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
 }
 const id=u.pathname.slice(3);if(!/^[a-f0-9-]{36}$/.test(id))return new Response('Not found',{status:404,headers});
 const g=await q(db,"SELECT id,title,summary,payload,version FROM sf_goods WHERE id=? AND state='published'",id).first();if(!g)return new Response('Not found',{status:404,headers});
 const t=await q(db,"SELECT t.code FROM sf_cold_tasks t JOIN sf_campaigns c ON c.code=t.code WHERE t.gid=? AND c.enabled=1",id).first();
 const target='/resources?kit='+encodeURIComponent(g.id)+(t?'&ref='+encodeURIComponent(t.code):''),k=JSON.parse(g.payload);
 const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(g.title)+' · 外快</title><meta property="og:site_name" content="外快 WAIKUAI"><link rel="icon" type="image/svg+xml" href="/waikuai-icon.svg?v=7"><meta name="description" content="'+esc(g.summary)+'"><link rel="canonical" href="'+esc(origin+'/p/'+id)+'"><link rel="stylesheet" href="/v8-core.css?v=8.6"></head><body class="sf-v1 sf-public sf-detail-page"><a class="sf-skip-link" href="#sf-main">跳转到主要内容</a><header class="nav intel-nav sf-clean-nav"><a class="brand" href="/" aria-label="外快首页"><img src="/waikuai-ribbon.svg?v=7" width="42" height="34" alt=""><img class="sf-wordmark" src="/sidedo-wordmark.svg?v=7" width="89" height="31" alt="外快"></a><nav aria-label="主要导航"><a href="/">发现</a><a href="/source-links">副业库</a><a href="/benefits">免费领</a><a href="/insights?category=guide">学点啥</a><a href="/resources" aria-current="page">资料库</a></nav><div class="sf-nav-actions"><a class="sf-nav-action" href="/search" aria-label="搜索" title="搜索"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></a><a class="sf-nav-account" id="accountNav" href="/account">登录 / 注册</a></div></header><aside class="sd-rail" aria-label="资料阅读目录"><h2>资料阅读目录</h2><a href="/resources">← 返回资料库</a>'+k.sections.map((section,i)=>'<a href="#guide-'+i+'">'+esc(section.heading)+'</a>').join('')+'<a href="#guide-table">行动表格</a><a href="#guide-limits">使用边界</a></aside><main id="sf-main" tabindex="-1"><section class="panel sf-product-hero"><div class="sf-subnav"><a href="/resources">← 返回资料库</a></div><div class="sf-product-layout"><span class="sf-product-art" aria-hidden="true"></span><div><p class="eyebrow">外快实操资料 · 免费阅读</p><h1>'+esc(g.title)+'</h1><p>'+esc(g.summary)+'</p><div class="sf-kit-meta"><span class="sf-kit-state">当前版本 v'+g.version+'</span><span>免费指南与行动表格</span></div><a class="primary" href="'+esc(target)+'">领取可保存的资料包</a></div></div></section><section class="panel sf-product-contents"><h2>完整实操指南</h2><p class="muted">以下知识可直接阅读，无需登录。需要保存或编辑时，可自愿领取附件。</p>'+k.sections.map((s,i)=>'<article class="sf-product-section" id="guide-'+i+'"><small>0'+(i+1)+'</small><div><h3>'+esc(s.heading)+'</h3><p>'+esc(s.body)+'</p></div></article>').join('')+'<section class="sf-product-limits" id="guide-table"><h3>可直接使用的行动表</h3><p class="muted">按实际情况填写；下面的内容可直接阅读。</p><div class="sf-product-table" tabindex="0" role="region" aria-label="行动表格，可横向滚动"><table><thead><tr><th scope="col">项目</th><th scope="col">行动</th><th scope="col">状态</th><th scope="col">备注</th></tr></thead><tbody>'+k.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></section><aside class="sf-product-limits" id="guide-limits"><h3>使用边界</h3><p>'+esc(k.limitations)+'</p></aside><a class="primary" href="'+esc(target)+'">需要保存？免费领取附件</a></section></main><footer><a class="brand" href="/">外快 · AI 副业平台</a><p>原创资料供学习和独立实践，不承诺获利。站内知识免费阅读，附件可登录领取，使用边界见资料说明。</p><a class="v2-operator-link" href="/admin">经营者入口</a></footer></body></html>';
 return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}

export async function adminCold(db,path,method,d,json){
 await initCold(db);
 if(method==='GET'&&path==='/api/admin/cold')return json(await coldStatus(db));
 if(method==='POST'&&path==='/api/admin/cold/settings'){
  if(typeof d.auto_publish!=='boolean'||(d.auto_publish&&d.confirm!==true))return json({error:'须先检查固定原创工具包并明确同意自动公开免费样品'},400);
  await q(db,'INSERT INTO sf_cold_settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET auto_publish=excluded.auto_publish',d.auto_publish?1:0).run();return json({ok:true});
 }
 return json({error:'请求无效'},404);
}
