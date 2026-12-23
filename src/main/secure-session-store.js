'use strict';
// Main process only. File contents are always OS-encrypted; there is deliberately no plaintext fallback.
const fs=require('node:fs'),path=require('node:path'),{createHash,randomUUID}=require('node:crypto');
function nativeEncryptionAvailable(safeStorage,platform=process.platform){
 try{if(!['darwin','win32','linux'].includes(platform)||!safeStorage.isEncryptionAvailable())return false;
  return platform!=='linux'||['gnome_libsecret','kwallet','kwallet5','kwallet6'].includes(safeStorage.getSelectedStorageBackend());}catch{return false;}
}
function createSessionVault({dir,safeStorage,platform=process.platform}){
 const profile=path.resolve(dir),base=path.join(profile,'remembered-sessions');
 const available=()=>nativeEncryptionAvailable(safeStorage,platform);
 function addresses(origin){const scope=createHash('sha256').update(JSON.stringify(['yike-session-v1',profile,origin])).digest('hex');return {scope,file:path.join(base,scope+'.sealed')};}
 function ensurePrivateDir(create=false){
  if(create)fs.mkdirSync(base,{recursive:true,mode:0o700});
  let st;try{st=fs.lstatSync(base);}catch(e){if(e.code==='ENOENT')return false;throw Error('系统安全存储目录不可用。');}
  if(!st.isDirectory()||st.isSymbolicLink()||(platform!=='win32'&&process.getuid&&st.uid!==process.getuid()))throw Error('系统安全存储目录不可用。');
  if(platform!=='win32'&&(st.mode&0o077)){if(!create)throw Error('系统安全存储目录权限不正确。');fs.chmodSync(base,0o700);}
  return true;
 }
 function clear(origin){if(!ensurePrivateDir())return;const {file}=addresses(origin);try{fs.unlinkSync(file)}catch(e){if(e.code!=='ENOENT')throw Error('无法清除本机保存的登录状态。');}}
 function read(origin){
  if(!ensurePrivateDir())return null;const {scope,file}=addresses(origin);let st;try{st=fs.lstatSync(file)}catch(e){if(e.code==='ENOENT')return null;throw Error('无法读取本机登录状态。')}
  if(!available())throw Error('系统安全存储不可用，请手动登录。');
  if(!st.isFile()||!st.size||st.size>32768||(platform!=='win32'&&(st.mode&0o077))){clear(origin);throw Error('本机登录状态无效，请重新登录。');}
  let fd;try{fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
   const now=fs.fstatSync(fd);if(!now.isFile()||now.ino!==st.ino||now.dev!==st.dev||now.size!==st.size)throw Error();
   const buffer=Buffer.alloc(st.size);if(fs.readSync(fd,buffer,0,buffer.length,0)!==buffer.length)throw Error();
   const envelope=JSON.parse(safeStorage.decryptString(buffer));
   if(envelope.v!==1||envelope.scope!==scope||!envelope.session)throw Error();return envelope.session;
  }catch{if(fd!==undefined){fs.closeSync(fd);fd=undefined;}clear(origin);throw Error('未能解密本机登录状态，请重新登录。');}finally{if(fd!==undefined)fs.closeSync(fd);}
 }
 function write(origin,record){
  if(!available())throw Error('系统安全存储不可用。');
  const {scope,file}=addresses(origin),tmp=file+'.'+randomUUID();
  try{ensurePrivateDir(true);
   const ciphertext=safeStorage.encryptString(JSON.stringify({v:1,scope,session:record}));
   if(!Buffer.isBuffer(ciphertext)||!ciphertext.length||ciphertext.length>32768)throw Error();
   const fd=fs.openSync(tmp,'wx',0o600);try{fs.writeFileSync(fd,ciphertext);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(tmp,file);
  }catch{throw Error('无法安全保存登录状态。');}finally{try{fs.unlinkSync(tmp)}catch{}}
 }
 return {available,read,write,clear};
}
module.exports={createSessionVault,nativeEncryptionAvailable};
