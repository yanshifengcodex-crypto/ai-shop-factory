// Bounded, original, domain-specific artifact factory. No automatic paid calls.
import {initVersions} from './versions.mjs';
import {initPdfDelivery,deliverPdf} from './library.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const THEMES=[
 {id:'travel',match:/旅行|旅游|出游|行李|travel|packing/,name:'出行准备',tasks:[['出发前','核对日期、目的地、交通和住宿确认单'],['证件','核对证件有效期和入境要求；以官方渠道为准'],['行李','按天气、天数和活动列衣物及必需品'],['预算','记录已付款、预计支出和应急预留'],['离家','确认门窗、电器、钥匙及必要联络安排'],['返程','核对返程交通、退房和物品清点']]},
 {id:'moving',match:/搬家|搬迁|moving/,name:'搬家交接',tasks:[['计划','确定搬运日期，确认新旧住处交接时间'],['分类','按房间整理保留、捐赠、丢弃物品'],['打包','为箱子编号并记录房间和易碎提醒'],['搬运','核对报价包含项目及增项确认方式'],['交接','核对钥匙、表计读数及书面交接记录'],['入住','检查物品是否到齐，记录遗失或损坏情况']]},
 {id:'learning',match:/学习|复习|阅读|考试|study|reading/,name:'学习复盘',tasks:[['目标','选择一个可检验的知识点或阅读目标'],['诊断','不看答案完成一道代表性练习，记录错误'],['拆解','将目标拆成可在一段学习时间内完成的小任务'],['练习','先独立完成，再核对来源可靠的答案'],['复盘','用自己的话解释错误原因并记录疑问'],['复测','安排下一次复习，比较是否能独立完成']]},
 {id:'household',match:/家庭预算|记账|家庭开支|收支|household budget/,name:'家庭开支整理',tasks:[['范围','确定统计周期及需要纳入的家庭开支'],['固定支出','整理租金、物业及已确认账单'],['可变支出','按用途记录日常开支及实际金额'],['核对','检查退款、重复记账和未结算项目'],['差额','比较计划预算与实际支出，记录原因'],['复盘','选一个可调整的支出项目，设定下一周期目标']]}
];
export async function initGoods(db){await db.batch([
 "CREATE TABLE IF NOT EXISTS sf_goods(id TEXT PRIMARY KEY, topic TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL, mode TEXT NOT NULL, state TEXT NOT NULL, version INTEGER NOT NULL, payload TEXT NOT NULL, basis TEXT NOT NULL, created INTEGER NOT NULL, published INTEGER)",
 "CREATE TABLE IF NOT EXISTS sf_goods_claims(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE, gid TEXT NOT NULL REFERENCES sf_goods(id), claimed INTEGER NOT NULL, helpful INTEGER, PRIMARY KEY(uid,gid))",
 "CREATE TABLE IF NOT EXISTS sf_factory_runs(day TEXT PRIMARY KEY, status TEXT NOT NULL, detail TEXT NOT NULL, created INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS sf_goods_drive(gid TEXT NOT NULL, version INTEGER NOT NULL, provider TEXT NOT NULL, url TEXT NOT NULL, code TEXT NOT NULL, sha256 TEXT NOT NULL, review_note TEXT NOT NULL, verified INTEGER NOT NULL, valid_until INTEGER NOT NULL, revoked INTEGER, PRIMARY KEY(gid,version,provider))"
 ].map(s=>db.prepare(s)));await initVersions(db);await initPdfDelivery(db)}
