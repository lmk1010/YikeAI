'use strict';
// Synthetic accounts and disposable directories only. Stub OS encryption in unit tests only.
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {createAuth}=require('../src/main/account-session');
const {createLoginAccountStore,MAX_ACCOUNTS}=require('../src/main/login-account-store');
const {createSessionVault}=require('../src/main/secure-session-store');
const origin='http://127.0.0.1:4815', origin2='https://accounts.example.test';
const random=()=>crypto.randomBytes(30).toString('base64url');
function mockOS(){
 const key=crypto.randomBytes(32);
 return {isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>'gnome_libsecret',encryptString(s){
  const nonce=crypto.randomBytes(12),enc=crypto.createCipheriv('aes-256-gcm',key,nonce),body=Buffer.concat([enc.update(s),enc.final()]);
  return Buffer.concat([nonce,enc.getAuthTag(),body]);
 },decryptString(buf){const dec=crypto.createDecipheriv('aes-256-gcm',key,buf.subarray(0,12));dec.setAuthTag(buf.subarray(12,28));return Buffer.concat([dec.update(buf.subarray(28)),dec.final()]).toString();}};
}
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-login-qa-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const safe=mockOS(),opts={dir,safeStorage:safe},store=createLoginAccountStore(opts),vault=createSessionVault(opts);
 const values=new Map([['alpha',random()],['bravo',random()]]), calls={login:0,me:0},network={offline:false,mismatch:false,hold:null};
 const tokens=new Map();
 async function request(url,options){
  const p=new URL(url).pathname;
  if(network.offline)throw new Error('fixture offline');
  if(p==='/v1/login'){
   calls.login++;const {username,password}=JSON.parse(options.body),name=username.toLowerCase();
   if(password!==values.get(name))return Response.json({},{status:401});
   if(network.hold)await network.hold;
   const user={username:network.mismatch?'bravo':name,id:'fixture-'+name,role:'operator'};
   const token=random(),record={user,token,expiresAt:Date.now()+3600000};tokens.set(token,record);return Response.json(record);
  }
  const token=options.headers.authorization?.slice(7);
  if(p==='/v1/me'){calls.me++;const r=tokens.get(token);return r?Response.json({user:r.user,expiresAt:r.expiresAt}):Response.json({},{status:401});}
  tokens.delete(token);return Response.json({ok:true});
 }
 const make=(extra={})=>createAuth({rawOrigin:origin,mock:false,vault,loginAccounts:store,request,onUnlock(){},onLock(){},...extra});
 return {dir,safe,store,vault,values,calls,network,make,tokens};
}
test('history is scoped, normalized, one-time migrated and bounded; deleting the hint does not resurrect it',t=>{
 const {store}=fixture(t);a.deepEqual(store.list(origin),[]);
 a.deepEqual(store.migrate(origin,'  ALPHA '),[{username:'alpha',hasSavedPassword:false}]);
 store.upsert(origin,'bravo');a.deepEqual(store.list(origin).map(x=>x.username),['bravo','alpha']);
 store.forget(origin,'ALPHA');store.migrate(origin,'alpha');a.deepEqual(store.list(origin).map(x=>x.username),['bravo']);
 for(let i=0;i<MAX_ACCOUNTS+3;i++)store.upsert(origin,'fixture-'+i);
 a.equal(store.list(origin).length,MAX_ACCOUNTS);a.deepEqual(store.list(origin2),[]);
 a.throws(()=>store.upsert(origin,'../no'));a.throws(()=>store.migrate(origin,'bravo\u0000'));
});
test('saving is opt-in, OS encrypted, not in returned state; bad or cancelled login records nothing',async t=>{
 const {make,store,values,dir,network}=fixture(t),auth=make();
 a.equal(auth.state().canSavePassword,true);a.deepEqual(auth.state().loginAccounts,[]);
 await a.rejects(()=>auth.login({username:'alpha',password:'incorrect',rememberAccount:true,savePassword:true}));
 a.deepEqual(store.list(origin),[]);
 await a.rejects(()=>auth.login({username:'alpha',password:values.get('alpha'),rememberAccount:false,savePassword:true}));
 network.mismatch=true;
 await a.rejects(()=>auth.login({username:'alpha',password:values.get('alpha'),rememberAccount:true,savePassword:true}));
 network.mismatch=false;a.deepEqual(store.list(origin),[]);
 let s=await auth.login({username:'ALPHA',password:values.get('alpha'),rememberAccount:true,savePassword:true});
 a(s.authenticated);a.deepEqual(s.loginAccounts,[]);a(!JSON.stringify(s).includes(values.get('alpha')));
 await a.rejects(async()=>auth.accountHistory('forget-account','alpha'));
 await auth.logout();
 for(const x of [auth.state(),store.list(origin)]){a(!JSON.stringify(x).includes(values.get('alpha')));a(!JSON.stringify(x).includes('sealed'));}
 const base=path.join(dir,'login-accounts-v1'),file=path.join(base,fs.readdirSync(base)[0]),bytes=fs.readFileSync(file);a(!bytes.includes(values.get('alpha')));
 if(process.platform!=='win32'){a.equal(fs.statSync(file).mode&0o777,0o600);a.equal(fs.statSync(base).mode&0o777,0o700);}
 const reopened=make();a.deepEqual(reopened.state().loginAccounts,[{username:'alpha',hasSavedPassword:true}]);a.equal((await reopened.restore()).authenticated,false);
 await reopened.login({username:'bravo',password:values.get('bravo'),rememberAccount:true,savePassword:false});await reopened.logout();
 a.deepEqual(reopened.state().loginAccounts,[{username:'bravo',hasSavedPassword:false},{username:'alpha',hasSavedPassword:true}]);
});
test('reuse requires an explicit new online credential login, not restore after logout/expiry; 401 removes stale passwords only',async t=>{
 const {make,values,calls,network,vault,tokens}=fixture(t);
 const manual={username:'alpha',password:values.get('alpha'),rememberAccount:true,savePassword:true,keepSignedIn:true};
 const saved={username:'alpha',rememberAccount:true,savePassword:true,useSavedPassword:true};
 const a1=make();await a1.login(manual);a1.close();tokens.clear();
 const a2=make();a.equal((await a2.restore()).authenticated,false);a.equal(calls.login,1);a.equal(vault.read(origin),null);
 a.deepEqual(a2.state().loginAccounts,[{username:'alpha',hasSavedPassword:true}]);network.offline=true;
 await a.rejects(()=>a2.login(saved));a.equal(a2.state().authenticated,false);a.equal(a2.state().loginAccounts[0].hasSavedPassword,true);
 network.offline=false;a((await a2.login(saved)).authenticated);a.equal(calls.login,2);await a2.logout();
 values.set('alpha',random());await a.rejects(()=>a2.login(saved),/失效/);a.equal(a2.state().loginAccounts[0].hasSavedPassword,false);
 await a.rejects(()=>a2.login(saved),/未保存/);a.equal(calls.login,3);
 await a2.login({...manual,password:values.get('alpha')});await a2.logout();
 a2.accountHistory('forget-password','alpha');a.equal(a2.state().loginAccounts[0].hasSavedPassword,false);
 await a2.login({...manual,password:values.get('alpha'),rememberAccount:false,savePassword:false});await a2.logout();a.deepEqual(a2.state().loginAccounts,[]);
});
test('encrypted envelope is bound to username, service and profile, not just the same OS account',t=>{
 const {dir,safe,store,values}=fixture(t);store.upsert(origin,'alpha',values.get('alpha'));store.upsert(origin,'bravo',values.get('bravo'));
 const save=(d,f)=>fs.writeFileSync(f,JSON.stringify(d),{mode:0o600});
 const root=path.join(dir,'login-accounts-v1'),f=path.join(root,fs.readdirSync(root)[0]),d=JSON.parse(fs.readFileSync(f));
 const swap=d.rows[0].sealed;d.rows[0].sealed=d.rows[1].sealed;save(d,f);
 a.throws(()=>store.credentialForLogin(origin,'bravo'),/无法读取/);d.rows[0].sealed=swap;save(d,f);
 store.upsert(origin2,'bravo');const f2=path.join(root,fs.readdirSync(root).find(n=>n!==path.basename(f)));
 const other=JSON.parse(fs.readFileSync(f2));other.rows[0].sealed=swap;save(other,f2);
 a.throws(()=>store.credentialForLogin(origin2,'bravo'),/无法读取/);
 const dir2=path.join(dir,'other-profile');const p2=createLoginAccountStore({dir:dir2,safeStorage:safe});
 p2.upsert(origin,'bravo');const b=path.join(dir2,'login-accounts-v1'),fp=path.join(b,fs.readdirSync(b)[0]),d2=JSON.parse(fs.readFileSync(fp));d2.rows[0].sealed=swap;save(d2,fp);
 a.throws(()=>p2.credentialForLogin(origin,'bravo'),/无法读取/);
});
test('unavailable OS keyring / Linux basic_text never saves or uses a password; name-only still works',async t=>{
 const {dir,safe,values,make}=fixture(t);
 for(const prefs of [{platform:'linux',getSelectedStorageBackend:()=>'basic_text'},{platform:'linux',getSelectedStorageBackend:()=>'unknown'},{platform:'win32',isEncryptionAvailable:()=>false}]){
  const off=createLoginAccountStore({dir,safeStorage:{...safe,...prefs},platform:prefs.platform});const auth=make({loginAccounts:off});
  a(!auth.state().canSavePassword);await a.rejects(()=>auth.login({username:'alpha',password:values.get('alpha'),rememberAccount:true,savePassword:true}),/安全存储/);
  await auth.login({username:'alpha',password:values.get('alpha'),rememberAccount:true});await auth.logout();a.deepEqual(auth.state().loginAccounts,[{username:'alpha',hasSavedPassword:false}]);
 }
});
test('demo or invalid transport cannot access or import history, and forget wins any in-flight saved login',async t=>{
 const {make,values,network}=fixture(t);
 const auth=make();await auth.login({username:'alpha',password:values.get('alpha'),rememberAccount:true,savePassword:true});await auth.logout();
 for(const extra of [{mock:true},{rawOrigin:'http://other.example'},{rawOrigin:'https://user:pass@example.test'}]){
  const off=make(extra);a(!off.state().canSavePassword);a.deepEqual(off.state().loginAccounts,[]);a.throws(()=>off.accountHistory('migrate','alpha'));
  await a.rejects(()=>off.login({username:'alpha',rememberAccount:true,savePassword:true,useSavedPassword:true}));
 }
 let done;network.hold=new Promise(r=>done=r);const flight=auth.login({username:'alpha',rememberAccount:true,useSavedPassword:true,savePassword:true});
 auth.accountHistory('forget-account','alpha');done();await a.rejects(()=>flight,/取消/);a(!auth.state().authenticated);a.deepEqual(auth.state().loginAccounts,[]);
});
test('unreadable history does not unlock or erase data or block a manual account login',async t=>{
 const {dir,make,store,values}=fixture(t);store.upsert(origin,'alpha',values.get('alpha'));
 const d=path.join(dir,'login-accounts-v1'),f=path.join(d,fs.readdirSync(d)[0]);const broken='INCOMPLETE';fs.writeFileSync(f,broken);
 const auth=make();a.match(auth.state().historyWarning,/手动/);a.deepEqual(auth.state().loginAccounts,[]);
 const result=await auth.login({username:'bravo',password:values.get('bravo'),rememberAccount:true,savePassword:true});
 a(result.authenticated);a.match(result.preferenceWarning,/未能保存/);a.equal(fs.readFileSync(f,'utf8'),broken);await auth.logout();
});
test('real loopback SQLite identity provider: opt-in survives profile reopen, explicitly logs in again after revocation, disabled user stays locked',async t=>{
 const {createApp}=require('../apps/auth/server'),{openStore}=require('../apps/auth/store');
 const {once}=require('node:events');
 const {dir,safe,values}=fixture(t);
 const db=openStore({dir:path.join(dir,'db')}),username='fixture.operator',password=values.get('alpha');
 await db.create(username,password,'operator');
 const http=createApp({store:db});http.listen(0,'127.0.0.1');await once(http,'listening');const rawOrigin='http://127.0.0.1:'+http.address().port;
 const profile=path.join(dir,'profile'),opts={dir:profile,safeStorage:safe};
 const make=()=>createAuth({rawOrigin,mock:false,vault:createSessionVault(opts),loginAccounts:createLoginAccountStore(opts),onLock(){},onUnlock(){}});
 let c;
 try{
  c=make();await c.login({username,password,rememberAccount:true,savePassword:true,keepSignedIn:true});c.close();c=null;
  db.manage(username,'revoke');
  c=make();const stale=await c.restore();a(!stale.authenticated);a.match(stale.reason,/失效/);
  a.deepEqual(stale.loginAccounts,[{username,hasSavedPassword:true}]);await c.login({username,rememberAccount:true,savePassword:true,useSavedPassword:true});
  a.equal(c.state().user.username,username);await c.logout();c=null;
  db.manage(username,'disable');c=make();await a.rejects(()=>c.login({username,rememberAccount:true,savePassword:true,useSavedPassword:true}),/失效/);
  a(!c.state().authenticated);a.deepEqual(c.state().loginAccounts,[{username,hasSavedPassword:false}]);
 }finally{if(c)await c.logout();await new Promise(r=>{http.close(r);http.closeAllConnections();});db.close();}
});
test('expired keep-login is not a rejected account: preserve its saved password and require explicit reauthentication',async t=>{
 const {make,vault,values,calls}=fixture(t);
 const auth=make();
 await auth.login({username:'alpha',password:values.get('alpha'),rememberAccount:true,savePassword:true,keepSignedIn:true});auth.close();
 const rec=vault.read(origin);rec.expiresAt=Date.now()-50;vault.write(origin,rec);
 const next=make(),s=await next.restore();
 a(!s.authenticated);a.match(s.reason,/上次登录已到期/);a.equal(calls.login,1);
 a.deepEqual(s.loginAccounts,[{username:'alpha',hasSavedPassword:true}]);
 a.equal(vault.read(origin),null);await next.login({username:'alpha',rememberAccount:true,savePassword:true,useSavedPassword:true});
 a.equal(calls.login,2);await next.logout();
});
