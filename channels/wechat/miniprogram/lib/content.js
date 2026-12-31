// A single read-only channel adapter. No cookies, account tokens or write APIs.
const ORIGIN='https://aiwaik.cn';
const KINDS=['research','handbook','learn','benefits','materials'];
const labels={research:'原创研究',handbook:'副业库',learn:'学点啥',benefits:'免费领',materials:'资料库'};
function valid(kind,id){return KINDS.includes(kind)&&typeof id==='string'&&id.length>0&&({research:/^opp-[a-z0-9][a-z0-9-]{2,79}$/,handbook:/^ch[0-9]{4,6}\.md$/,learn:/^[a-z0-9][a-z0-9-]{0,99}$/,benefits:/^[a-zA-Z0-9_-]{1,100}$/,materials:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/}[kind]||/^$/).test(id)}
const categorySymbols={commerce:'商',service:'服',content:'创',tech:'技'};
const kindSymbols={handbook:'业',learn:'学',benefits:'领',materials:'资'};
function item(kind,x){if(!x||typeof x!=='object')return null;const id=kind==='handbook'?x.name:x.id;if(!valid(kind,id)||typeof x.title!=='string'||!x.title.trim())return null;return {key:kind+':'+id,kind,id,title:x.title,summary:typeof x.summary==='string'?x.summary:'',label:labels[kind],cover:safeImage(x.cover?.url),symbol:(Object.hasOwn(categorySymbols,x.category)?categorySymbols[x.category]:kindSymbols[kind])||'',tags:Array.isArray(x.tags)?x.tags.filter(t=>typeof t==='string').join(' '):'',raw:x}}
function normalize(kind,rows){if(!Array.isArray(rows))throw Error('目录格式错误');const seen=new Set();return rows.map(x=>item(kind,x)).filter(x=>x&&!seen.has(x.key)&&seen.add(x.key))}
function path(kind,offset=0,id=null){if(!KINDS.includes(kind))throw Error('栏目无效');if(id!==null&&!valid(kind,id))throw Error('编号无效');if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw Error('分页无效');if(kind==='learn')return '/api/learn';if(kind==='materials')return id?'/api/materials/detail/'+encodeURIComponent(id):'/api/customer/catalog';if(kind==='research')return id?'/api/experience/public?id='+encodeURIComponent(id):'/api/opportunities?limit=20&offset='+offset;return '/api/'+kind+(id?'?id='+encodeURIComponent(id):'?offset='+offset+(kind==='benefits'?'&limit=20':''))}
async function lessons(get,{compact=false,id}={}){
 const primary=id?'/api/learn?id='+encodeURIComponent(id):compact?'/api/learn?view=cards':'/api/learn';
 const paths=[primary,'/learn-lessons-v1.json'];
 const results=await Promise.allSettled(paths.map(p=>Promise.resolve().then(()=>get(p))));
 const available=results.filter(r=>r.status==='fulfilled'&&Array.isArray(r.value?.lessons));
 if(!available.length)throw results.find(r=>r.status==='rejected'&&r.reason?.code==='request-domain')?.reason||Error('教程暂不可用');
 return {rows:normalize('learn',available.flatMap(r=>r.value.lessons)),partial:available.length<paths.length}
}
async function list(get,kind,offset=0,query='',options={}){if(kind==='materials'){const d=await get(path(kind,offset));if(!Array.isArray(d.goods))throw Error('资料目录格式错误');return {items:normalize(kind,d.goods.filter(x=>x?.state==='published')),next:null,partial:false}}if(kind==='learn'){const l=await lessons(get,{compact:true});return {items:l.rows,next:null,partial:l.partial}}let route=path(kind,offset);
 if(kind==='research'){
  if(Number.isInteger(options.limit)&&options.limit>=1&&options.limit<=40)route=route.replace('limit=20','limit='+options.limit);
  if(options.topic)route+='&topic='+encodeURIComponent(options.topic);
 }
 if(serverSearch(kind)&&query)route+='&q='+encodeURIComponent(query);
 if(kind==='handbook'&&options.category)route+='&category='+encodeURIComponent(options.category);
 const d=await get(route);
 if(kind==='research'&&options.topic&&d.topic!==options.topic)throw Error('主题暂不可用');
 if(!Array.isArray(d.items)||!(d.next_offset===null||(Number.isSafeInteger(d.next_offset)&&d.next_offset>offset)))throw Error('目录响应异常');return {items:normalize(kind,d.items),next:d.next_offset,partial:false}}
