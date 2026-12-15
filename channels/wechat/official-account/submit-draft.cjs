// Run submit mode only after checking current official documentation and account permissions.
const fs=require('node:fs/promises');
const {O_APPEND,O_WRONLY}=require('node:fs').constants;
const path=require('node:path');
const {get}=require('./export-draft.cjs');
const {submit,config,prepare}=require('./draft-transport.cjs');
const RECEIPT=/^[a-f0-9]{64}\.jsonl$/;

async function firstRow(file){
 const handle=await fs.open(file,'r');
 try{
  const buffer=Buffer.alloc(4096);
  const {bytesRead}=await handle.read(buffer,0,buffer.length,0);
  const end=buffer.subarray(0,bytesRead).indexOf(10);
  if(end<0)return null;
  try{return JSON.parse(buffer.toString('utf8',0,end))}catch{return null}
 }finally{await handle.close()}
}
function ledger(dir){
 const file=key=>path.join(dir,key+'.jsonl');
 return {
  async reserve(key,value,legacyKey){
   await fs.mkdir(dir,{recursive:true,mode:0o700});
   if(legacyKey){
    const entries=await fs.readdir(dir,{withFileTypes:true});
    for(const entry of entries){
     if(!entry.isFile()||!RECEIPT.test(entry.name))continue;
     const old=await firstRow(path.join(dir,entry.name));
     if(entry.name===legacyKey(value.markdown_sha256)+'.jsonl'||
        old?.id===value.id&&old.version===value.version&&typeof old.markdown_sha256==='string'&&entry.name===legacyKey(old.markdown_sha256)+'.jsonl'){
      throw Error('当前账号已有该文章版本的旧回执');
     }
    }
   }
   const handle=await fs.open(file(key),'wx',0o600);
   try{
    await handle.writeFile(JSON.stringify(value)+'\n');
    await handle.sync();
   }finally{await handle.close()}
   const directory=await fs.open(dir,'r');
   try{await directory.sync()}finally{await directory.close()}
  },
  async record(key,value){
   const handle=await fs.open(file(key),O_WRONLY|O_APPEND);
   try{
    await handle.writeFile(JSON.stringify(value)+'\n');
    await handle.sync();
   }finally{await handle.close()}
  }
 };
}
async function main(){
 const [manifestFile,dir,confirm,...extra]=process.argv.slice(2);
 const checkOnly=dir==='--check-only'&&confirm===undefined;
 if(!manifestFile||!dir||extra.length||!checkOnly&&confirm!=='--confirm-draft-only')throw Error('usage: node submit-draft.cjs approved-manifest.json --check-only | private-receipts-dir --confirm-draft-only');
 if(!checkOnly)config(process.env);
 const manifest=JSON.parse(await fs.readFile(manifestFile,'utf8'));
 if(checkOnly){
  const {preview,media}=await prepare(get,manifest);
  console.log('public-version-and-media-verified',preview.id,preview.version,media.size,preview.review_sha256);
  return;
 }
 const result=await submit({get,manifest,env:process.env,receipt:ledger(dir)});
 console.log(result.state,result.id,result.version,result.receipt_key);
}
if(require.main===module)main().catch(()=>{
 console.error('草稿操作未完成。请核对预览、审核清单和本地回执；传输失败时先核对草稿箱。');
 process.exitCode=1;
});
module.exports={ledger};
