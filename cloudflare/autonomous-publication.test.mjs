import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateAutonomousReview} from './autonomous-publication.mjs';
const now=Date.parse('2026-12-14T00:00:00Z');
const words=['Concrete reader deliverable','Specific research finding','Evidence and limitations','Original method comparison','Visual format is sufficient','Complete reusable example'];
const body=words.join('\n')+'\n'+'An illustrative example with no real customer or income. '.repeat(16)+'\nhttps://git-scm.com/docs/git-diff\nhttps://pre-commit.com/';
const d={schema_version:3,kind:'learn',source_id:'learn-example',editorial_version:2,markdown:body,images:[]};
const keys=['utility','research','evidence','originality','visual','completeness'],max=[25,20,20,15,10,10];
const risk=Object.fromEntries(['financial-advice','medical','legal-advice','identity-data','unsafe-instructions','unverified-income','copyright-uncertain','paid-claim','sensitive-operation','unverified-offer'].map(k=>[k,false]));
function packet(){return {policy_version:1,mode:'ai-policy-review',decision:'publish',id:d.source_id,version:2,digest:'a'.repeat(64),request_sha256:'b'.repeat(64),risk:{...risk},checks:{source:true,claims:true,rights:true,quality:true},unresolved:[],evidence:[{url:'https://git-scm.com/docs/git-diff',checked_day:'2026-12-14',finding:'Official documentation supplies the command semantics.'},{url:'https://pre-commit.com/',checked_day:'2026-12-14',finding:'Official documentation supplies hook limitations.'}],assessment:Object.fromEntries(keys.map((k,i)=>[k,{score:max[i],excerpt:words[i],finding:'Distinct evidence-based reviewer assessment: '+words[i]}])),note:'This is an explicitly fictional low-risk teaching example.',improvement:'Verify the workflow on additional permitted examples.',visual_mode:'text-sufficient',visual_reason:'A compact text-based example does not need decoration.'}}
test('autonomous policy eligible only for complete exact low-risk review',()=>{assert.equal(evaluateAutonomousReview(packet(),d,now).eligible,true)});
test('autonomous policy holds risky, expired, fabricated or incomplete review',()=>{
 for(const mutate of [p=>p.risk.medical=true,p=>p.unresolved.push('unknown'),p=>p.evidence[0].checked_day='2026-10-01',p=>p.evidence[0].url='https://fake.example/',p=>p.assessment.utility.excerpt='not present',p=>p.assessment.utility.score=10,p=>p.visual_mode='original-assets',p=>p.version=1,p=>p.checks.rights=false]){let p=packet();mutate(p);assert.equal(evaluateAutonomousReview(p,d,now).eligible,false)}
 assert.equal(evaluateAutonomousReview(packet(),{...d,kind:'benefit'},now).eligible,false);
 assert.equal(evaluateAutonomousReview(packet(),{...d,markdown:body+' 保证盈利'},now).eligible,false);
});
