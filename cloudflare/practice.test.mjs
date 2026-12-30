import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import worker from './worker.mjs';

test('practice routes are public and maintain same-origin CSP, without credentials',async()=>{
 const env={ASSETS:{fetch:async r=>new Response(await readFile(new URL('./public'+new URL(r.url).pathname,import.meta.url)),{headers:{'Content-Type':'text/html'}})}};
 for(const p of ['/practice','/practice?route=check','/practice?route=poster','/practice?route=invalid','/practice.js','/practice.css']){
  const r=await worker.fetch(new Request('https://aiwaik.cn'+p),env);assert.equal(r.status,200,p);assert.match(r.headers.get('Content-Security-Policy'),/script-src 'self'/);assert.equal(r.headers.get('set-cookie'),null);if(p.includes('?route=check'))assert.match(await r.text(),/canonical" href="https:\/\/aiwaik.cn\/practice\?route=check/);if(p.includes('?route=invalid'))assert.match(await r.text(),/canonical" href="https:\/\/aiwaik.cn\/practice"/);
 }
});
test('practice executes actual JS: edit, copy, save/reload, safe share, invalid input, reset/clear, opt-in',async()=>{
 const script=await readFile(new URL('./public/practice.js',import.meta.url),'utf8');
 const storage=new Map(), sends=[],copies=[],downloads=[];
 function create(query=''){
  let elements={};class Node{constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.value='';this.disabled=false;}append(...nodes){this.children.push(...nodes)}replaceChildren(...nodes){this.children=nodes}setAttribute(k,v){this[k]=v}querySelectorAll(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.querySelectorAll(tag)])}click(){if(this.tag==='a')downloads.push(this.download);else return this.onclick?.()}}
  const $=id=>elements[id]??=new Node('div');
  const ctx={document:{getElementById:$,createElement:tag=>new Node(tag)},URLSearchParams,location:{search:query,origin:'https://aiwaik.cn'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},navigator:{clipboard:{writeText:async v=>copies.push(v)}},confirm:()=>true,URL,Blob,setTimeout:()=>{},fetch:async (path,args)=>{sends.push({path,...args});return {ok:true}}};runInNewContext(script,ctx);return $;
 }
 let $=create();assert.match($('output').textContent,/手工纸艺便签/);const area=()=> $('fields').querySelectorAll('textarea')[0];area().value='匿名自制样品';area().oninput();assert.match($('output').textContent,/匿名自制样品/);await $('copy').onclick();assert.match(copies.at(-1),/匿名自制样品/);$('download').onclick();assert.equal(downloads.at(-1),'waikuai-practice-copy.txt');assert.equal(storage.size,0);$('save').onclick();assert.equal(storage.size,1);$=create();assert.equal(area().value,'匿名自制样品');await $('share').onclick();assert.equal(copies.at(-1),'https://aiwaik.cn/practice?route=copy');
 $('fit-time').value='15';$('fit-skill').value='poster';$('fit-buyer').value='poster';$('fit-budget').value='small';$('fit-recommend').onclick();assert.match($('fit-result').textContent,/活动宣传单/);assert.match($('output').textContent,/原创纸艺体验/);$('log-step').value='sample';$('log-save').onclick();assert.match($('log-list').children[0].textContent,/已修改一份样品/);$=create();assert.match($('log-list').children[0].textContent,/活动宣传单/);assert.equal(sends.length,0);
 $('routes').children[1].onclick();assert.match($('output').textContent,/原创纸艺体验/);$('routes').children[2].onclick();assert.match($('output').textContent,/三页活动介绍/);area().value='';area().oninput();assert.equal($('copy').disabled,true);$('reset').onclick();assert.equal($('copy').disabled,false);assert.equal(sends.length,0);await $('complete').onclick();assert.equal(sends.length,1);assert.deepEqual(JSON.parse(sends[0].body),{event:'completed',consent:true});assert.equal($('complete').disabled,true);$('clear').onclick();assert.equal(storage.size,0);
});
