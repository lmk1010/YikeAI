'use strict';
// Only opt-in, bounded account hints are public to this machine's login window.
// This module is main-only: the renderer cannot retrieve an encrypted or decrypted password.
const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomUUID} = require('node:crypto');
const {nativeEncryptionAvailable} = require('./secure-session-store');
const MAX_ACCOUNTS = 8;
const validName = s => typeof s === 'string' && /^[a-z0-9][a-z0-9._-]{2,47}$/.test(s);
function normalize(value) {
 const name=typeof value==='string'?value.trim().toLowerCase():'';
 if(!validName(name))throw Error('账号格式不正确。');
 return name;
}
function createLoginAccountStore({dir,safeStorage,platform=process.platform}){
 const profile=path.resolve(dir), base=path.join(profile,'login-accounts-v1');
 const available=()=>nativeEncryptionAvailable(safeStorage,platform);
 const invalid=()=>Error('本机账号历史暂不可读。原文件已保留。');
 function scope(origin){
  return createHash('sha256').update(JSON.stringify(['yike-login-accounts-v1',profile,origin])).digest('hex');
 }
 function privateMode(st){return platform==='win32'||!process.getuid||(st.uid===process.getuid()&&(st.mode&0o077)===0);}
 function checkBase(make){
  if(make)fs.mkdirSync(base,{recursive:true,mode:0o700});
  let st;try{st=fs.lstatSync(base);}catch(e){if(!make&&e.code==='ENOENT')return false;throw invalid();}
  if(!st.isDirectory()||st.isSymbolicLink()||!privateMode(st))throw invalid();
  return true;
 }
 function file(origin){return path.join(base,scope(origin)+'.json');}
 function read(origin){
  const empty={imported:false,rows:[]};if(!checkBase(false))return empty;
  let fd;try{fd=fs.openSync(file(origin),fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));}catch(e){if(e.code==='ENOENT')return empty;throw invalid();}
  try{
   const st=fs.fstatSync(fd);
   if(!st.isFile()||st.nlink!==1||!privateMode(st)||st.size<=0||st.size>65536)throw invalid();
   const b=Buffer.alloc(st.size);
   if(fs.readSync(fd,b,0,b.length,0)!==b.length)throw invalid();
   const d=JSON.parse(b.toString('utf8'));
   if(!d||d.v!==1||d.scope!==scope(origin)||typeof d.imported!=='boolean'||!Array.isArray(d.rows)||d.rows.length>MAX_ACCOUNTS)throw invalid();
   const seen=new Set(),rows=[];
   for(const r of d.rows){
    if(!r||!validName(r.username)||seen.has(r.username))throw invalid();
    if(r.sealed!==null&&(typeof r.sealed!=='string'||r.sealed.length>6500||!r.sealed.length||!/^[a-zA-Z0-9+/]+={0,2}$/.test(r.sealed)))throw invalid();
    seen.add(r.username);rows.push({username:r.username,sealed:r.sealed});
   }
   return {imported:d.imported,rows};
  }catch{throw invalid();}finally{fs.closeSync(fd);}
 }
 function write(origin,d){
  const dest=file(origin),tmp=dest+'.'+randomUUID()+'.tmp';
  try{
   checkBase(true);
   const text=JSON.stringify({v:1,scope:scope(origin),imported:d.imported,rows:d.rows});
   if(Buffer.byteLength(text)>65536)throw invalid();
   const fd=fs.openSync(tmp,'wx',0o600);
   try{fs.writeFileSync(fd,text);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(tmp,dest);
  }catch{throw Error('无法保存本机账号偏好，请检查磁盘空间或权限。');}finally{try{fs.unlinkSync(tmp);}catch{}}
 }
 const visible=rows=>rows.map(({username,sealed})=>({username,hasSavedPassword:!!sealed}));
 function list(origin){return visible(read(origin).rows);}
 function migrate(origin,raw){
  const username=normalize(raw),d=read(origin);
  if(!d.imported){
   // Never grant a credential to, displace, or reorder a newer account with an old preference.
   if(d.rows.length<MAX_ACCOUNTS&&!d.rows.some(r=>r.username===username))d.rows.push({username,sealed:null});
   d.imported=true;write(origin,d);
  }
  return visible(d.rows);
 }
 function forget(origin,raw,passwordOnly=false){
  const username=normalize(raw),d=read(origin),i=d.rows.findIndex(r=>r.username===username);
  if(i>=0){if(passwordOnly)d.rows[i].sealed=null;else d.rows.splice(i,1);write(origin,d);}
  return visible(d.rows);
 }
 function upsert(origin,raw,password=null){
  const username=normalize(raw),d=read(origin);
  let sealed=null;
  if(password!==null){
   if(!available())throw Error('系统安全存储不可用，不能记住密码。');
   if(typeof password!=='string'||!password||password.length>128)throw Error('密码格式不正确。');
   let bytes;try{
    bytes=safeStorage.encryptString(JSON.stringify({v:1,scope:scope(origin),username,password}));
    if(!Buffer.isBuffer(bytes)||bytes.length===0||bytes.length>4800)throw Error();
    sealed=bytes.toString('base64');
   }catch{throw Error('无法使用系统安全存储记住密码。');}finally{if(Buffer.isBuffer(bytes))bytes.fill(0);}
  }
  d.rows=[{username,sealed},...d.rows.filter(r=>r.username!==username)].slice(0,MAX_ACCOUNTS);
  write(origin,d);
 }
 // Private primitive; never exposed on an IPC/preload method. Called only by explicit sign-in.
 function credentialForLogin(origin,raw){
  const username=normalize(raw),row=read(origin).rows.find(r=>r.username===username);
  if(!row?.sealed)throw Error('此账号未保存密码，请手动输入。');
  if(!available())throw Error('系统安全存储不可用，请手动输入密码。');
  const bytes=Buffer.from(row.sealed,'base64');
  try{const box=JSON.parse(safeStorage.decryptString(bytes));
   if(box?.v!==1||box.scope!==scope(origin)||box.username!==username||typeof box.password!=='string'||!box.password||box.password.length>128)throw Error();
   return box.password;
  }catch{throw Error('无法读取已保存的密码，请手动输入。');}finally{bytes.fill(0);}
 }
 return {available,list,migrate,forget,upsert,credentialForLogin};
}
module.exports={createLoginAccountStore,MAX_ACCOUNTS,normalize};
