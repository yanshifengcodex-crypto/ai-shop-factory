// One no-key, no-cost public GitHub alternative scan per UTC day.
// Results are leads about alternatives, never proof of demand, payment or a reuse license.
const QUERIES={
 home:'home inspection checklist in:name,description',
 renovation:'renovation budget tracker in:name,description',
 career:'job application tracker in:name,description',
 'ai-learning':'AI learning resources in:name,description',
 'ai-automation':'AI workflow automation in:name,description',
 'micro-business':'micro saas starter in:name,description',
 'freelance-tools':'freelance invoice tracker in:name,description',
 'open-templates':'open source templates in:name,description'
};
const stmt=(db,s,...a)=>db.prepare(s).bind(...a);
export function chooseTopic(votes,day){
 const sorted=(votes||[]).filter(x=>Object.hasOwn(QUERIES,x.topic)).sort((a,b)=>b.count-a.count||a.topic.localeCompare(b.topic));
 return sorted[0]?.topic||Object.keys(QUERIES)[Math.floor(Date.parse(day+'T00:00:00Z')/86400000)%Object.keys(QUERIES).length];
}
export async function fetchAlternatives(topic,fetcher=fetch){
 if(!Object.hasOwn(QUERIES,topic))throw Error('invalid topic');
 const u=new URL('https://api.github.com/search/repositories');
 u.searchParams.set('q',QUERIES[topic]);u.searchParams.set('sort','updated');u.searchParams.set('per_page','5');
 const r=await fetcher(u.toString(),{headers:{Accept:'application/vnd.github+json','User-Agent':'AI-Shop-Factory-public-alternative-scan','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const data=await r.json();if(!Array.isArray(data.items))throw Error('invalid response');
 return data.items.slice(0,5).flatMap(item=>{
  const name=item.full_name;if(typeof name!=='string'||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(name)||name.includes('..'))return [];
  return [{name,url:'https://github.com/'+name,description:typeof item.description==='string'?item.description.slice(0,300):'',license:item.license?.spdx_id?.slice(0,32)||'unknown',updated:typeof item.updated_at==='string'?item.updated_at.slice(0,10):'',stars:Number.isSafeInteger(item.stargazers_count)?Math.max(0,item.stargazers_count):0,verified:false}];
 });
}
export async function scanMarket(db,env,record,fetcher=fetch){
 if(env.SHOP_MARKET_SCAN==='off')return {state:'disabled'};
 const day=record.day,topic=chooseTopic(record.snapshot.votes,day);
 const r=await stmt(db,"INSERT INTO sf_market(day,topic,state,sources,created) VALUES(?,?,'running','[]',?) ON CONFLICT(day) DO NOTHING",day,topic,Math.floor(Date.now()/1000)).run();
 if(!r.meta.changes)return stmt(db,'SELECT day,topic,state,sources FROM sf_market WHERE day=?',day).first();
 let state='completed',sources=[];
 try{sources=await fetchAlternatives(topic,fetcher)}catch{state='failed'}
 await stmt(db,'UPDATE sf_market SET state=?,sources=? WHERE day=?',state,JSON.stringify(sources),day).run();
 return {day,topic,state,sources:JSON.stringify(sources)};
}
