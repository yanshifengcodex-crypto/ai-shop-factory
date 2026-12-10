// Reviewed, append-only content improvements. Uses the existing limited review
// authorization; never changes title, original source, original publication date or ID.
import {editorialRevisionBase,validateEditorialQuality,validateEditorialAssessment,editorialQualityChecks} from './editorial.mjs';
import {materialRecoveryDays} from './material-inbox.mjs';
const q=(db,s,...a)=>db.prepare(s).bind(...a);
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const evidenceOK=e=>{try{const u=new URL(e.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&typeof e.finding==='string'&&e.finding.trim().length>=10&&e.finding.length<=1000}catch{return false}};
export async function applyEditorialRevision(db,d,json,now=Date.now(),requireQuality=false){
 const raw=d?.revision,review=d?.review;
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>65536||review?.schema_version!==1||review.reviewer_role!=='independent-reviewer'||review.decision!=='recommend-approve'||review.published!==false||review.revision_sha256!==await sha(raw)||typeof review.note!=='string'||review.note.trim().length<10||review.note.length>1000||!Array.isArray(review.unresolved)||review.unresolved.length||!Array.isArray(review.evidence)||review.evidence.length<1||review.evidence.length>8||!review.evidence.every(e=>evidenceOK(e)&&materialRecoveryDays(now).includes(e.checked_day)))return json({error:'invalid-reviewed-revision'},400);
 const checks=review.checks;if(!checks||Object.keys(checks).length!==4||!['source','claims','rights','quality'].every(k=>checks[k]===true))return json({error:'review-checks-required'},400);
 let v;try{v=JSON.parse(raw)}catch{return json({error:'invalid-revision'},400)}
 if(v.schema_version!==1||v.state!=='review-required'||v.published!==false||!materialRecoveryDays(now).includes(v.day)||review.day!==v.day||!/^[-a-f0-9]{36}$/.test(v.id)||!Number.isSafeInteger(v.base_version)||v.base_version<0||!(/^[a-f0-9]{64}$/.test(v.base_sha||''))||typeof v.reason!=='string'||v.reason.trim().length<10||v.reason.length>500||/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=)/i.test(raw))return json({error:'invalid-revision'},400);
 const base=await editorialRevisionBase(db,v.id);if(!base)return json({error:'article-not-public'},404);
 const digest=review.revision_sha256,decision=await sha(stable(review));
 const prior=await q(db,"SELECT version,decision_sha FROM sf_editorial_revisions WHERE id=? AND digest=?",v.id,digest).first();
 if(prior)return prior.decision_sha===decision?json({state:'already-applied',id:v.id,version:prior.version,digest,newly_updated:0}):json({error:'different-review-for-revision'},409);
 if(v.base_version!==base.version||v.base_sha!==base.base_sha)return json({error:'stale-revision-base'},409);
 if(!review.evidence.some(e=>e.url===base.article.source))return json({error:'original-source-evidence-required'},400);
 let content;try{content=validateEditorialQuality({category:base.article.category,detail:v.detail},review);if(review.editorial_assessment||requireQuality&&v.day>='2026-12-11')validateEditorialAssessment(v.detail,review)}catch{return json({error:'content-quality-required'},400)}
 // Preserve current article ID and original metadata. Check all related public items again in the same insert.
 const a=base.article,version=base.version+1,guards=["EXISTS(SELECT 1 FROM sf_editorial WHERE id=? AND state='published' AND category=? AND title=? AND summary=? AND action=? AND risk=? AND day=? AND source=? AND source_label=?)","COALESCE((SELECT MAX(version) FROM sf_editorial_revisions WHERE id=?),0)=?"],args=[a.id,a.category,a.title,a.summary,a.action,a.risk,a.day,a.source,a.source_label,a.id,base.version];
 for(const id of content.related_kits){guards.push("EXISTS(SELECT 1 FROM sf_goods WHERE id=? AND state='published')");args.push(id)}
 const result=await q(db,"INSERT INTO sf_editorial_revisions SELECT ?,?,?,?,?,?,?,? WHERE "+guards.join(' AND ')+" ON CONFLICT DO NOTHING",v.id,version,v.base_sha,digest,decision,JSON.stringify(content),JSON.stringify(review),Math.floor(now/1000),...args).run();
 if(!result.meta.changes)return json({error:'stale-or-unavailable-attachment'},409);
 return json({state:'applied',id:v.id,version,digest,newly_updated:1});
}
