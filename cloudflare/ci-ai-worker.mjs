// CI ONLY: deterministic fixture, never used as production Worker main.
import worker from './worker.mjs';
import {initCustomers} from './customer.mjs';
import {initGoods,validateKit} from './goods.mjs';
import {initGrowth} from './growth.mjs';
import {rememberVersions} from './versions.mjs';
import {runAI} from './ai.mjs';
import {runCold,coldStatus,adminCold,publicContent} from './cold.mjs';
async function coldTest(env,req){
 const db=env.COLD_DB;await initCustomers(db);await initGoods(db);await initGrowth(db);
 const count=await db.prepare('SELECT COUNT(*) n FROM sf_users').first();if(count.n!==0)throw Error('cold test must have zero users');
 const json=(v,s=200)=>Response.json(v,{status:s});
 const blocked=await adminCold(db,'/api/admin/cold/settings','POST',{auto_publish:true},json);
 if(blocked.status!==400)throw Error('missing approval');
 await adminCold(db,'/api/admin/cold/settings','POST',{auto_publish:true,confirm:true},json);
 const day=new Date().toISOString().slice(0,10);
 const fixture=async()=>Response.json({hits:[{objectID:'123',title:'CI public discussion 1',num_comments:2},{objectID:'456',title:'CI public discussion 2',num_comments:3}]});
 const r=await runCold(db,{},day,validateKit,fixture);
 const s=await coldStatus(db);const gid=s.pilots[0].gid;
 const page=await publicContent(db,new Request(new URL('/p/'+gid,req.url)),{});
 const sitemap=await publicContent(db,new Request(new URL('/sitemap.xml',req.url)),{});
 const dup=await runCold(db,{},day,validateKit,()=>{throw Error('must not repeat')});
 const ledger=await db.prepare('SELECT COUNT(*) n FROM sf_money').first();
 return json({result:r,pilots:s.pilots.length,tasks:s.tasks.length,page:page.status,sitemap:(await sitemap.text()).includes('/p/'+gid),duplicate:dup.duplicate,users:count.n,receipts:ledger.n});
}
async function radarTest(env,req){
 const {syncRadar,radarStatus,RADAR_ORIGIN}=await import('./freebie-radar.mjs');
 const db=env.COLD_DB,now=Math.floor(Date.now()/1000)-2*86400;
 const fixture=start=>async url=>{
  const offset=Number(url.searchParams.get('offset'));
  return Response.json({offset,limit:100,total:2400,items:Array.from({length:100},(_,i)=>({
   id:start+offset+i+1,title:'CI Radar 合成福利 '+(start+offset+i+1),summary:'仅用于隔离测试',url:'https://example.com/ci/'+(start+offset+i+1),kind:'freebie',obtain:'free',category:'ai',status:'active',first_seen_at:new Date(now*1000).toISOString(),expires_at:null
  }))});
 };
 const first=await syncRadar(db,fixture(0),now);
 const second=await syncRadar(db,fixture(200),now+86400);
 const failure=await syncRadar(db,async()=>new Response('blocked',{status:429}),now+2*86400);
 const status=await radarStatus(db);
 const catalog=await worker.fetch(new Request(new URL('/api/benefits',req.url)),{...env,DB:db,SHOP_RADAR_BENEFITS:'1'});
 const firstPage=await catalog.json();
 const nextPage=await (await worker.fetch(new Request(new URL('/api/benefits?offset='+firstPage.next_offset,req.url)),{...env,DB:db,SHOP_RADAR_BENEFITS:'1'})).json();
 return Response.json({first,second,failure,status,source:RADAR_ORIGIN,counts:[firstPage.items.length,nextPage.items.length],unique:new Set([...firstPage.items,...nextPage.items].map(x=>x.id)).size});
}
const kit={title:'会议行动工具包（CI合成）',summary:'合成测试数据，不是实际模型生成内容',sections:['准备','议程','纪要','跟进'].map(h=>({heading:h,body:'先确定该阶段的明确目标和责任范围，登记需要核对的具体事项，并在完成之后安排复盘。'})),rows:['准备','议程','纪要','跟进'].map(h=>[h,'完成'+h+'并记录结果','待完成','']),limitations:'仅供集成测试'};
const AI={run:async(model,opts)=>{const input=JSON.parse(opts.messages[1].content);const prev=input.previous;const out=prev?{...prev,sections:prev.sections.map(x=>({...x,body:x.body+'。进一步明确每项的完成标准，并安排核对记录和后续复盘。'}))}:kit;return {response:JSON.stringify(out),usage:{prompt_tokens:100,completion_tokens:200}}}};
export default {fetch:async(req,env,ctx)=>{if(new URL(req.url).pathname.startsWith('/__ci/commerce/')){const u=new URL(req.url);u.pathname=u.pathname.slice('/__ci/commerce'.length);return worker.fetch(new Request(u,req),{...env,DB:env.COLD_DB,AI,STRIPE_WEBHOOK_SECRET:'whsec_CI_fixture_not_a_real_secret'},ctx)}if(new URL(req.url).pathname==='/__ci/radar-test'){if(req.headers.get('Authorization')!=='Basic '+btoa('shop:'+env.SHOP_PASSWORD))return new Response(null,{status:401});return radarTest(env,req)}if(new URL(req.url).pathname==='/__ci/cold-test'){if(req.headers.get('Authorization')!=='Basic '+btoa('shop:'+env.SHOP_PASSWORD))return new Response(null,{status:401});return coldTest(env,req)}if(new URL(req.url).pathname==='/__ci/next-day'){if(req.headers.get('Authorization')!=='Basic '+btoa('shop:'+env.SHOP_PASSWORD))return new Response(null,{status:401});const day=new Date(Date.now()+86400000).toISOString().slice(0,10);await rememberVersions(env.DB,day);const result=await runAI(env.DB,{...env,AI},day,validateKit);if(result.state!=='revision-created')throw Error('CI fixture revision was not created');return new Response('CI explicit synthetic revision only')}return worker.fetch(req,{...env,AI},ctx)},scheduled:(event,env,ctx)=>worker.scheduled(event,{...env,AI},ctx)};
