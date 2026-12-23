'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {createSessionVault}=require('../src/main/secure-session-store'),{createAuth}=require('../src/main/account-session');
function fixtureSafe(key=crypto.randomBytes(32)){
 return {isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>'gnome_libsecret',encryptString:s=>{const n=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,n),b=Buffer.concat([c.update(s),c.final()]);return Buffer.concat([n,c.getAuthTag(),b]);},decryptString:b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();}};
}
function mock(){const records=new Map(),network={fails:false,loginCount:0,meCount:0,delay:null};const time={v:1700000000000};
 const ok=(r,status=200)=>new Response(JSON.stringify(r),{status,headers:{'content-type':'application/json'}});
 async function request(raw,o){if(network.fails)throw Error('offline');const u=new URL(raw),key=o.headers.authorization?.slice(7),r=records.get(key);
  if(u.pathname==='/v1/login'){let {username}=JSON.parse(o.body);const token=crypto.randomBytes(32).toString('hex'),rec={token,user:{id:username+'-id',username,role:'operator'},expiresAt:time.v+300000};records.set(token,rec);network.loginCount++;return ok(rec);}
  if(u.pathname==='/v1/logout'){if(r)records.delete(key);return ok({ok:true});}
  if(u.pathname==='/v1/me'){network.meCount++;if(network.delay)await network.delay;if(!r||r.expiresAt<=time.v)return ok({},401);return ok({user:r.user,expiresAt:r.expiresAt});}return ok({},404);}
 return {request,network,time,records};}
test('only ciphertext, permissions, origin/profile binding, atomic replacement and OS storage availability',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-vault-'));try{
 const safe=fixtureSafe(),v=createSessionVault({dir,safeStorage:safe}),original={token:'a-short-lived-opaque-token',user:{id:'foo'},expiresAt:1};
 assert(v.available());assert.equal(v.read('https://one.test'),null);v.write('https://one.test',original);assert.deepEqual(v.read('https://one.test'),original);assert.equal(v.read('https://two.test'),null);
 const d=path.join(dir,'remembered-sessions'),f=path.join(d,fs.readdirSync(d)[0]),bytes=fs.readFileSync(f);assert(!bytes.includes(original.token));if(process.platform!=='win32')assert.equal(fs.statSync(f).mode&0o777,0o600);if(process.platform!=='win32')assert.equal(fs.statSync(d).mode&0o777,0o700);// Windows 不保留 POSIX 权限位，文件由用户目录的访问控制保护
 v.write('https://one.test',{...original,token:'substitute'});assert.equal(fs.readdirSync(d).length,1);
 const other=createSessionVault({dir,safeStorage:{...safe,getSelectedStorageBackend:()=>'basic_text'},platform:'linux'});assert.equal(other.available(),false);assert.throws(()=>other.write('https://one.test',original));assert.equal(v.read('https://one.test').token,'substitute');
 const unavailable=createSessionVault({dir,safeStorage:{...safe,isEncryptionAvailable:()=>false},platform:'win32'});assert.equal(unavailable.available(),false);
 v.write('https://two.test',{...original,token:'two'});const name2=fs.readdirSync(d).find(n=>n!==path.basename(f));fs.copyFileSync(f,path.join(d,name2));assert.throws(()=>v.read('https://two.test'));assert.equal(v.read('https://two.test'),null);
 const another=fs.mkdtempSync(path.join(dir,'profile2'));const otherProfile=createSessionVault({dir:another,safeStorage:safe});otherProfile.write('https://one.test',original);const otherDir=path.join(another,'remembered-sessions');fs.copyFileSync(f,path.join(otherDir,fs.readdirSync(otherDir)[0]));assert.throws(()=>otherProfile.read('https://one.test'));v.clear('https://one.test');assert.equal(v.read('https://one.test'),null);
}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('verified restore only; offline fail-closed; signout, revocation, expiry, user and role changes cannot auto-unlock',async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-restore-'));try{
 const safe=fixtureSafe(),vault=createSessionVault({dir,safeStorage:safe}),{request,time,records,network}=mock(),origin='http://127.0.0.1:4815';
 const make=(extra={})=>createAuth({vault,rawOrigin:origin,request,now:()=>time.v,onLock(){},onUnlock(){},...extra});
 const login=(a,keep=true,name='qa')=>a.login({username:name,password:'never-saved',keepSignedIn:keep});
 let a=make();assert.equal((await a.restore()).authenticated,false);
 await login(a,false);a.close();assert.equal(vault.read(origin),null);assert.equal((await make().restore()).authenticated,false);
 a=make();await login(a);const original=vault.read(origin);assert.equal(JSON.stringify(original).includes('never-saved'),false);assert.equal('token' in a.state(),false);a.close();
 a=make({rawOrigin:'http://127.0.0.1:4816'});assert.equal((await a.restore()).authenticated,false);
 a=make();network.fails=true;assert.equal((await a.restore()).authenticated,false);assert.throws(()=>a.assert(a.current));network.fails=false;
 a=make();const restored=await Promise.all([a.restore(),a.restore()]);assert(restored.every(s=>s.authenticated&&!('token' in s)));assert.equal(network.loginCount,2);
 a.logout();assert.equal(vault.read(origin),null);assert.equal((await make().restore()).authenticated,false);
 for(const mode of ['revoke','expire','account','role']){a=make();await login(a);const rr=records.get(vault.read(origin).token);a.close();
  if(mode==='revoke')records.clear();if(mode==='expire')time.v+=301000;if(mode==='role')rr.user.role='admin';if(mode==='account')rr.user.id='other';
  assert.equal((await make().restore()).authenticated,false,mode);assert.equal(vault.read(origin),null,mode);
 }
 a=make();await login(a);records.clear();await assert.rejects(()=>a.verify());assert(!a.current);assert.equal(vault.read(origin),null);
 a=make();await login(a);time.v+=301000;assert.throws(()=>a.assert(a.current));assert.equal(vault.read(origin),null);
 a=make({vault:{...vault,available:()=>false}});await assert.rejects(()=>login(a));assert.equal((await login(a,false)).authenticated,true);a.close();
}finally{fs.rmSync(dir,{recursive:true,force:true});}});
test('in-flight restore loses to sign-out or newer account; expired session does not survive delayed verification',async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-race-'));try{
 const vault=createSessionVault({dir,safeStorage:fixtureSafe()}),{request,time,network}=mock(),origin='http://127.0.0.1:4815',make=()=>createAuth({vault,rawOrigin:origin,request,now:()=>time.v,onLock(){},onUnlock(){}}),login=(a,user)=>a.login({username:user,password:'not persisted',keepSignedIn:true});
 let a=make();await login(a,'first');a.close();let release;network.delay=new Promise(r=>release=r);
 a=make();let started=a.restore();a.logout();release();await started;assert(!a.current);assert.equal(vault.read(origin),null);
 network.delay=null;a=make();await login(a,'first');a.close();a=make();network.delay=new Promise(r=>release=r);started=a.restore();await login(a,'second');release();await started;assert.equal(a.state().user.username,'second');assert.equal(vault.read(origin).user.username,'second');a.close();
 network.delay=new Promise(r=>release=r);a=make();started=a.restore();time.v+=301000;release();await started;assert(!a.current);assert.equal(vault.read(origin),null);
}finally{fs.rmSync(dir,{recursive:true,force:true});}});