export function makeKit(topic){
 const t=THEMES.find(t=>t.match.test(topic));if(!t)return null;
 return {title:t.name+'行动工具包',summary:'用于'+t.name+'的独立原创清单及复盘表，帮助逐项记录和核对。',sections:t.tasks.map(([heading,body])=>({heading,body})),rows:t.tasks.map(([h,b])=>[h,b,'待完成','']),limitations:'一般个人整理工具，不构成专业意见。请核实适用规则和实际情况。'};
}
export function validateKit(x){
 const str=(v,n,min=1)=>typeof v==='string'&&v.trim().length>=min&&v.length<=n;
 if(!x||!str(x.title,80)||!str(x.summary,300)||!str(x.limitations,400)||!Array.isArray(x.sections)||x.sections.length<4||x.sections.length>10||!Array.isArray(x.rows)||x.rows.length<4||x.rows.length>30)throw Error('商品结构无效');
 if(x.sections.some(s=>!str(s?.heading,60)||!str(s?.body,1200,12))||new Set(x.sections.map(s=>s.heading.trim())).size!==x.sections.length||x.rows.some(r=>!Array.isArray(r)||r.length!==4||!r.every((s,i)=>str(s,500,i===3?0:1))))throw Error('商品内容不完整或重复');
 return {title:x.title,summary:x.summary,sections:x.sections.map(s=>({heading:s.heading,body:s.body})),rows:x.rows,limitations:x.limitations};
}
export async function produce(db,day,requests,now=Math.floor(Date.now()/1000)){
 await initGoods(db);
 const before=await q(db,'SELECT status,detail FROM sf_factory_runs WHERE day=?',day).first();if(before)return {...before,duplicate:true};
 const total=await db.prepare('SELECT COUNT(*) n FROM sf_goods').first();
 const sources=(total.n>=200?[]:requests||[]).filter(r=>typeof r.topic==='string'&&r.topic.length<=80&&r.count>=2).sort((a,b)=>b.count-a.count||a.topic.localeCompare(b.topic));
 let candidate=null,kit=null;
 for(const s of sources){
  const k=makeKit(s.topic);if(!k)continue;
  const exists=await q(db,'SELECT id FROM sf_goods WHERE topic=? OR title=?',s.topic,k.title).first();if(!exists){candidate=s;kit=validateKit(k);break}
 }
 const state=candidate?'draft-created':'no-supported-new-demand',detail=candidate?kit.title+'：'+candidate.count+'个账号提出重复需求，生成待审交付物':'暂无可生产的新需求或已达库存上限；未编造市场数据';
 const id=crypto.randomUUID();
 const tasks=[q(db,'INSERT INTO sf_factory_runs VALUES(?,?,?,?) ON CONFLICT(day) DO NOTHING',day,state,detail,now)];
 if(candidate)tasks.push(q(db,"INSERT INTO sf_goods SELECT ?,?,?,?,'template','draft',1,?,?,?,NULL WHERE (SELECT COUNT(*) FROM sf_goods)<200 ON CONFLICT(topic) DO NOTHING",id,candidate.topic,kit.title,kit.summary,JSON.stringify(kit),candidate.count+'个注册账号重复需求；尚非付款证据',now));
 await db.batch(tasks);
 return {status:state,detail,duplicate:false};
}
// Only operator-reviewed links. No remote fetch, storage credential, URL in public catalog, or research write privilege.
const DRIVE_HOSTS={quark:['pan.quark.cn'],baidu:['pan.baidu.com'],uc:['drive.uc.cn','pan.uc.cn']};
function driveLink(d,now){
 if(!Object.hasOwn(DRIVE_HOSTS,d.provider)||typeof d.url!=='string'||d.url.length>500||typeof d.code!=='string'||! /^[A-Za-z0-9]{0,12}$/.test(d.code)||! /^[a-f0-9]{64}$/.test(d.sha256||'')||d.rights_checked!==true||d.readback_checked!==true||d.share_checked!==true||typeof d.note!=='string'||d.note.trim().length<20||d.note.length>1000||!Number.isSafeInteger(d.valid_until)||d.valid_until<=now||d.valid_until>now+7*86400)throw Error('invalid link evidence');
 const u=new URL(d.url);
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!DRIVE_HOSTS[d.provider].includes(u.hostname)||! /^\/s\/[A-Za-z0-9_-]{4,128}$/.test(u.pathname))throw Error('invalid provider share link');
 return u.href;
}
// Same public knowledge already shown on /p/:id. Never expose private files,
// claim identities, drive share credentials or unpublished goods.
export async function publicKitDetail(db,id,json){
 await initGoods(db);
 const g=await q(db,"SELECT id,version,payload FROM sf_goods WHERE id=? AND state='published'",id).first();
 if(!g)return json({error:'资料不存在或已撤回'},404);
 return json({id:g.id,version:g.version,kit:validateKit(JSON.parse(g.payload))});
}
export async function listGoods(db,uid=null){
 await initGoods(db);
 const items=(await q(db,"SELECT g.id,g.title,g.summary,g.version,g.state,CASE WHEN c.uid IS NULL THEN 0 ELSE 1 END claimed,e.helpful,CASE WHEN e.uid IS NULL THEN 0 ELSE 1 END delivered,l.title pdf_title,l.authors pdf_authors,l.source pdf_source,l.license pdf_license,l.license_url pdf_license_url,l.pages pdf_pages,l.bytes pdf_bytes,CASE WHEN l.sha256 IS NOT NULL THEN p.attribution ELSE NULL END pdf_attribution FROM sf_goods g LEFT JOIN sf_goods_claims c ON g.id=c.gid AND c.uid=? LEFT JOIN sf_version_events e ON e.gid=g.id AND e.version=g.version AND e.uid=c.uid LEFT JOIN sf_goods_pdf p ON p.gid=g.id AND p.version=g.version LEFT JOIN sf_library l ON l.sha256=p.sha256 AND l.state='delivery-review-passed' AND l.stored IS NOT NULL WHERE g.state='published' OR (g.state='withdrawn' AND c.uid IS NOT NULL) ORDER BY g.published DESC,g.id LIMIT 200",uid||'').all()).results;
 const drives=(await q(db,"SELECT d.gid,d.provider FROM sf_goods_drive d JOIN sf_goods g ON g.id=d.gid AND g.version=d.version WHERE d.revoked IS NULL AND d.valid_until>? AND (g.state='published' OR g.state='withdrawn')",Math.floor(Date.now()/1000)).all()).results;
 const providers=new Map();for(const d of drives){if(!providers.has(d.gid))providers.set(d.gid,[]);providers.get(d.gid).push(d.provider)}
 return items.map(({pdf_title,pdf_authors,pdf_source,pdf_license,pdf_license_url,pdf_pages,pdf_bytes,pdf_attribution,...item})=>({...item,...(providers.has(item.id)?{drive_providers:providers.get(item.id)}:{}),...(pdf_title?{pdf:{title:pdf_title,authors:pdf_authors,source:pdf_source,license:pdf_license,license_url:pdf_license_url,pages:pdf_pages,bytes:pdf_bytes,attribution:pdf_attribution}}:{})}));
}
function csvCell(value){
 const text=String(value??'');
 const safe=/^[\s]*[=+\-@\t\r]/.test(text)?"'"+text:text;
 return '"'+safe.replace(/"/g,'""')+'"';
}
// A small, dependency-free ZIP (STORE, UTF-8 names, CRC32) of the approved kit version.
// No arbitrary archives, remote files, or credentials are included.
const zipCRC=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=zipCRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function zipStore(files){
 const enc=new TextEncoder(),chunks=[],central=[];let offset=0,centralSize=0;
 for(const [filename,contents] of files){
  const name=enc.encode(filename),data=enc.encode(contents),crc=crc32(data);
  const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);local.set(name,30);
  const directory=new Uint8Array(46+name.length),d=new DataView(directory.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);directory.set(name,46);
  chunks.push(local,data);central.push(directory);offset+=local.length+data.length;centralSize+=directory.length;
 }
 const tail=new Uint8Array(22),e=new DataView(tail.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 const all=new Uint8Array(offset+centralSize+tail.length);let pos=0;for(const part of [...chunks,...central,tail]){all.set(part,pos);pos+=part.length}
 return all;
}
export function materialArchive(id,version,kit){
 const checked=validateKit(kit);
 const guide='# '+checked.title+'\n\n'+checked.summary+'\n\n'+checked.sections.map(s=>'## '+s.heading+'\n\n'+s.body).join('\n\n')+'\n\n## 使用限制\n\n'+checked.limitations+'\n';
 const csv='\ufeff'+[['阶段','行动事项','状态','备注'],...checked.rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
 const manifest=JSON.stringify({schema_version:1,id,version,title:checked.title,files:['guide.md','actions.csv'],kind:'original-kit',limitations:checked.limitations},null,2)+'\n';
 return {guide,csv,zip:()=>zipStore([['guide.md',guide],['actions.csv',csv],['manifest.json',manifest]])};
}
function materialAttachment(id,version,kit,format){
 const a=materialArchive(id,version,kit),csv=format==='csv',zip=format==='zip';
 return new Response(zip?a.zip():csv?a.csv:a.guide,{headers:{
  'Content-Type':zip?'application/zip':csv?'text/csv; charset=utf-8':'text/plain; charset=utf-8',
  'Content-Disposition':'attachment; filename="toolkit-'+id.slice(0,8)+'-v'+version+'.'+format+'"',
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; sandbox"
 }});
}
export async function userGoods(db,uid,path,method,d,json,env={}){
 await initGoods(db);
 if(path==='goods'&&method==='GET')return json(await listGoods(db,uid));
 if(typeof d?.id!=='string'||! /^[a-f0-9-]{36}$/.test(d.id))return json({error:'商品编号无效'},400);
 const g=await q(db,"SELECT * FROM sf_goods WHERE id=? AND (state='published' OR (state='withdrawn' AND EXISTS(SELECT 1 FROM sf_goods_claims WHERE gid=sf_goods.id AND uid=?)))",d.id,uid).first();if(!g)return json({error:'商品未开放'},404);
 if(path==='goods-claim'&&method==='POST'){
  const claimed=await q(db,"INSERT INTO sf_goods_claims(uid,gid,claimed) SELECT ?,id,? FROM sf_goods WHERE id=? AND state='published' ON CONFLICT(uid,gid) DO NOTHING",uid,Math.floor(Date.now()/1000),g.id).run();
  if(!claimed.meta.changes&&!await q(db,'SELECT uid FROM sf_goods_claims WHERE uid=? AND gid=?',uid,g.id).first())return json({error:'资料已停止新领取'},409);
  return json({ok:true});
 }
 const c=await q(db,'SELECT * FROM sf_goods_claims WHERE uid=? AND gid=?',uid,g.id).first();
 if(!c)return json({error:'请先领取商品'},403);
 if(path==='goods-drive'&&method==='POST'){
  if(d.version!==g.version)return json({error:'请刷新当前资料版本'},409);
  const items=(await q(db,"SELECT d.provider,d.url,d.code,d.valid_until FROM sf_goods_drive d JOIN sf_goods g ON g.id=d.gid AND g.version=d.version JOIN sf_goods_claims c ON c.gid=g.id AND c.uid=? WHERE d.gid=? AND d.version=? AND d.revoked IS NULL AND d.valid_until>? AND (g.state='published' OR g.state='withdrawn') ORDER BY d.provider",uid,g.id,g.version,Math.floor(Date.now()/1000)).all()).results;
  if(!items.length)return json({error:'暂无已核验的有效网盘链接'},404);
  const result=json({items});result.headers.set('Cache-Control','private, no-store');return result;
 }
 if(path==='goods-versions'&&method==='POST'){
  const old=(await q(db,'SELECT version,published FROM sf_goods_archive WHERE gid=? ORDER BY version DESC',g.id).all()).results;
  const attached=(await q(db,"SELECT p.version,l.title,l.authors,l.source,l.license,l.license_url,l.pages,l.bytes,p.attribution FROM sf_goods_pdf p JOIN sf_library l ON l.sha256=p.sha256 WHERE p.gid=? AND l.state='delivery-review-passed' AND l.stored IS NOT NULL",g.id).all()).results;
  const byVersion=new Map(attached.map(({version,...info})=>[version,info]));
  return json({versions:[{version:g.version,published:g.published},...old].map(x=>({...x,...(byVersion.has(x.version)?{pdf:byVersion.get(x.version)}:{})}))})
 }
 if(path==='goods-download'&&method==='POST'){
  if(d.format!==undefined&&!['md','csv','zip','pdf'].includes(d.format))return json({error:'下载格式无效'},400);
  const version=d.version===undefined?g.version:d.version;
  if(!Number.isSafeInteger(version))return json({error:'版本无效'},400);
  const v=version===g.version?g:await q(db,'SELECT payload FROM sf_goods_archive WHERE gid=? AND version=?',g.id,version).first();
  if(!v)return json({error:'版本不存在'},404);
  const kit=JSON.parse(v.payload);
  const attachment=d.format==='pdf'?await deliverPdf(db,env,g.id,version,uid,json):d.format?materialAttachment(g.id,version,kit,d.format):null;
  if(attachment&&!attachment.ok)return attachment;
  await q(db,'INSERT INTO sf_version_events(uid,gid,version,delivered) VALUES(?,?,?,?) ON CONFLICT(uid,gid,version) DO NOTHING',uid,g.id,version,Math.floor(Date.now()/1000)).run();
  return attachment||json({id:g.id,version,kit});
 }
 if(path==='goods-feedback'&&method==='POST'&&typeof d.helpful==='boolean'){
  if(!Number.isSafeInteger(d.version))return json({error:'请提供实际领取的版本'},400);
  const updated=await q(db,'UPDATE sf_version_events SET helpful=? WHERE uid=? AND gid=? AND version=?',d.helpful?1:0,uid,g.id,d.version).run();
  if(!updated.meta.changes)return json({error:'请先获取该版本内容'},403);
  // Legacy summary remains a latest-current-version indicator, not historical evidence.
  if(d.version===g.version)await q(db,'UPDATE sf_goods_claims SET helpful=? WHERE uid=? AND gid=? AND EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND version=?)',d.helpful?1:0,uid,g.id,g.id,d.version).run();
  return json({ok:true});
 }
 return json({error:'操作无效'},400);
}
export async function adminGoods(db,path,method,d,json){
 await initGoods(db);
 if(method==='GET'&&path==='/api/admin/goods'){
  const goods=(await db.prepare('SELECT g.*, (SELECT COUNT(*) FROM sf_goods_claims c WHERE c.gid=g.id) claims,(SELECT COUNT(*) FROM sf_version_events c WHERE c.gid=g.id AND c.version=g.version AND c.helpful=1) helpful_yes,(SELECT COUNT(*) FROM sf_version_events c WHERE c.gid=g.id AND c.version=g.version AND c.helpful=0) helpful_no FROM sf_goods g ORDER BY created DESC LIMIT 200').all()).results.map(g=>({...g,kit:JSON.parse(g.payload),payload:undefined}));
  // Attach the exact original research links for operator review, without changing the public kit schema.
  const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sf_skill_material_evidence'").first();
  if(table){const evidence=new Map((await db.prepare('SELECT gid,day,source_urls FROM sf_skill_material_evidence LIMIT 200').all()).results.map(x=>[x.gid,{day:x.day,sources:JSON.parse(x.source_urls)}]));for(const g of goods)g.skill_evidence=evidence.get(g.id)||null}
  const pdfs=new Map((await db.prepare("SELECT p.gid,p.version,l.title,l.state,l.license FROM sf_goods_pdf p JOIN sf_library l ON l.sha256=p.sha256 LIMIT 500").all()).results.map(x=>[x.gid+':'+x.version,x]));
  for(const g of goods)g.pdf_attachment=pdfs.get(g.id+':'+g.version)||null;
  const drives=(await db.prepare("SELECT gid,version,provider,verified,valid_until,revoked FROM sf_goods_drive ORDER BY verified DESC LIMIT 600").all()).results;
  for(const g of goods)g.drive_links=drives.filter(d=>d.gid===g.id&&d.version===g.version);
  const runs=(await db.prepare('SELECT * FROM sf_factory_runs ORDER BY day DESC LIMIT 14').all()).results;return json({goods,runs});
 }
 if(path==='/api/admin/goods/draft'&&method==='POST'){
  if(typeof d?.id!=='string'||!(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/).test(d.id))return json({error:'草稿编号无效'},400);
  const kit=validateKit(d.kit),payload=JSON.stringify(kit);
  const created=await q(db,"INSERT INTO sf_goods SELECT ?,?,?,?,'manual','draft',1,?,?,?,NULL WHERE (SELECT COUNT(*) FROM sf_goods)<200 ON CONFLICT(id) DO NOTHING",d.id,'manual:'+d.id,kit.title,kit.summary,payload,'运营创建的原创资料草稿',Math.floor(Date.now()/1000)).run();
  if(created.meta.changes)return json({id:d.id,version:1},201);
  const previous=await q(db,"SELECT payload,state,version FROM sf_goods WHERE id=? AND mode='manual'",d.id).first();
  if(previous?.payload===payload&&previous.state==='draft'&&previous.version===1)return json({id:d.id,version:1});
  return json({error:previous?'草稿已变化，请重新打开后再试':'草稿库存已满或编号冲突'},409);
 }
 if(method!=='POST'||typeof d?.id!=='string')return json({error:'请求无效'},400);
 const g=await q(db,'SELECT * FROM sf_goods WHERE id=?',d.id).first();if(!g)return json({error:'商品不存在'},404);
 if(path==='/api/admin/goods/drive-link'){
  const now=Math.floor(Date.now()/1000);
  if(!['draft','published'].includes(g.state)||d.version!==g.version)return json({error:'仅允许当前待审或已发布版本'},409);
  let link;try{link=driveLink(d,now)}catch{return json({error:'网盘链接、授权、真实下载核验或有效期不符合要求'},400)}
  const r=await q(db,"INSERT INTO sf_goods_drive SELECT ?,?,?,?,?,?,?,?,?,NULL WHERE EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND version=? AND state IN ('draft','published')) AND NOT EXISTS(SELECT 1 FROM sf_goods_drive WHERE gid=? AND version=? AND sha256<>?) ON CONFLICT(gid,version,provider) DO UPDATE SET url=excluded.url,code=excluded.code,review_note=excluded.review_note,verified=excluded.verified,valid_until=excluded.valid_until,revoked=NULL",g.id,g.version,d.provider,link,d.code,d.sha256,d.note.trim(),now,d.valid_until,g.id,g.version,g.id,g.version,d.sha256).run();
  return r.meta.changes?json({ok:true},201):json({error:'商品版本已变化或同版网盘文件哈希不一致'},409);
 }
 if(path==='/api/admin/goods/drive-revoke'){
  if(d.confirm!==true||!Object.hasOwn(DRIVE_HOSTS,d.provider)||!Number.isSafeInteger(d.version))return json({error:'确认停止发放此版本链接'},400);
  const r=await q(db,"UPDATE sf_goods_drive SET revoked=? WHERE gid=? AND version=? AND provider=? AND revoked IS NULL",Math.floor(Date.now()/1000),g.id,d.version,d.provider).run();
  return r.meta.changes?json({ok:true,note:'仅停止多鱼发放；还须在原网盘撤销分享'}):json({error:'链接不存在或已撤回'},409);
 }
 if(path==='/api/admin/goods/withdraw'){
  if(d.confirm!==true)return json({error:'请确认停止新领取'},400);
  const withdrawn=await q(db,"UPDATE sf_goods SET state='withdrawn' WHERE id=? AND state='published' AND version=?",g.id,d.version).run();
  return withdrawn.meta.changes?json({ok:true}):json({error:'资料状态或版本已变化'},409);
 }
 if(path==='/api/admin/goods/publish'){
  if(d.version!==undefined&&d.version!==g.version)return json({error:'草稿版本已变化，请重新审核'},409);
  if(!['draft','withdrawn'].includes(g.state)||!['original','quality','claims','platform'].every(k=>d[k]===true))return json({error:'必须完成四项人工审核'},400);
  validateKit(JSON.parse(g.payload));
  const r=await q(db,"UPDATE sf_goods SET state='published',published=? WHERE id=? AND state=? AND version=? AND NOT EXISTS(SELECT 1 FROM sf_goods_pdf p LEFT JOIN sf_library l ON l.sha256=p.sha256 WHERE p.gid=sf_goods.id AND p.version=sf_goods.version AND (l.sha256 IS NULL OR l.state!='delivery-review-passed' OR l.stored IS NULL))",Math.floor(Date.now()/1000),g.id,g.state,g.version).run();
  return r.meta.changes?json({ok:true}):json({error:'资料版本或附件授权已变化'},409);
 }
 if(path==='/api/admin/goods/revise'){
  if(g.state!=='draft')return json({error:'只能修改未发布草稿'},409);
  if(d.version!==undefined&&d.version!==g.version)return json({error:'草稿版本已变化，请刷新后再编辑'},409);
  const kit=validateKit(d.kit);
  const r=await q(db,"UPDATE sf_goods SET title=?,summary=?,payload=?,version=version+1 WHERE id=? AND state='draft' AND version=?",kit.title,kit.summary,JSON.stringify(kit),g.id,g.version).run();return r.meta.changes?json({ok:true}):json({error:'版本冲突'},409);
 }
 return json({error:'操作无效'},400);
}
