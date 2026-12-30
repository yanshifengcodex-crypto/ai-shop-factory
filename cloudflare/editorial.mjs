// Persistent editorial queue; external research is evidence, never an earnings claim.
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const categories=new Set(['opportunity','case','guide','resource']);
function field(v,max,min=1){if(typeof v!=='string'||v.length>max||v.trim().length<min||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))throw Error('invalid text');return v.trim()}
function publicURL(raw){
 const u=new URL(field(raw,500));
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||[...u.searchParams.keys()].some(k=>/token|secret|password|signature|auth|credential|key/i.test(k)))throw Error('invalid source');
 return u.href;
}
export function validateEditorial(d){
 if(!d||!categories.has(d.category))throw Error('invalid category');
 const source=publicURL(d.source);
 const day=field(d.day,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>new Date(Date.now()+8*3600000).toISOString().slice(0,10))throw Error('invalid review date');
 return {category:d.category,title:field(d.title,120),summary:field(d.summary,600,10),action:field(d.action,500,10),risk:field(d.risk,500,10),source,source_label:field(d.source_label,100),day};
}
// Rich article text is plain text, never untrusted HTML. Attachments are references
// to already approved resource pages, not external URLs or fabricated share links.
export function validateEditorialDetail(d){
 if(!d||typeof d!=='object'||!Array.isArray(d.sections)||d.sections.length<3||d.sections.length>10||!Array.isArray(d.related_kits)||d.related_kits.length>3||!d.related_kits.every(x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x))||new Set(d.related_kits).size!==d.related_kits.length)throw Error('invalid article detail');
 const sections=d.sections.map(x=>({heading:field(x.heading,90,3),body:field(x.body,2200,40),...(d.version===2?{role:field(x.role,32)}:{})}));
 if(sections.reduce((n,x)=>n+x.body.length,0)<400||new Set(sections.map(x=>x.heading)).size!==sections.length)throw Error('insufficient article detail');
 return {sections,related_kits:d.related_kits,...(d.version===2?{version:2,attachment_notes:d.attachment_notes.map(x=>({id:x.id,purpose:field(x.purpose,300,15)}))}:{})};
}
// V2 defines the purpose of each section, not a fixed headline or prose template.
const sectionRoles={
 guide:['context','steps','example','verification'],
 opportunity:['context','customer','offer','validation'],
 case:['context','process','evidence','lesson'],
 resource:['context','contents','usage','verification']
};
const optionalRoles=['cost','risk','alternatives','faq','delivery','limitations'];
export const editorialQualityChecks=['title_match','reader_value','actionability','evidence_boundary','attachment_fit'];
export function validateEditorialQuality(item,review=null){
 const d=item?.detail,normalized=validateEditorialDetail(d),required=sectionRoles[item.category];
 if(!required||d.version!==2||normalized.sections.length<4||normalized.sections.reduce((n,x)=>n+x.body.length,0)<600)throw Error('quality-incomplete');
 const roles=d.sections.map(x=>x.role);
 if(!roles.every(x=>required.includes(x)||optionalRoles.includes(x))||!required.every(x=>roles.includes(x)))throw Error('missing content roles');
 if(new Set(normalized.sections.map(x=>x.body.replace(/\s+/g,''))).size!==normalized.sections.length)throw Error('repeated content');
 if(!Array.isArray(d.attachment_notes)||d.attachment_notes.length!==normalized.related_kits.length||new Set(d.attachment_notes.map(x=>x.id)).size!==normalized.related_kits.length||!d.attachment_notes.every(x=>normalized.related_kits.includes(x.id)&&typeof x.purpose==='string'&&x.purpose.trim().length>=15&&x.purpose.length<=300))throw Error('attachment purpose required');
 if(review){const c=review.editorial_quality;if(!c||Object.keys(c).length!==editorialQualityChecks.length||!editorialQualityChecks.every(k=>c[k]===true))throw Error('content quality not approved')}
 return normalized;
}
// A score is an editor's reasoned judgment, not automated proof of truth.
export const editorialAssessmentKeys=['research_depth','reader_value','practicality','readability','expression','evidence_delivery'];
export function validateEditorialAssessment(detail,review){
 const a=review?.editorial_assessment,body=detail?.sections?.map(x=>x.body).join('\n')||'';
 if(!a||a.version!==1||!a.dimensions||Object.keys(a.dimensions).length!==editorialAssessmentKeys.length)throw Error('assessment missing');
 let total=0;const reasons=new Set();
 for(const k of editorialAssessmentKeys){
  const d=a.dimensions[k];
  if(!d||!Number.isInteger(d.score)||d.score<3||d.score>4||typeof d.excerpt!=='string'||d.excerpt.trim().length<8||d.excerpt.length>120||!body.includes(d.excerpt)||typeof d.finding!=='string'||d.finding.trim().length<20||d.finding.length>500||reasons.has(d.finding.trim()))throw Error('assessment insufficient');
  reasons.add(d.finding.trim());total+=d.score;
 }
 if(total<20||typeof a.improvement!=='string'||a.improvement.trim().length<15||a.improvement.length>500)throw Error('assessment below quality threshold');
 return total;
}
// Materials and offers use the same six editorial dimensions, but their
// actual published fields and category-specific requirements differ.
export function validateResourceAssessment(kind,item,review){
 let detail,required;
 if(kind==='material'){
  const k=item?.kit;
  if(!k||!Array.isArray(k.sections)||!Array.isArray(k.rows)||k.sections.length<4||k.sections.reduce((n,x)=>n+x.body.trim().length,0)<600||new Set(k.sections.map(x=>x.body.replace(/\s+/g,''))).size!==k.sections.length||new Set(k.rows.map(x=>x[1].trim())).size!==k.rows.length)throw Error('material depth incomplete');
  detail={sections:[{body:k.summary},...k.sections,{body:k.rows.map(x=>x.join('｜')).join('\n')},{body:k.limitations}]};
  required=['usable_example','task_specific','acceptance','rights_delivery'];
 }else if(kind==='benefit'){
  if(!item||typeof item.summary!=='string'||typeof item.conditions!=='string'||item.summary.trim().length<40||item.conditions.trim().length<100||!Array.isArray(item.missing)||item.missing.length||item.promoted!==false)throw Error('benefit detail incomplete');
  // Each line is actual reader-facing text, not a detached review declaration.
  const labels=['领取步骤','适用资格','免费范围','绑卡与续费','超额费用','期限与地区'];
  for(const label of labels){const line=item.conditions.split('\n').find(x=>x.startsWith(label+'：'));if(!line||line.slice(label.length+1).trim().length<8)throw Error('benefit condition missing')}
  detail={sections:[{body:item.summary},{body:item.conditions}]};
  required=['eligibility','claim_steps','billing','expiry_region','official_entry'];
 }else throw Error('unsupported resource');
 const checks=review?.resource_quality;
 if(!checks||Object.keys(checks).length!==required.length||!required.every(k=>checks[k]===true))throw Error('resource quality not approved');
 return validateEditorialAssessment(detail,review);
}
export async function initEditorialDetail(db){await db.prepare("CREATE TABLE IF NOT EXISTS sf_editorial_details(id TEXT PRIMARY KEY REFERENCES sf_editorial(id),content TEXT NOT NULL,review_id TEXT NOT NULL)").run()}
export async function initEditorialRevisions(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_editorial_revisions(id TEXT NOT NULL REFERENCES sf_editorial(id),version INTEGER NOT NULL,base_sha TEXT NOT NULL,digest TEXT NOT NULL,decision_sha TEXT NOT NULL,content TEXT NOT NULL,review TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(id,version),UNIQUE(id,digest))").run()
}
export async function editorialRevisionBase(db,id){
 await initEditorial(db);await initEditorialRevisions(db);
 const article=await q(db,"SELECT id,category,title,summary,action,risk,day,source,source_label FROM sf_editorial WHERE id=? AND state='published'",id).first();
 if(!article)return null;
 const revision=await q(db,"SELECT version,digest,content FROM sf_editorial_revisions WHERE id=? ORDER BY version DESC LIMIT 1",id).first();
 const fingerprint=JSON.stringify([article.id,article.category,article.title,article.summary,article.action,article.risk,article.day,article.source,article.source_label,revision?.version||0,revision?.digest||null]);
 const base_sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint))),x=>x.toString(16).padStart(2,'0')).join('');
 return {article,revision,base_sha,version:revision?.version||0};
}
export async function publicEditorialDetail(db,id,json){
 await initEditorial(db);await initEditorialDetail(db);
 const base=await editorialRevisionBase(db,id);
 if(!base)return json({error:'文章不存在或已撤回'},404);
 const {article}=base;
 let detail=base.revision?validateEditorialDetail(JSON.parse(base.revision.content)):null;
 if(!detail)try{const receipt=await q(db,"SELECT checks FROM sf_content_review_receipts WHERE kind='editorial' AND item_id=? AND public_id=? ORDER BY reviewed DESC LIMIT 1",id,id).first();const body=receipt?JSON.parse(receipt.checks).detail:null;if(body)detail=validateEditorialDetail(body)}catch{}
 if(!detail){const stored=await q(db,"SELECT content FROM sf_editorial_details WHERE id=?",id).first();if(stored)detail=validateEditorialDetail(JSON.parse(stored.content))}

 const attachments=[];
 // Resolve only actual currently published kits, preserving the existing claim and drive rules.
 if(detail)for(const kit of detail.related_kits){try{const g=await q(db,"SELECT id,title,summary FROM sf_goods WHERE id=? AND state='published'",kit).first();if(g)attachments.push({...g,...(detail.attachment_notes?{purpose:detail.attachment_notes.find(x=>x.id===kit)?.purpose||''}:{})})}catch{}}
 return json({article,content_maturity:detail?'body-present':'short-note',revision_version:base.version,revision_base:base.base_sha,detail:detail?{sections:detail.sections,...(detail.version===2?{version:2}:{})}:null,attachments});
}
export async function initEditorial(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_editorial(id TEXT PRIMARY KEY,category TEXT NOT NULL,title TEXT NOT NULL,summary TEXT NOT NULL,action TEXT NOT NULL,risk TEXT NOT NULL,source TEXT NOT NULL,source_label TEXT NOT NULL,day TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,published INTEGER,UNIQUE(source,title))").run();
}
export async function publicEditorial(db,json){
 await initEditorial(db);
 await initEditorialDetail(db);await initEditorialRevisions(db);
 const rows=(await db.prepare("SELECT e.id,e.category,e.title,e.summary,e.action,e.risk,e.source,e.source_label,e.day,e.published,CASE WHEN EXISTS(SELECT 1 FROM sf_editorial_details d WHERE d.id=e.id) OR EXISTS(SELECT 1 FROM sf_editorial_revisions r WHERE r.id=e.id) THEN 1 ELSE 0 END has_body FROM sf_editorial e WHERE e.state='published' ORDER BY e.published DESC,e.id LIMIT 200").all()).results;
 // Receipt-only historical bodies are also eligible; a missing table on a fresh
 // database is normal. Distinguish body presence from a completed value review.
 let receiptBodies=new Set(),receiptKnown=true;
 try{const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sf_content_review_receipts'").first();if(table)receiptBodies=new Set((await db.prepare("SELECT DISTINCT item_id FROM sf_content_review_receipts WHERE kind='editorial' AND public_id=item_id AND CASE WHEN json_valid(checks) THEN json_type(checks,'$.detail')='object' ELSE 0 END").all()).results.map(x=>x.item_id))}catch{receiptKnown=false}
 return json({items:rows.map(({has_body,...row})=>({...row,content_maturity:has_body||receiptBodies.has(row.id)?'body-present':receiptKnown?'short-note':'unknown'})),limit:200});
}
export async function adminEditorial(db,path,method,d,json){
 await initEditorial(db);
 if(method==='GET'&&path==='/api/admin/editorial'){
  return json({items:(await db.prepare('SELECT * FROM sf_editorial ORDER BY created DESC,id LIMIT 200').all()).results});
 }
 if(method!=='POST')return json({error:'操作无效'},405);
 if(path==='/api/admin/editorial/draft'){
  let x;try{x=validateEditorial(d)}catch{return json({error:'请检查分类、日期、来源和内容长度'},400)}
  const id=crypto.randomUUID();
  const r=await q(db,"INSERT INTO sf_editorial SELECT ?,?,?,?,?,?,?,?,?, 'draft',?,NULL WHERE (SELECT COUNT(*) FROM sf_editorial)<200 ON CONFLICT(source,title) DO NOTHING",id,x.category,x.title,x.summary,x.action,x.risk,x.source,x.source_label,x.day,Math.floor(Date.now()/1000)).run();
  return r.meta.changes?json({id},201):json({error:'同来源标题已存在或达到200条上限'},409);
 }
 if(path==='/api/admin/editorial/edit'){
  if(typeof d?.id!=='string'||!/^[-a-f0-9]{36}$/.test(d.id))return json({error:'编号无效'},400);
  let x;try{x=validateEditorial(d)}catch{return json({error:'请检查分类、日期、来源和内容长度'},400)}
  const r=await q(db,"UPDATE sf_editorial SET category=?,title=?,summary=?,action=?,risk=?,source=?,source_label=?,day=? WHERE id=? AND state='draft'",x.category,x.title,x.summary,x.action,x.risk,x.source,x.source_label,x.day,d.id).run();
  return r.meta.changes?json({ok:true}):json({error:'只有待审核草稿可以修改'},409);
 }
 if(path==='/api/admin/editorial/import'){
  // Explicitly import the research artifact, not arbitrary published content.
  if(!d||d.published!==false||!Array.isArray(d.items)||d.items.length!==1||d.state!=='review-required')return json({error:'仅接收单条待审核研究产物'},400);
  const item=d.items[0],e=item?.evidence?.[0];
  if(item?.state!=='review-required'||item?.category!=='opportunity'||item?.verified_revenue!==null||e?.status!=='unverified-discussion'||typeof e.url!=='string'||!/^https:\/\/news\.ycombinator\.com\/item\?id=\d{1,16}$/.test(e.url))return json({error:'研究来源或状态不符合要求'},400);
  return adminEditorial(db,'/api/admin/editorial/draft','POST',{category:'opportunity',title:item.title,summary:'公开讨论线索（待核对）：'+String(e.title||'').slice(0,180),action:item.experiment_proposal,risk:'公开讨论不是已验证的收入或购买意愿；需核对原始讨论、日期、成本和权限。',source:e.url,source_label:'Hacker News · 公开讨论线索',day:d.date},json);
 }
 if(path==='/api/admin/editorial/publish'||path==='/api/admin/editorial/withdraw'){
  if(typeof d?.id!=='string'||!/^[-a-f0-9]{36}$/.test(d.id))return json({error:'编号无效'},400);
  const publish=path.endsWith('/publish');
  if(publish&&!(d.source_checked===true&&d.claims_checked===true&&d.rights_checked===true&&d.quality_checked===true))return json({error:'发布前须完成四项核验'},400);
  if(!publish&&d.confirm!==true)return json({error:'须确认撤回'},400);
  const r=publish?await q(db,"UPDATE sf_editorial SET state='published',published=? WHERE id=? AND state='draft'",Math.floor(Date.now()/1000),d.id).run():await q(db,"UPDATE sf_editorial SET state='withdrawn' WHERE id=? AND state='published'",d.id).run();
  return r.meta.changes?json({ok:true}):json({error:'状态已变化或不存在'},409);
 }
 return json({error:'Not found'},404);
}

export async function initEditorialFeedback(db){
 await initEditorial(db);
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_editorial_feedback(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,article TEXT NOT NULL REFERENCES sf_editorial(id) ON DELETE CASCADE,interest INTEGER NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(uid,article))").run();
}
export async function recordEditorialFeedback(db,uid,d,json){
 if(typeof d?.id!=='string'||!/^[-a-f0-9]{36}$/.test(d.id)||typeof d.interest!=='boolean'||d.consent!==true)return json({error:'反馈格式无效'},400);
 await initEditorialFeedback(db);
 const r=await q(db,"INSERT INTO sf_editorial_feedback SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='published') AND ((SELECT COUNT(*) FROM sf_editorial_feedback WHERE uid=?)<100 OR EXISTS(SELECT 1 FROM sf_editorial_feedback WHERE uid=? AND article=?)) ON CONFLICT(uid,article) DO UPDATE SET interest=excluded.interest,updated=excluded.updated",uid,d.id,d.interest?1:0,Math.floor(Date.now()/1000),d.id,uid,uid,d.id).run();
 return r.meta.changes?json({ok:true}):json({error:'资讯不可反馈或已达上限'},409);
}
export async function editorialFeedbackSummary(db){
 await initEditorialFeedback(db);
 const rows=(await db.prepare("SELECT e.category,COUNT(DISTINCT f.uid) voters,COUNT(DISTINCT CASE WHEN f.interest=1 THEN f.uid END) interested,COUNT(DISTINCT CASE WHEN f.interest=0 THEN f.uid END) not_interested FROM sf_editorial_feedback f JOIN sf_editorial e ON e.id=f.article WHERE e.state='published' GROUP BY e.category").all()).results;
 return {categories:rows,note:'注册账号主动反馈；非阅读人数或购买意愿，多个文章的正负反馈可能重叠'};
}

// Account bookmarks are private, independent of editorial feedback and browser guest storage.
const bookmarkId=id=>typeof id==='string'&&(/^(intel-[1-6])$/.test(id)||/^edition-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id));
async function initBookmarks(db){
 await initEditorial(db);
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_editorial_bookmarks(uid TEXT NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,article TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(uid,article))").run();
}
async function bookmarkList(db,uid){
 return (await q(db,"SELECT b.article FROM sf_editorial_bookmarks b WHERE b.uid=? AND (b.article IN ('intel-1','intel-2','intel-3','intel-4','intel-5','intel-6') OR EXISTS(SELECT 1 FROM sf_editorial e WHERE 'edition-'||e.id=b.article AND e.state='published')) ORDER BY b.created DESC,b.article LIMIT 100",uid).all()).results.map(x=>x.article);
}
function insertBookmark(db,uid,id,now){
 return q(db,"INSERT INTO sf_editorial_bookmarks SELECT ?,?,? WHERE (SELECT COUNT(*) FROM sf_editorial_bookmarks WHERE uid=?)<100 AND (? IN ('intel-1','intel-2','intel-3','intel-4','intel-5','intel-6') OR EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='published')) ON CONFLICT(uid,article) DO NOTHING",uid,id,now,uid,id,id.slice(8));
}
export async function editorialBookmarks(db,uid,path,method,d,json){
 await initBookmarks(db);
 if(method==='GET'&&path==='editorial-bookmarks')return json({items:await bookmarkList(db,uid),limit:100});
 if(method!=='POST')return json({error:'操作无效'},405);
 // Withdrawn content is not returned and is removed from the current user's saved collection on a write.
 await q(db,"DELETE FROM sf_editorial_bookmarks WHERE uid=? AND article LIKE 'edition-%' AND NOT EXISTS(SELECT 1 FROM sf_editorial WHERE 'edition-'||id=article AND state='published')",uid).run();
 if(path==='editorial-bookmarks'){
  if(!bookmarkId(d?.id)||typeof d.saved!=='boolean')return json({error:'收藏参数无效'},400);
  if(d.saved)await insertBookmark(db,uid,d.id,Math.floor(Date.now()/1000)).run();
  else await q(db,'DELETE FROM sf_editorial_bookmarks WHERE uid=? AND article=?',uid,d.id).run();
  const items=await bookmarkList(db,uid);
  if(d.saved&&!items.includes(d.id))return json({error:'内容不可收藏或已达到100条上限'},409);
  return json({items,limit:100});
 }
 if(path==='editorial-bookmarks-import'){
  if(d?.confirm!==true||!Array.isArray(d.ids)||d.ids.length<1||d.ids.length>20||!d.ids.every(bookmarkId))return json({error:'每次可导入1至20条有效收藏，需明确确认'},400);
  const ids=[...new Set(d.ids)],now=Math.floor(Date.now()/1000);
  await db.batch(ids.map(id=>insertBookmark(db,uid,id,now)));
  const items=await bookmarkList(db,uid);
  return json({items,limit:100,accepted:ids.filter(x=>items.includes(x)).length,requested:ids.length});
 }
 return json({error:'操作无效'},404);
}
