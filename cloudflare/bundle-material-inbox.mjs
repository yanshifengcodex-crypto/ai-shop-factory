// Wrangler build step: include exact pending package bytes, not credentials or approved content.
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {validateMaterialInbox} from './material-inbox.mjs';
const dir=new URL('../docs/ops-agent/material-inbox/',import.meta.url);
const filenames=(await readdir(dir)).filter(x=>/^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort().slice(-7);
const packs={};
for(const name of filenames){
 const day=name.slice(0,-5),raw=await readFile(new URL(name,dir),'utf8');
 if(Buffer.byteLength(raw)>65536)throw Error('oversize pending manifest '+day);
 validateMaterialInbox(JSON.parse(raw),day);
 packs[day]=raw;
}
await writeFile(new URL('./material-bundled.mjs',import.meta.url),"// Generated from repository-owned pending manifests. No approval or publication.\n"+'export const BUNDLED_MATERIALS=Object.freeze('+JSON.stringify(packs)+');\n');
console.log('Bundled pending material manifests:',Object.keys(packs).join(', ')||'none');
