// 按 jobs.json 出图（A6 通道对 Node fetch 返回 JS 质询页，改用 curl）。
// 用法：OMC_IMAGE_API_KEY=… node gen.mjs jobs.json raw/ [id...]
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {execFile} from 'node:child_process';import {join} from 'node:path';
const [jobsFile,out,...only]=process.argv.slice(2),base=process.env.OMC_IMAGE_BASE_URL||'https://a6api.vip/v1',key=process.env.OMC_IMAGE_API_KEY;
if(!key)throw Error('缺 OMC_IMAGE_API_KEY');mkdirSync(out,{recursive:true});
const jobs=JSON.parse(readFileSync(jobsFile,'utf8')).filter(j=>!only.length||only.includes(j.id));
const run=j=>new Promise(res=>{const body=JSON.stringify({model:j.model,prompt:j.prompt,size:j.size,n:1});
 execFile('curl',['-s','-m','300','-H','Authorization: Bearer '+key,'-H','Content-Type: application/json','--data-binary','@-',base+'/images/generations'],{maxBuffer:64<<20},(e,so)=>{
  try{const d=JSON.parse(so).data[0];writeFileSync(join(out,j.id+'.png'),Buffer.from(d.b64_json,'base64'));console.log('✓',j.id);}catch{console.log('✗',j.id,String(so).slice(0,160));}res();}).stdin.end(body);});
await Promise.all(jobs.map(run));
