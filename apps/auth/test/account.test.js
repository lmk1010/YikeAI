'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {mkdtemp,rm,readFile}=require('node:fs/promises'),{tmpdir}=require('node:os'),{join}=require('node:path');
const {randomBytes}=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),{spawnSync}=require('node:child_process');
const {openStore}=require('../store'),{createApp,throttle}=require('../server');
async function fixture(t,opts={}){
 const dir=await mkdtemp(join(tmpdir(),'yike-account-')),store=openStore({dir,...opts});
 const server=createApp({store,...opts});await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});
 t.after(async()=>{await new Promise(r=>server.close(r));store.close();await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+server.address().port;
 async function request(path,{json,token,method,headers}={}){
  const res=await fetch(base+path,{method:method||(json?'POST':'GET'),headers:{...(json?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...headers},body:json?JSON.stringify(json):undefined});
  return {status:res.status,body:await res.json(),headers:res.headers};
 }
 return {dir,store,request};
}
const pass=()=>randomBytes(28).toString('base64url');
test('operator-created account, bearer lifecycle, idle expiration, revocation and no self-registration',async t=>{
 let now=Date.now();const {store,request,dir}=await fixture(t,{now:()=>now,ttlMs:300,loginLimits:{cap:40}}),password=pass();
 assert.deepEqual((await request('/healthz')).body,{ok:true,service:'yike-auth'});
 assert.equal((await request('/v1/register',{json:{username:'demo.ops',password}})).status,404);
 assert.equal((await request('/v1/me')).status,401);assert.equal((await request('/v1/me',{token:'invalid'})).status,401);
 const who=await store.create('Demo.Ops',password);assert.equal(who.role,'operator');
 await assert.rejects(()=>store.create('demo.ops',pass()),/账号已存在/);
 await store.create('other.ops',password);
 const db=new DatabaseSync(join(dir,'account.sqlite'),{readOnly:true});
 try{
  const hashes=db.prepare('SELECT hex(salt) AS salt,hex(hash) AS sum FROM users').all();
  assert.notEqual(hashes[0].salt,hashes[1].salt);assert.notEqual(hashes[0].sum,hashes[1].sum);
  async function login(p=password){return request('/v1/login',{json:{username:'DEMO.OPS',password:p}});}
  assert.equal((await login(pass())).body.error.code,'invalid_credentials');
  const a=await login();assert.equal(a.status,200);assert.deepEqual(a.body.user,who);assert.equal(a.body.expiresAt,now+300);assert.equal(a.headers.get('cache-control'),'no-store');
  const {token}=a.body;const me=await request('/v1/me',{token});assert.deepEqual(me.body,{user:who,expiresAt:now+300});
  const rows=db.prepare('SELECT token_hash FROM sessions').all();assert.equal(rows.length,1);assert.notEqual(rows[0].token_hash,token);
  assert.equal((await request('/v1/logout',{token,method:'POST'})).status,200);assert.equal((await request('/v1/me',{token})).status,401);
  const b=(await login()).body;now+=301;assert.equal((await request('/v1/me',{token:b.token})).status,401);
  const c=(await login()).body,d=(await login()).body;store.manage('demo.ops','revoke');
  for(const s of [c,d])assert.equal((await request('/v1/me',{token:s.token})).status,401);
  const e=(await login()).body;store.manage('demo.ops','disable');assert.equal((await login()).status,401);
  store.manage('demo.ops','enable');assert.equal((await login()).status,200);assert.equal((await request('/v1/me',{token:e.token})).status,401);
 }finally{db.close();}
});
test('uses the real peer for throttling, includes Retry-After, bounded per-peer map and global cap',async t=>{
 const {request}=await fixture(t,{loginLimits:{cap:2,globalCap:10}}),json={username:'bad',password:pass()};
 assert.equal((await request('/v1/login',{json,headers:{'X-Forwarded-For':'192.0.2.8'}})).status,401);
 assert.equal((await request('/v1/login',{json,headers:{'X-Forwarded-For':'192.0.2.9'}})).status,401);
 const third=await request('/v1/login',{json,headers:{'X-Forwarded-For':'192.0.2.10'}});assert.equal(third.status,429);assert.ok(Number(third.headers.get('retry-after'))>=1);
 let n=100;const limited=throttle({now:()=>n,period:1000,globalCap:3,cap:3,peers:2});
 assert.equal(limited('a'),0);assert.equal(limited('b'),0);assert.ok(limited('c')>0);assert.ok(limited('b')>0);n+=1000;assert.equal(limited('c'),0);
});
test('CLI rejects piped passwords; SQLite persists and only stores salts/digests',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'yike-auth-reopen-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const secret=pass(),a=openStore({dir});await a.create('service.1',secret);const first=await a.login('service.1',secret);a.close();
 const b=openStore({dir});assert.equal(b.current(first.token).user.username,'service.1');b.close();
 const contents=await readFile(join(dir,'account.sqlite'));assert.equal(contents.includes(Buffer.from(secret)),false);assert.equal(contents.includes(Buffer.from(first.token)),false);
 const cli=spawnSync(process.execPath,[join(__dirname,'../admin.js'),'create','no.tty'],{input:secret,encoding:'utf8',env:{...process.env,AUTH_DATA_DIR:dir}});
 assert.notEqual(cli.status,0);assert.match(cli.stderr,/交互终端/);assert.ok(!cli.stderr.includes(secret));
});

test('verified use rolls over the idle expiry without reviving expired/revoked sessions or passing the absolute limit',async t=>{
 const day=86400000,start=Date.now();let now=start;
 const {store,request}=await fixture(t,{now:()=>now,ttlMs:day}),password=pass();
 await store.create('sliding.fixture',password);
 const login=async()=>(await request('/v1/login',{json:{username:'sliding.fixture',password}})).body;
 const a=await login(),idle=await login();assert.equal(a.expiresAt,start+day);
 for(let i=1;i<=7;i++){
  now=start+i*day-i*1000;
  const r=await request('/v1/me',{token:a.token});assert.equal(r.status,200);
  assert.equal(r.body.expiresAt,Math.min(now+day,start+7*day));
  if(i===2){assert.equal((await request('/v1/me',{token:idle.token})).status,401);assert.equal(store.renew(idle.token),null);}
 }
 now=start+7*day;assert.equal((await request('/v1/me',{token:a.token})).status,401);
 const revoked=await login();store.manage('sliding.fixture','revoke');assert.equal(store.renew(revoked.token),null);
 assert.equal((await request('/v1/me',{token:revoked.token})).status,401);
});
