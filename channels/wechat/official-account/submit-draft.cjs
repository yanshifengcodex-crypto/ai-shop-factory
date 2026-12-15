// Run only by an authorized operator after current official documentation and account permissions are verified.
const fs=require('node:fs/promises'),path=require('node:path');
const {get}=require('./export-draft.cjs'),{submit,config}=require('./draft-transport.cjs');
function ledger(dir){
 const file=key=>path.join(dir,key+'.jsonl');
 return {
  async reserve(key,value){await fs.mkdir(dir,{recursive:true,mode:0o700});await fs.writeFile(file(key),JSON.stringify(value)+'\n',{flag:'wx',mode:0o600})},
  async record(key,value){await fs.appendFile(file(key),JSON.stringify(value)+'\n',{mode:0o600})}
 }
}
async function main(){
 const [manifestFile,dir,confirm]=process.argv.slice(2);
 if(!manifestFile||!dir||confirm!=='--confirm-draft-only')throw Error('usage: node submit-draft.cjs approved-manifest.json private-receipts-dir --confirm-draft-only');
 config(process.env);
 const manifest=JSON.parse(await fs.readFile(manifestFile,'utf8'));
 const result=await submit({get,manifest,env:process.env,receipt:ledger(dir)});
 console.log(result.state,result.id,result.version,result.receipt_key)
}
if(require.main===module)main().catch(()=>{console.error('未确认草稿完成；请检查本地回执与账户权限。禁止自动重试。');process.exitCode=1});
module.exports={ledger};
