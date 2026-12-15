import {json,text,int,body} from './http.mjs';
export async function initProjects(db){await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, topic TEXT NOT NULL, audience TEXT NOT NULL, problem TEXT NOT NULL, price INTEGER NOT NULL, created TEXT NOT NULL)'),db.prepare('CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), url TEXT NOT NULL, note TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, UNIQUE(project_id,url))'),db.prepare('CREATE TABLE IF NOT EXISTS trials(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), day TEXT NOT NULL, channel TEXT NOT NULL, variant TEXT NOT NULL, visits INTEGER NOT NULL, orders INTEGER NOT NULL, revenue INTEGER NOT NULL, refund INTEGER NOT NULL, spend INTEGER NOT NULL, budget INTEGER NOT NULL, UNIQUE(project_id,day,channel,variant))')])}

export async function projectRoute(req,env,path){
  if(!env.DB)return json({error:'缺少 D1 DB 绑定'},503);
  try{
    await initProjects(env.DB);
    const db=env.DB;
    if(path==='/api/projects'&&req.method==='GET'){
      const r=await db.prepare('SELECT * FROM projects ORDER BY created DESC LIMIT 100').all();return json(r.results);
    }
    if(path==='/api/projects'&&req.method==='POST'){
      const d=await body(req),id=crypto.randomUUID(),topic=text(d,'topic',100),audience=text(d,'audience',200),problem=text(d,'problem',500),price=int(d,'price',1000000);
      await db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?)').bind(id,topic,audience,problem,price,new Date().toISOString()).run();
      return json({id},201);
    }
    const m=path.match(/^\/api\/projects\/([a-f0-9-]{36})\/(evidence|trials|detail)$/);
    if(!m)return json({error:'Not found'},404);
    const [,id,action]=m;
    const p=await db.prepare('SELECT * FROM projects WHERE id=?').bind(id).first();
    if(!p)return json({error:'项目不存在'},404);
    if(action==='detail'&&req.method==='GET'){
      const e=await db.prepare('SELECT * FROM evidence WHERE project_id=? LIMIT 200').bind(id).all(),t=await db.prepare('SELECT * FROM trials WHERE project_id=? ORDER BY day DESC LIMIT 200').bind(id).all();
      const totals=await db.prepare('SELECT COALESCE(SUM(visits),0) visits,COALESCE(SUM(orders),0) orders,COALESCE(SUM(revenue-refund-spend),0) net,COALESCE(MAX(spend>budget),0) over_budget FROM trials WHERE project_id=?').bind(id).first();
      return json({project:p,evidence:e.results,trials:t.results,totals});
    }
    if(req.method!=='POST')return json({error:'Method not allowed'},405);
    const d=await body(req);
    if(action==='evidence'){
      const raw=text(d,'url',1000),url=new URL(raw);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('仅接受公开来源链接');url.hash='';
      const note=text(d,'note',1500);
      // Only manual observations; user verification is never an automated market claim.
      await db.prepare('INSERT INTO evidence VALUES(?,?,?,?,?) ON CONFLICT(project_id,url) DO NOTHING').bind(crypto.randomUUID(),id,url.href,note,d.verified===true?1:0).run();
      return json({ok:true},201);
    }
    if(action==='trials'){
      const day=text(d,'day',10),channel=text(d,'channel',50),variant=text(d,'variant',100);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>new Date().toISOString().slice(0,10))throw Error('日期无效');
      const v=int(d,'visits'),o=int(d,'orders'),r=int(d,'revenue',100000000),f=int(d,'refund',100000000),s=int(d,'spend',100000000),b=int(d,'budget',100000000);
      if(o>v||f>r||(o===0&&r!==0)||(o>0&&r===0))throw Error('访问、订单、收入或退款不一致');
      const result=await db.prepare('INSERT INTO trials VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(project_id,day,channel,variant) DO NOTHING').bind(crypto.randomUUID(),id,day,channel,variant,v,o,r,f,s,b).run();
      if(result.meta.changes===0)return json({error:'同日同渠道同方案已记录'},409);
      return json({ok:true},201);
    }
    return json({error:'Not found'},404);
  }catch(e){
    // SQL/provider internals must not leak.
    const msg=String(e.message||'');return json({error:/^(字段无效|数值无效|来源验证|JSON|请求过大|仅接受|日期无效|访问、订单)/.test(msg)?msg:'请求失败，请检查格式或数据库额度'},400);
  }
}
