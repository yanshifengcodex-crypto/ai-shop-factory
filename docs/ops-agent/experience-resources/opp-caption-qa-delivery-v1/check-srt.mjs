import fs from 'node:fs';
function checkSrt(input, durationMs){
 if(typeof input!=="string"||input.length>262144||!Number.isSafeInteger(durationMs)||durationMs<=0)throw Error("Invalid input");
 const blocks=input.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").trim().split(/\n[ \t]*\n/);
 const findings=[];let previousEnd=0,count=0;
 function ms(s){const m=/^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(s);if(!m)throw Error("Timestamp");return (+m[1]*3600+ +m[2]*60+ +m[3])*1000+ +m[4]}
 if(!input.trim())return {cue_count:0,findings:[{cue:0,rule:"empty-file"}],passed:false};
 for(const block of blocks){
  count++;const lines=block.split("\n");
  if(!/^\d+$/.test(lines[0])||Number(lines[0])!==count){findings.push({cue:count,rule:"sequence"});}
  const m=/^(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})$/.exec(lines[1]||"");
  if(!m){findings.push({cue:count,rule:"invalid-timing"});continue}
  let a,b;try{a=ms(m[1]);b=ms(m[2])}catch{findings.push({cue:count,rule:"invalid-timing"});continue}
  if(!lines.slice(2).join("\n").trim())findings.push({cue:count,rule:"empty-text"});
  if(b<=a){findings.push({cue:count,rule:"reversed-or-zero"});continue}
  if(a<previousEnd)findings.push({cue:count,rule:"overlap"});
  if(b>durationMs)findings.push({cue:count,rule:"out-of-range"});
  previousEnd=Math.max(previousEnd,b);
 }
 return {cue_count:count,findings,passed:findings.length===0};
}
const [path,duration]=process.argv.slice(2);try{const r=checkSrt(fs.readFileSync(path,'utf8'),Number(duration));console.log(JSON.stringify(r,null,2));process.exitCode=r.passed?0:1}catch(e){console.error('Input error');process.exitCode=2}
