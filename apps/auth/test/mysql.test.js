'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {mkdtemp,rm,writeFile}=require('node:fs/promises'),{tmpdir}=require('node:os'),{join}=require('node:path'),{randomBytes}=require('node:crypto');
const {connectionConfig,openMySQLStore}=require('../mysql-store'),{openConfiguredStore}=require('../configured-store'),{createApp}=require('../server');
const secret=()=>randomBytes(24).toString('base64url');
test('MySQL configuration requires a nonroot account; TLS validates host; file secret precedes environment',async t=>{
 const tmp=await mkdtemp(join(tmpdir(),'yike-mysql-config-'));t.after(()=>rm(tmp,{recursive:true,force:true}));
 const secretFile=join(tmp,'credential'),token=secret();await writeFile(secretFile,token+'\r\n',{mode:0o600});
 const env={MYSQL_HOST:'db.internal',MYSQL_DATABASE:'yike_auth',MYSQL_USER:'yike_app',MYSQL_PASSWORD_FILE:secretFile,MYSQL_PASSWORD:'unused'};
 const cfg=connectionConfig(env);assert.ok(cfg.password===token);assert.equal(cfg.ssl.verifyIdentity,true);assert.equal(cfg.ssl.rejectUnauthorized,true);
 assert.equal(cfg.multipleStatements,false);assert.throws(()=>connectionConfig({...env,MYSQL_PRIVATE_NETWORK:'1'}));
 assert.equal(connectionConfig({...env,MYSQL_SOCKET_PATH:'/run/mysql/mysql.sock'}).socketPath,'/run/mysql/mysql.sock');
 assert.throws(()=>connectionConfig({...env,MYSQL_USER:'root'}));assert.throws(()=>connectionConfig({...env,MYSQL_PASSWORD_FILE:'relative'}));
 assert.throws(()=>openConfiguredStore({AUTH_DB:'typo'}));assert.throws(()=>connectionConfig({...env,MYSQL_HOST:'203.0.113.2'}));
});
test('async health check fails closed without revealing database diagnostic',async t=>{
 const server=createApp({store:{ready:async()=>{throw Error('unavailable internal detail');}}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const r=await fetch('http://127.0.0.1:'+server.address().port+'/healthz');assert.equal(r.status,503);
 assert.deepEqual(await r.json(),{ok:false,service:'yike-auth'});
});
test('real MySQL: schema, HTTP account lifecycle, concurrent grant cap, isolation & fail closed', {skip:process.env.YIKE_MYSQL_TEST!=='1'},async t=>{
 assert.match(process.env.MYSQL_DATABASE||'',/^yike_test_[a-z0-9_]+$/,'Use only a separately provisioned disposable yike_test_* database');
 const cfg=connectionConfig(process.env);let now=Date.now();const store=openMySQLStore(cfg,{now:()=>now,ttlMs:5000});
 const server=createApp({store,loginLimits:{cap:40}});await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
 let closed=false;t.after(async()=>{await new Promise(r=>server.close(r));if(!closed)await store.close();});
 const base='http://127.0.0.1:'+server.address().port;
 const request=async(path,{token,json,method}={})=>{
  const r=await fetch(base+path,{method:method||(json?'POST':'GET'),headers:{...(token?{authorization:'Bearer '+token}:{}),...(json?{'content-type':'application/json'}:{})},body:json?JSON.stringify(json):undefined});
  return{status:r.status,body:await r.json()};
 };
 assert.equal((await request('/healthz')).status,200);
 const name='qa.'+randomBytes(6).toString('hex'),other=name+'.b',password=secret();
 const account=await store.create(name,password),account2=await store.create(other,password);
 await assert.rejects(store.create(name,password),/已存在/);
 assert.equal((await request('/v1/register',{json:{username:name,password}})).status,404);
 assert.equal((await request('/v1/login',{json:{username:name,password:secret()}})).status,401);
 const auth=await request('/v1/login',{json:{username:name.toUpperCase(),password}});assert.equal(auth.status,200);assert.deepEqual(auth.body.user,account);
 assert.deepEqual((await request('/v1/me',{token:auth.body.token})).body,{user:account,expiresAt:now+5000});
 const independent=openMySQLStore(cfg,{now:()=>now,ttlMs:5000});
 try{assert.deepEqual((await independent.current(auth.body.token)).user,account);}finally{await independent.close();}
 const inspector=await require('mysql2/promise').createConnection(cfg);
 try {
  const [users]=await inspector.execute('SELECT salt,password_hash FROM yike_users WHERE id IN (?,?)',[account.id,account2.id]);
  assert.equal(users.length,2);assert.equal(users[0].salt.length,16);assert.equal(users[0].password_hash.length,32);
  assert.equal(users[0].salt.equals(users[1].salt),false);assert.equal(users[0].password_hash.equals(users[1].password_hash),false);
  const [saved]=await inspector.execute('SELECT token_hash FROM yike_sessions WHERE user_id=?',[account.id]);assert.equal(saved.length,1);
  assert.equal(saved[0].token_hash.length,32);assert.equal(saved[0].token_hash.equals(Buffer.from(auth.body.token,'base64url')),false);
 }finally{await inspector.end();}
 const sessions=await Promise.all(Array.from({length:10},()=>store.login(name,password)));
 const active=await Promise.all(sessions.map(x=>store.current(x.token)));assert.equal(active.filter(Boolean).length,8);
 assert.equal(await store.current(auth.body.token),null);
 const peer=await store.login(other,password);
 await store.manage(name,'disable');assert.equal(await store.login(name,password),null);
 await store.manage(name,'enable');assert.ok((await Promise.all(sessions.map(x=>store.current(x.token)))).every(x=>x===null));
 assert.deepEqual((await store.current(peer.token)).user,account2);
 const fresh=await store.login(name,password);await store.manage(name,'revoke');assert.equal(await store.current(fresh.token),null);
 const a=await store.login(name,password);now+=5001;assert.equal(await store.current(a.token),null);
 const b=await store.login(other,password);assert.equal((await request('/v1/logout',{token:b.token,method:'POST'})).status,200);
 assert.equal((await request('/v1/logout',{token:b.token,method:'POST'})).status,401);
 await store.close();closed=true;
 assert.equal((await request('/healthz')).status,503);
});
