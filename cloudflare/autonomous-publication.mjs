// Autonomous publication is a scoped, separately authenticated policy decision,
// NOT a claim of independent human/model review or factual proof.
const DIMENSIONS={utility:25,research:20,evidence:20,originality:15,visual:10,completeness:10};
const hashOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const textOK=(s,a,b)=>typeof s==='string'&&s.trim().length>=a&&s.length<=b;
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const flags=['financial-advice','medical','legal-advice','identity-data','unsafe-instructions','unverified-income','copyright-uncertain','paid-claim','sensitive-operation','unverified-offer'];
const secrets=/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,}|[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=)/i;
const blocked=/(?:稳赚不赔|保证盈利|保证收益|保证成交|保证领取|无需授权即可|绕过(?:认证|风控|版权)|免实名代领)/;
function httpsURL(s){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|\[|\d+\.\d+\.\d+\.\d+$)/i.test(u.hostname)&&!/[?&](?:token|secret|password|signature|api[_-]?key|credential|auth)=/i.test(s)?u:null}catch{return null}
}
// V4 evidence category guard, not proof of facts or a market survey.
function demandEvidenceOK(packet,body){
 const d=packet.demand_evidence;
 const types=['buyer-problem','purchase-request','live-offer','historical-feedback','transaction-record','tool-capability','counterevidence'];
 if(!d||!['exploration','demand-signal','commercial-evidence'].includes(d.level)||!textOK(d.audience,4,200)||!textOK(d.problem,8,350)||!textOK(d.excerpt,8,240)||!body.includes(d.excerpt)||!textOK(d.counterevidence,8,240)||!body.includes(d.counterevidence)||!Array.isArray(d.signals)||!d.signals.length||d.signals.length>12)return false;
 const urls=new Set(packet.evidence.map(x=>x.url)),seen=new Set(),signals=new Set();
 for(const s of d.signals){
  if(!s||!urls.has(s.url)||!types.includes(s.type)||seen.has(s.url+'|'+s.type))return false;
  seen.add(s.url+'|'+s.type);signals.add(s.type);
 }
 const demand=['buyer-problem','purchase-request','historical-feedback','transaction-record'].some(x=>signals.has(x));
 if(d.level==='exploration')return /(?:需求|付费|成交|市场|收入).{0,20}(?:未知|尚未|未验证|未核实|不确定)|(?:尚未|未验证|未核实).{0,20}(?:需求|付费|成交|市场|收入)/.test(d.excerpt);
 if(d.level==='demand-signal')return demand;
 return signals.has('transaction-record')||signals.has('live-offer')&&(signals.has('purchase-request')||signals.has('historical-feedback'));
}
export function evaluateAutonomousReview(packet,article,now=Date.now()){
 const fail=reason=>({eligible:false,reason});
 if(!packet||secrets.test(JSON.stringify(packet))||![1,2].includes(packet.policy_version)||packet.mode!=='ai-policy-review'||packet.decision!=='publish'||packet.id!==article?.source_id||packet.version!==article?.editorial_version||!hashOK(packet.digest)||!hashOK(packet.request_sha256))return fail('identity');
 if(article.schema_version!==3||!['handbook','learn','material','opportunity'].includes(article.kind))return fail('kind-hold');
 // Offers with expiry, financial, sensitive or otherwise uncertain claims stay in review.
 if(!exactKeys(packet.risk,flags)||flags.some(k=>packet.risk[k]!==false)||!Array.isArray(packet.unresolved)||packet.unresolved.length!==0)return fail('risk-hold');
 if(!exactKeys(packet.checks,['source','claims','rights','quality'])||Object.values(packet.checks).some(v=>v!==true))return fail('checks');
 const body=article.markdown;
 if(typeof body!=='string'||body.trim().length<600||blocked.test(body))return fail('body-hold');
 if(!Array.isArray(packet.evidence)||packet.evidence.length<2||packet.evidence.length>12)return fail('evidence');
 const domains=new Set(),urls=new Set();
 for(const e of packet.evidence){
  const u=httpsURL(e?.url),day=Date.parse(e?.checked_day+'T00:00:00Z');
  if(!u||urls.has(e.url)||!body.includes(e.url)||!textOK(e.finding,18,700)||!/^\d{4}-\d{2}-\d{2}$/.test(e.checked_day||'')||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==e.checked_day||day>now+86400000||day<now-30*86400000)return fail('evidence');
  urls.add(e.url);domains.add(u.hostname.replace(/^www\./,''));
 }
 if(domains.size<2)return fail('source-diversity');
 if(packet.policy_version===2&&article.kind==='opportunity'&&!demandEvidenceOK(packet,body))return fail('demand-evidence-hold');
 if(!exactKeys(packet.assessment,Object.keys(DIMENSIONS)))return fail('assessment');
 let score=0;const excerpts=new Set(),findings=new Set();
 for(const [k,max] of Object.entries(DIMENSIONS)){
  const d=packet.assessment[k];
  if(!d||!Number.isInteger(d.score)||d.score<Math.ceil(max*.6)||d.score>max||!textOK(d.excerpt,8,180)||!body.includes(d.excerpt)||excerpts.has(d.excerpt)||!textOK(d.finding,20,500)||findings.has(d.finding))return fail('assessment');
  excerpts.add(d.excerpt);findings.add(d.finding);score+=d.score;
 }
 if(score<85)return fail('quality-hold');
 if(!textOK(packet.note,30,650)||!textOK(packet.improvement,20,500))return fail('rationale');
 if(!['original-assets','evidence-assets','text-sufficient'].includes(packet.visual_mode))return fail('visual');
 if(packet.visual_mode!=='text-sufficient'&&!article.images?.length)return fail('visual');
 if(!textOK(packet.visual_reason,20,400))return fail('visual');
 return {eligible:true,score,mode:'ai-policy-review'};
}
