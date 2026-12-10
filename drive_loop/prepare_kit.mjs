// Generate the exact same original ZIP as the production download endpoint.
import {readFileSync,writeFileSync} from 'node:fs';
import {materialArchive} from '../cloudflare/goods.mjs';
const [input,output]=process.argv.slice(2);
const {id,version,kit}=JSON.parse(readFileSync(input,'utf8'));
writeFileSync(output,materialArchive(id,version,kit).zip(),{flag:'wx',mode:0o600});
