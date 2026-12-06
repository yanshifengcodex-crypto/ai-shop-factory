// Source registry: public references and operator-recorded permission only.
// Never downloads, redistributes, or treats a public URL as a license.
const q=(db,s,...args)=>db.prepare(s).bind(...args);
const kinds=new Set(['ai','tutorial','template','tool','business','other']);
function field(v,max,min=1){
 if(typeof v!=='string'||v.trim().length<min||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error('字段无效');
 return v.trim();
}
export function validateSource(d){
 if(!d||!kinds.has(d.kind))throw Error('材料分类无效');
 const title=field(d.title,120), raw=field(d.url,500);
 let u;try{u=new URL(raw)}catch{throw Error('来源链接无效')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||[...u.searchParams.keys()].some(k=>/token|secret|password|signature|auth|credential|key/i.test(k)))throw Error('仅接受不含凭据的公开 HTTPS 来源');
 const rights=d.rights??'link-only';
 if(!['link-only','permission-recorded'].includes(rights))throw Error('授权状态无效');
 const evidence=field(d.evidence??'',300,rights==='permission-recorded'?12:0);
 if(rights==='permission-recorded'&&d.confirm!==true)throw Error('须核对再分发和商业用途授权');
 return {title,url:u.href,kind:d.kind,rights,evidence};
}
export async function initSources(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS sf_material_sources(id TEXT PRIMARY KEY,title TEXT NOT NULL,url TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,rights TEXT NOT NULL,evidence TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL)").run();
}
export async function adminSources(db,path,method,d,json){
 await initSources(db);
 if(method==='GET'&&path==='/api/admin/evolution/materials'){
  const rows=(await db.prepare('SELECT * FROM sf_material_sources ORDER BY updated DESC LIMIT 300').all()).results;
  return json({sources:rows,channels:{cloud:'not-authorized',xiaohongshu:'not-authorized',x:'not-authorized'},note:'仅登记来源及经营者核对的授权，不代表已下载、已上传或已发布'});
 }
 if(method!=='POST'||path!=='/api/admin/evolution/materials')return json({error:'操作无效'},400);
 let source;try{source=validateSource(d)}catch(e){return json({error:e.message},400)}
 const now=Math.floor(Date.now()/1000);
 const result=await q(db,'INSERT INTO sf_material_sources SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM sf_material_sources)<300 OR EXISTS(SELECT 1 FROM sf_material_sources WHERE url=?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,kind=excluded.kind,rights=excluded.rights,evidence=excluded.evidence,updated=excluded.updated',crypto.randomUUID(),source.title,source.url,source.kind,source.rights,source.evidence,now,now,source.url).run();
 return result.meta.changes?json({ok:true}):json({error:'材料库达到上限；请先整理来源'},409);
}
