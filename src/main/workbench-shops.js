'use strict';
// Account-local channel directory used by the passive workbench only. Keep stable IDs
// and the existing shops.json format so archiving never orphans conversations/knowledge.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
function cleanName(value){
 if(typeof value!=='string')throw Error('请输入店铺名称。');
 const n=value.trim();
 if(!n||n.length>80||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(n))throw Error('店铺名称需为 1–80 个字符，不能包含换行或控制符。');
 return n;
}
const keyOf=name=>name.normalize('NFKC').toLowerCase();
function createWorkbenchShops(dir){
 const file=path.join(dir,'shops.json'),bakFile=path.join(dir,'shops.json.bak'),badFile=path.join(dir,'shops.json.bad');
 function parseDoc(target){
  const out=JSON.parse(fs.readFileSync(target,'utf8'));
  if(!out||typeof out!=='object'||!Array.isArray(out.shops))throw Error();
  return out;
 }
 function writeAtomic(target,doc){
  if(!doc||typeof doc!=='object'||!Array.isArray(doc.shops))throw Error('渠道目录格式无效。');
  const raw=JSON.stringify(doc,null,2);
  if(!raw||!raw.trim())throw Error('渠道目录序列化为空。');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const tmp=target+'.'+randomUUID();
  try{
   fs.writeFileSync(tmp,raw,{mode:0o600});
   parseDoc(tmp);
   fs.renameSync(tmp,target);
  }finally{fs.rmSync(tmp,{force:true});}
 }
 function read(){
  try{return parseDoc(file);}
  catch(err){
   try{
    if(fs.existsSync(bakFile)){
     const bak=parseDoc(bakFile);
     if(err.code!=='ENOENT')try{fs.copyFileSync(file,badFile);}catch{}
     writeAtomic(file,bak);
     return bak;
    }
   }catch{}
   if(err.code==='ENOENT')return {shops:[]};
   throw Error('渠道目录无法读取，原文件未改动。');
  }
 }
 const write=doc=>writeAtomic(file,doc);
 function backup(){
  let doc;try{doc=parseDoc(file);}catch{return {ok:false,reason:'invalid_source'};}
  if(doc.shops.length===0){
   try{if(fs.existsSync(bakFile)&&parseDoc(bakFile).shops.length>0)return {ok:false,reason:'refuse_empty_overwrite'};}catch{}
  }
  writeAtomic(bakFile,doc);
  return {ok:true,count:doc.shops.length};
 }
 const active=r=>!r.archivedAt;
 function unique(rows,id,platform,name){
  const clash=rows.find(r=>r.id!==id&&r.platform===platform&&typeof r.name==='string'&&keyOf(r.name.trim())===keyOf(name));
  if(clash)throw Error(clash.archivedAt?'「已移除渠道」中有同平台同名店铺，请恢复或换个名称。':'此平台已有同名店铺，请换个名称。');
 }
 function pickUniqueName(rows,id,platform,base,suffix=''){
  const taken=new Set(rows.filter(r=>r.id!==id&&r.platform===platform&&typeof r.name==='string').map(r=>keyOf(r.name.trim())));
  if(!taken.has(keyOf(base)))return base;
  if(suffix){
   const s=cleanName((base+' ('+suffix+')').slice(0,80));
   if(!taken.has(keyOf(s)))return s;
  }
  for(let n=2;n<=200;n++){
   const c=cleanName((base.slice(0,72)+' '+n).slice(0,80));
   if(!taken.has(keyOf(c)))return c;
  }
  throw Error('此平台同名店铺过多，请手动修改店铺名称。');
 }
 function list(){return read().shops.filter(active).sort((a,b)=>(b.pinned===true)-(a.pinned===true));}
 function archived(){return read().shops.filter(r=>!active(r)).sort((a,b)=>b.archivedAt-a.archivedAt);}
 function add({platform,name,defaultLabel,needsOnboarding}={}){
  const doc=read();
  const isBlank=name==null||(typeof name==='string'&&!name.trim());
  if(isBlank&&typeof defaultLabel==='string'&&defaultLabel.trim()){
   const base=cleanName(defaultLabel),picked=pickUniqueName(doc.shops,null,platform,base);
   const shop={id:randomUUID(),platform,name:picked,autoName:true,createdAt:Date.now(),...(needsOnboarding===true?{needsOnboarding:true}:{})};
   doc.shops.push(shop);write(doc);return shop;
  }
  const clean=cleanName(name);unique(doc.shops,null,platform,clean);
  const shop={id:randomUUID(),platform,name:clean,createdAt:Date.now(),...(needsOnboarding===true?{needsOnboarding:true}:{})};
  doc.shops.push(shop);write(doc);return shop;
 }
 function bindIdentity(id,{platformShopId,shopName}={}){
  const doc=read(),shop=doc.shops.find(r=>r.id===id&&active(r));
  if(!shop)return {ok:false,reason:'not_found'};
  const pid=String(platformShopId||'').trim().slice(0,80);
  const realName=typeof shopName==='string'?shopName.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu,'').trim().slice(0,80):'';
  if(pid){
   const dup=doc.shops.find(r=>r.id!==id&&active(r)&&r.platform===shop.platform&&r.platformShopId===pid);
   if(dup)return {ok:true,duplicate:true,existing:{...dup},shop:{...shop}};
  }
  let changed=false,renamed=false;
  if(pid&&shop.platformShopId!==pid){shop.platformShopId=pid;changed=true;}
  if(realName&&shop.platformShopName!==realName){shop.platformShopName=realName;changed=true;}
  if(shop.autoName===true&&realName){
   const nextName=pickUniqueName(doc.shops,id,shop.platform,realName,pid?pid.slice(-4):shop.id.slice(0,4));
   if(shop.name!==nextName){shop.name=nextName;changed=true;}
   delete shop.autoName;renamed=true;changed=true;
  }
  if(changed)write(doc);
  return {ok:true,duplicate:false,changed,renamed,shop:{...shop}};
 }
 function change(id,op,value){
  const doc=read(),shop=doc.shops.find(r=>r.id===id);if(!shop)throw Error('渠道不存在，请刷新后重试。');
  if(op==='restore'){if(!active(shop)){unique(doc.shops,id,shop.platform,shop.name);delete shop.archivedAt;}}
  else if(!active(shop))throw Error('此渠道已移除，请先恢复。');
  else if(op==='rename'){const name=cleanName(value);if(name!==shop.name)unique(doc.shops,id,shop.platform,name);shop.name=name;delete shop.autoName;}
  else if(op==='pin'){if(typeof value!=='boolean')throw Error('置顶状态无效。');shop.pinned=value;}
  else if(op==='archive'){shop.archivedAt=Date.now();}
  else if(op==='onboarding-done'){delete shop.needsOnboarding;shop.onboardedAt=Date.now();}
  else throw Error('不支持的渠道操作。');
  write(doc);return shop;
 }
 function syncBackupAfterPurge(doc){
  if(fs.existsSync(bakFile)&&doc.shops.length>0){try{writeAtomic(bakFile,doc);}catch{}}
 }
 function purge(id){
  const doc=read(),idx=doc.shops.findIndex(r=>r.id===id);
  if(idx<0)throw Error('渠道不存在，请刷新后重试。');
  const shop=doc.shops[idx];
  if(active(shop))throw Error('请先移除店铺，再彻底移除。');
  doc.shops.splice(idx,1);
  write(doc);syncBackupAfterPurge(doc);
  return {ok:true,id:shop.id,name:shop.name,platform:shop.platform};
 }
 function purgeArchived(){
  const doc=read(),removed=doc.shops.filter(r=>!active(r));
  if(!removed.length)return {ok:true,count:0,ids:[]};
  doc.shops=doc.shops.filter(active);
  write(doc);syncBackupAfterPurge(doc);
  return {ok:true,count:removed.length,ids:removed.map(r=>r.id)};
 }
 function backupInfo(){
  const hasBak=fs.existsSync(bakFile),hasBad=fs.existsSync(badFile);
  let bakCount=0,bakUpdatedAt=null;
  if(hasBak){
   try{bakCount=parseDoc(bakFile).shops.length;}catch{}
   try{bakUpdatedAt=Math.round(fs.statSync(bakFile).mtimeMs);}catch{}
  }
  return {hasBak,hasBad,bakCount,bakUpdatedAt};
 }
 function cleanBackup(){
  const removedBak=fs.existsSync(bakFile),removedBad=fs.existsSync(badFile);
  if(removedBak)fs.rmSync(bakFile,{force:true});
  if(removedBad)fs.rmSync(badFile,{force:true});
  return {ok:true,removedBak,removedBad};
 }
 return {list,archived,hasAny:()=>read().shops.length>0,get:id=>read().shops.find(r=>r.id===id&&active(r))||null,add,bindIdentity,change,backup,purge,purgeArchived,backupInfo,cleanBackup};
}
module.exports={createWorkbenchShops,cleanName};