function safeImage(url){return typeof url==='string'&&/^\/api\/experience\/image\/(?:opp-[a-z0-9][a-z0-9-]{2,79}|ch[0-9]{4,6}\.md|learn-[a-z0-9][a-z0-9-]{1,79}|(?:material-)?[a-f0-9-]{36})\/[1-9][0-9]{0,3}\/[a-f0-9]{64}$/.test(url)?ORIGIN+url:null}
// Render a safe, deliberately limited Markdown subset as native text and layout blocks.
// Raw HTML is never interpreted; ordinary links remain visible text, not navigations.
function blocks(md,images=[]){
 const out=[],lookup=new Map((Array.isArray(images)?images:[]).filter(x=>x&&typeof x.asset_sha==='string'&&safeImage(x.url)).map(x=>[x.asset_sha,safeImage(x.url)]));
 const lines=String(md||'').replace(/\r/g,'').split('\n');
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
 const separator=line=>typeof line==='string'&&line.includes('|')&&cells(line).length>=2&&cells(line).every(x=>/^:?-{3,}:?$/.test(x));
 const pipe=line=>typeof line==='string'&&/^\s*\|/.test(line);
 const inline=line=>line.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'$1（$2）').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/__([^_]+)__/g,'$1').replace(/`([^`]+)`/g,'$1');
 let code=null;
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(/^\s*```/.test(line)){if(code===null)code=[];else{out.push({type:'code',text:code.join('\n')});code=null}continue}
  if(code!==null){code.push(line);continue}
  if(!line.trim())continue;
  const img=line.match(/^!\[([^\]]*)\]\(asset:([a-f0-9]{64})\)$/);
  if(img){const src=lookup.get(img[2]);out.push(src?{type:'image',src,text:img[1]}:{type:'text',text:'[图片：'+img[1]+']'});continue}
  if(pipe(line)&&separator(lines[i+1])){
   const header=cells(line),rows=[header];i++;
   while(pipe(lines[i+1])){i++;rows.push(cells(lines[i]))}
   out.push({type:'table',rows:rows.map((row,index)=>({index,cells:row.map((text,key)=>({key,text:inline(text)}))}))});continue
  }
  const h=line.match(/^#{1,6}\s+(.+)$/),li=line.match(/^\s*([-*+] |\d+[.)] )(.+)$/),quote=line.match(/^>\s?(.*)$/);
  if(/^\s*(?:---+|\*\*\*+)\s*$/.test(line)){out.push({type:'divider',text:''});continue}
  out.push(h?{type:'h',text:inline(h[1])}:li?{type:'list',text:inline(li[2]),marker:/^\d/.test(li[1])?li[1].trim():'•'}:quote?{type:'quote',text:inline(quote[1])}:{type:'text',text:inline(line)});
 }
 if(code!==null)out.push({type:'code',text:code.join('\n')});
 return out.map((x,key)=>({...x,key}))
}
async function detail(get,kind,id){
 if(!valid(kind,id))throw Error('编号无效');
 let raw;
 if(kind==='learn'){
  const result=await lessons(get,{id});
  raw=result.rows.find(x=>x.id===id)?.raw;
  if(!raw&&result.partial)throw Error('部分教程源暂不可用');
 }else{
  let data;
  try{data=await get(path(kind,0,id))}catch(error){if(error?.status===404)return null;throw error}
  if(kind==='research'){
   if(data?.experience===null)return null;
   if(typeof data?.experience?.markdown!=='string'||!data.experience.markdown.trim())throw Error('正文响应异常');
   raw={...data.experience,id};
  }else if(kind==='materials'){
   if(data?.id!==id||!data.kit||!Number.isSafeInteger(data.version))throw Error('资料响应异常');
   raw={...data.kit,id,editorial_version:data.version};
  }else{
   if(!Array.isArray(data?.items))throw Error('详情响应异常');
   raw=data.items.find(x=>x&&(kind==='handbook'?x.name:x.id)===id);
   if(raw&&kind==='handbook')raw={...raw,license:raw.license||data.license};
  }
 }
 if(!raw)return null;
 const row=item(kind,raw);if(!row)throw Error('详情响应异常');const e=raw.experience||{},md=kind==='research'?raw.markdown:kind==='benefits'?[raw.summary,raw.conditions,raw.provider?'来源：'+raw.provider:'',raw.expires?'有效期：'+new Date(raw.expires*1000).toISOString().slice(0,10):'有效期未核实'].filter(Boolean).join('\n\n'):raw.markdown||(Array.isArray(raw.sections)?raw.sections.map(x=>'## '+(x.heading||x.label||'')+'\n'+(x.body||x.text||'')).join('\n\n'):'');const content=blocks(md,raw.images||e.images);if(kind==='materials'){if(typeof raw.limitations==='string')content.push({type:'h',text:'使用限制',key:content.length},{type:'text',text:raw.limitations,key:content.length+1});if(Array.isArray(raw.rows)&&raw.rows.every(r=>Array.isArray(r)&&r.length===4&&r.every(x=>typeof x==='string')))content.push({type:'h',text:'行动表格',key:content.length},{type:'table',key:content.length+1,rows:raw.rows.map((r,index)=>({index,cells:r.map((text,key)=>({key,text}))}))})}return {...row,blocks:content,source:typeof raw.url==='string'?raw.url:typeof raw.source==='string'?raw.source:'',sources:Array.isArray(raw.sources)?raw.sources.filter(x=>x&&typeof x.url==='string'&&/^https:\/\//.test(x.url)).map(x=>({url:x.url,name:typeof x.name==='string'?x.name:''})):[],rights:typeof raw.rights==='string'?raw.rights:'',license:typeof raw.license==='string'?raw.license:'',author:typeof raw.author==='string'?raw.author:'',templates:Array.isArray(raw.templates)?raw.templates.filter(t=>t&&typeof t.text==='string').map(t=>({title:String(t.title||t.filename||'模板'),text:t.text})):[],cover:safeImage(raw.cover?.url||e.cover?.url),version:raw.editorial_version||null}}
function filter(items,q){const terms=String(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean);return items.filter(x=>terms.every(t=>(x.title+' '+x.summary+' '+x.tags).toLowerCase().includes(t)))}
function serverSearch(kind){return ['research','handbook','benefits'].includes(kind)}
function researchTitle(title){return title.replace(/^AI副业实操[：:]\s*/,'').trim()||title}
function merge(a,b){const seen=new Set();return [...a,...b].filter(x=>!seen.has(x.key)&&seen.add(x.key))}
function wxGet(path){
 const allowed=typeof path==='string'&&(/^\/api\/(?:opportunities|experience\/public|handbook|learn|benefits)(?:\?[^#\r\n]*)?$/.test(path)||path==='/learn-lessons-v1.json'||path==='/api/customer/catalog'||/^\/api\/materials\/detail\/[a-f0-9-]{36}$/.test(path));
 if(!allowed)return Promise.reject(Error('禁止访问非公开目录'));
 return new Promise((resolve,reject)=>wx.request({url:ORIGIN+path,method:'GET',timeout:12000,header:{Accept:'application/json'},success:r=>{if(r.statusCode===200&&r.data&&typeof r.data==='object')resolve(r.data);else{const e=Error('读取失败');e.status=r.statusCode;reject(e)}},fail:detail=>{const e=Error('读取失败');if(/url not in domain list|合法域名/i.test(String(detail?.errMsg||'')))e.code='request-domain';reject(e)}}))
}
module.exports={ORIGIN,KINDS,labels,valid,normalize,path,list,detail,blocks,safeImage,filter,serverSearch,researchTitle,merge,wxGet};
