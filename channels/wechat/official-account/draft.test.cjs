const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {test}=require('node:test');
const {ORIGIN}=require('../miniprogram/lib/content');
const {build,previewHTML}=require('./export-draft.cjs');
const {prepare,submit}=require('./draft-transport.cjs');
const {ledger}=require('./submit-draft.cjs');

const sha=value=>createHash('sha256').update(value).digest('hex');
const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQyUAAAAASUVORK5CYII=','base64');
const id='opp-official-ci',version=4,asset=sha(bytes);
const mediaPath='/api/experience/image/'+id+'/'+version+'/'+asset;
const image={asset_sha:asset,url:mediaPath,alt:'原图',caption:'图注',credit:'作者',rights:'original',source_url:null};
const article={title:'<外快>',summary:'<摘要>',editorial_version:version,markdown:'# 样稿\n![原图](asset:'+asset+')',cover:image,images:[image]};
const env={WAIKUAI_WX_DRAFT_ENABLED:'1',WAIKUAI_WX_OA_APPID:'wx1234567890abcdef',WAIKUAI_WX_OA_SECRET:'a'.repeat(32)};
function publicGetter(...articles){
 let read=0;
 return async endpoint=>{
  assert.equal(endpoint,'/api/experience/public?id='+id);
  return {experience:articles[Math.min(read++,articles.length-1)]};
 };
}
async function approved(current=article){
 const preview=await build(publicGetter(current),id,current.editorial_version);
 return {...preview.review_manifest,decision:'draft-only',rights_confirmed:true,platform_rules_confirmed:true};
}
function mockProvider(options={}){
 const wechat=[];
 let sends=0;
 async function fetcher(url,request){
  const target=new URL(url);
  assert.equal(request.redirect,'error');
  if(target.origin===ORIGIN){
   assert.equal(target.pathname,mediaPath);
   return new Response(bytes,{headers:{'Content-Type':'image/png'}});
  }
  assert.equal(target.origin,'https://api.weixin.qq.com');
  wechat.push(target.pathname);
  switch(target.pathname){
   case '/cgi-bin/token':return Response.json({access_token:'synthetic-test-token-123'});
   case '/cgi-bin/material/add_material':return Response.json({media_id:'cover_ci'});
   case '/cgi-bin/media/uploadimg':return Response.json({url:'https://mmbiz.qpic.cn/ci-image'});
   case '/cgi-bin/draft/add':{
    sends++;
    if(options.uncertain)throw Error('network timeout');
    const {articles:[draft]}=JSON.parse(request.body);
    assert.match(draft.content,/<img src="https:\/\/mmbiz.qpic.cn\/ci-image"/);
    assert.equal(draft.thumb_media_id,'cover_ci');
    return Response.json({media_id:'draft_ci'});
   }
   default:throw Error('unexpected endpoint '+target.pathname);
  }
 }
 return {fetcher,wechat,sends:()=>sends};
}
async function privateDir(t){
 const dir=await fs.mkdtemp(path.join(tmpdir(),'waikuai-draft-ci-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 return dir;
}
async function rows(dir,key){
 return (await fs.readFile(path.join(dir,key+'.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
}

test('preview has an escaped browser view and a pending, deterministic review manifest',async()=>{
 const first=await build(publicGetter(article),id,version);
 assert.equal(first.review_manifest.decision,'pending');
 assert.equal(first.review_manifest.rights_confirmed,false);
 assert.equal(first.review_manifest.platform_rules_confirmed,false);
 assert.equal(first.review_manifest.review_sha256,first.review_sha256);
 assert.equal(first.html_sha256,sha(first.content));
 assert.equal(first.review_sha256,(await build(publicGetter(article),id,version)).review_sha256);
 assert.equal(first.cover.credit,'作者');
 assert.deepEqual(first.review_manifest.approved_media_sha256,[asset]);
 const html=previewHTML(first);
 assert.match(html,/<h1>&lt;外快&gt;<\/h1>/);
 assert.match(html,/公开版本 4/);
 assert.doesNotMatch(html,/<img\b/);
});

test('review rejects same-version metadata drift and v1 approval before any media request',async()=>{
 const manifest=await approved();
 const fetcher=async()=>assert.fail('rejected approval must not fetch media');
 for(const changed of [{...article,title:'新标题'},{...article,summary:'新摘要'},{...article,cover:{...image,credit:'署名变化'},images:[{...image,credit:'署名变化'}]}]){
  const preview=await build(publicGetter(changed),id,version);
  assert.equal(preview.html_sha256,manifest.html_sha256);
  assert.notEqual(preview.review_sha256,manifest.review_sha256);
  await assert.rejects(prepare(publicGetter(changed),manifest,fetcher),/审核/);
 }
 await assert.rejects(prepare(publicGetter(article),{...manifest,schema_version:1},fetcher),/审核清单/);
});

test('preview rejects missing, mismatched and unsupported references before approval',async()=>{
 const wrongVersion={...image,url:mediaPath.replace('/4/','/3/')};
 const wrongDigest={...image,url:mediaPath.replace(asset,'0'.repeat(64))};
 for(const changed of [
  {...article,cover:null,images:[]},
  {...article,cover:null,images:[wrongVersion]},
  {...article,cover:null,images:[wrongDigest]},
  {...article,markdown:'句内插图 ![原图](asset:'+asset+')'}
 ]){
  await assert.rejects(build(publicGetter(changed),id,version),/图片/);
 }
});

test('preflight needs no provider credentials and rejects a source change during media reads',async()=>{
 const manifest=await approved(),mock=mockProvider();
 const checked=await prepare(publicGetter(article),manifest,mock.fetcher);
 assert.equal(checked.media.size,1);
 await assert.rejects(prepare(publicGetter(article,{...article,summary:'刚变更'}),manifest,mock.fetcher),/审核/);
 assert.deepEqual(mock.wechat,[]);
});

test('late metadata drift is recorded before draft creation and retains the version lock',async t=>{
 const dir=await privateDir(t),manifest=await approved(),mock=mockProvider();
 const args={get:publicGetter(article,article,{...article,title:'刚变更'}),manifest,env,fetcher:mock.fetcher,receipt:ledger(dir)};
 await assert.rejects(submit(args),/保留回执锁/);
 const key=sha(env.WAIKUAI_WX_OA_APPID+':'+id+':'+version);
 const events=await rows(dir,key);
 assert.equal(events.at(-1).phase,'source-recheck');
 assert.ok(events.some(event=>event.state==='image-uploaded'));
 assert.equal(mock.sends(),0);
 const calls=mock.wechat.length;
 await assert.rejects(submit({...args,get:publicGetter(article),receipt:ledger(dir)}),{code:'EEXIST'});
 assert.equal(mock.wechat.length,calls);
});

test('real filesystem ledger permits one concurrent provider flow and blocks changed Markdown at the same version',async t=>{
 const dir=await privateDir(t),manifest=await approved(),mock=mockProvider();
 const args={get:publicGetter(article),manifest,env,fetcher:mock.fetcher};
 const results=await Promise.allSettled([submit({...args,receipt:ledger(dir)}),submit({...args,receipt:ledger(dir)})]);
 assert.deepEqual(results.map(result=>result.status).sort(),['fulfilled','rejected']);
 const {value:created}=results.find(result=>result.status==='fulfilled');
 const events=await rows(dir,created.receipt_key);
 assert.deepEqual(events.map(event=>event.state),['reserved','cover-request-started','cover-uploaded','image-request-started','image-uploaded','draft-request-started','draft-created-not-published']);
 assert.equal(events[0].review_sha256,manifest.review_sha256);
 assert.match(events.at(-2).submitted_html_sha256,/^[a-f0-9]{64}$/);
 assert.equal(events.at(-1).media_id,'draft_ci');
 const changed={...article,markdown:article.markdown+'\n修改正文'};
 const calls=mock.wechat.length;
 await assert.rejects(submit({...args,get:publicGetter(changed),manifest:await approved(changed),receipt:ledger(dir)}),{code:'EEXIST'});
 assert.equal(mock.wechat.length,calls);
 assert.equal(mock.sends(),1);
});

test('legacy lock for an earlier Markdown hash blocks new transport for that account and version',async t=>{
 const dir=await privateDir(t),manifest=await approved(),mock=mockProvider();
 const oldHash=sha('earlier Markdown'),key=sha(env.WAIKUAI_WX_OA_APPID+':'+id+':'+version+':'+oldHash);
 await fs.writeFile(path.join(dir,key+'.jsonl'),JSON.stringify({state:'reserved',id,version,markdown_sha256:oldHash})+'\n');
 const args={get:publicGetter(article),manifest,env,fetcher:mock.fetcher,receipt:ledger(dir)};
 await assert.rejects(submit(args),/已有.*旧回执/);
 assert.deepEqual(mock.wechat,[]);
 await assert.doesNotReject(submit({...args,env:{...env,WAIKUAI_WX_OA_APPID:'wxabcdef1234567890'}}));
 assert.equal(mock.sends(),1);
 assert.deepEqual(await rows(dir,key),[{state:'reserved',id,version,markdown_sha256:oldHash}]);
});

test('uncertain provider result retains the durable phase and prevents a second draft request',async t=>{
 const dir=await privateDir(t),manifest=await approved(),mock=mockProvider({uncertain:true});
 const args={get:publicGetter(article),manifest,env,fetcher:mock.fetcher};
 await assert.rejects(submit({...args,receipt:ledger(dir)}),/保留回执锁/);
 const key=sha(env.WAIKUAI_WX_OA_APPID+':'+id+':'+version);
 const events=await rows(dir,key);
 assert.equal(events.at(-2).state,'draft-request-started');
 assert.equal(events.at(-1).state,'blocked-or-uncertain');
 assert.equal(events.at(-1).phase,'draft');
 assert.equal((await fs.stat(path.join(dir,key+'.jsonl'))).mode&0o777,0o600);
 await assert.rejects(submit({...args,receipt:ledger(dir)}),{code:'EEXIST'});
 assert.equal(mock.sends(),1);
});
