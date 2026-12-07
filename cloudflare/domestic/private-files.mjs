// Local private files, same content-addressed interface as R2. No public static path.
import {mkdir,writeFile,rename,stat,readFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
export async function privateFiles(dir){
 const root=resolve(dir);await mkdir(root,{recursive:true,mode:0o700});
 const path=key=>{if(!/^review\/[a-f0-9]{64}\.pdf$/.test(key))throw Error('invalid key');return resolve(root,key.slice(7))};
 return {
  async put(key,bytes){const target=path(key),tmp=target+'.'+crypto.randomUUID()+'.tmp';try{await writeFile(tmp,bytes,{mode:0o600,flag:'wx'});await rename(tmp,target)}finally{await rm(tmp,{force:true})}},
  async head(key){try{return {size:(await stat(path(key))).size}}catch(e){if(e.code==='ENOENT')return null;throw e}},
  async get(key){try{const bytes=await readFile(path(key));return {size:bytes.length,body:bytes}}catch(e){if(e.code==='ENOENT')return null;throw e}}
 };
}
