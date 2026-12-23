'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const MAX=12,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function target(raw) {
 if(!raw||typeof raw.shopId!=='string'||!uuid.test(raw.shopId))return null;
 if(raw.kind==='channel')return {kind:'channel',shopId:raw.shopId};
 if(raw.kind==='chat'&&typeof raw.chatId==='string'&&raw.chatId.startsWith('manual:')&&uuid.test(raw.chatId.slice(7)))return {kind:'chat',shopId:raw.shopId,chatId:raw.chatId};
 return null;
}
const key=r=>JSON.stringify([r.kind,r.shopId,r.chatId||'']);
function createRecentHistory(dir,{lookup,now=Date.now}){
 const file=path.join(dir,'recent.json');
 function read(){
  try{const data=JSON.parse(fs.readFileSync(file,'utf8'));if(data?.version!==1||!Array.isArray(data.rows))throw Error();return data.rows;}
  catch(e){if(e.code==='ENOENT')return [];throw Error('最近记录无法读取，可清空后重新开始。');}
 }
 function write(rows){fs.mkdirSync(dir,{recursive:true,mode:0o700});const tmp=file+'.'+randomUUID();
  try{fs.writeFileSync(tmp,JSON.stringify({version:1,rows}),{mode:0o600});fs.renameSync(tmp,file);}finally{fs.rmSync(tmp,{force:true});}}
 function rowsWithInfo(raw){
  const safe=[],seen=new Set();
  for(const row of raw){const ref=target(row);if(!ref||!Number.isSafeInteger(row.at)||row.at<1||seen.has(key(ref)))continue;seen.add(key(ref));safe.push({...ref,at:row.at});if(safe.length>=MAX)break;}
  if(!safe.length)return [];const resolve=lookup(safe);
  return safe.flatMap(ref=>{const info=resolve(ref);return info?[{ref,info}]:[];});
 }
 function visit(raw){
  const ref=target(raw);if(!ref||!lookup([ref])(ref))throw Error('该渠道或本机会话已不可用。');
  const previous=rowsWithInfo(read()).map(r=>r.ref);
  write([{...ref,at:now()},...previous.filter(r=>key(r)!==key(ref))].slice(0,MAX));return true;
 }
 function list(){return rowsWithInfo(read()).map(({ref,info})=>({...ref,...info}));}
 function forgetShop(shopId){const rows=read();if(rows.some(r=>r?.shopId===shopId))write(rowsWithInfo(rows.filter(r=>r?.shopId!==shopId)).map(x=>x.ref));}
 return{visit,list,forgetShop,clear:()=>{write([]);return true;}};
}
module.exports={createRecentHistory};
