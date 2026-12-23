'use strict';
// 内网管理接口（/internal/admin/*）与用户自助改密（/v1/password），SQLite 存储，真实回环 HTTP。
const {test}=require('node:test'),assert=require('node:assert/strict');
const {mkdtemp,rm}=require('node:fs/promises'),{tmpdir}=require('node:os'),{join}=require('node:path'),{randomBytes}=require('node:crypto');
const {openStore}=require('../store'),{createApp,createInternalApp}=require('../server');

const INTERNAL=randomBytes(32).toString('hex');
const pass=()=>randomBytes(18).toString('base64url');
const listen=s=>new Promise((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});

async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'yike-auth-admin-')),store=openStore({dir});
 const pub=createApp({store,loginLimits:{cap:100,globalCap:1000}}),internal=createInternalApp({store,token:INTERNAL});
 const pubBase=await listen(pub),intBase=await listen(internal);
 t.after(async()=>{await new Promise(r=>pub.close(r));await new Promise(r=>internal.close(r));store.close();await rm(dir,{recursive:true,force:true});});
 const req=base=>async(path,{json,token,method,headers}={})=>{
  const r=await fetch(base+path,{method:method||(json?'POST':'GET'),headers:{...(json?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{}),...headers},body:json?JSON.stringify(json):undefined});
  return {status:r.status,body:await r.json()};
 };
 const api=req(pubBase),raw=req(intBase);
 const admin=(path,opts={})=>raw(path,{...opts,headers:{'x-yike-internal-token':INTERNAL,...opts.headers}});
 return {store,api,raw,admin};
}

test('内网接口：缺少/错误密钥、带代理头一律 403；内网路由不在公网监听器上',async t=>{
 const {api,raw,admin}=await fixture(t);
 assert.equal((await raw('/internal/admin/users')).status,403);
 assert.equal((await raw('/internal/admin/users',{headers:{'x-yike-internal-token':'x'.repeat(64)}})).status,403);
 assert.equal((await raw('/internal/admin/users',{headers:{'x-yike-internal-token':INTERNAL+'0'}})).status,403);
 const proxied=await admin('/internal/admin/users',{headers:{'x-forwarded-for':'203.0.113.9'}});
 assert.equal(proxied.status,403);assert.equal(proxied.body.error.code,'forbidden');
 assert.equal((await admin('/internal/admin/users',{headers:{'x-forwarded-proto':'https'}})).status,403);
 // 写操作同样被拒绝，且不会落库
 assert.equal((await raw('/internal/admin/users',{json:{username:'evil.01',password:pass()},headers:{'x-yike-internal-token':'bad'}})).status,403);
 assert.deepEqual((await admin('/internal/admin/users')).body,{users:[]});
 // 公网监听器上根本不存在内网路由
 assert.equal((await api('/internal/admin/users',{headers:{'x-yike-internal-token':INTERNAL}})).status,404);
 assert.throws(()=>createInternalApp({store:{},token:'short'}));
});

test('内网接口：建号、列表、停用/启用/强制下线、重置密码撤销全部会话',async t=>{
 const {api,admin}=await fixture(t);
 const p1=pass();
 const created=await admin('/internal/admin/users',{json:{username:'Shop.Ops',password:p1,role:'operator'}});
 assert.equal(created.status,201);assert.equal(created.body.user.username,'shop.ops');assert.equal(created.body.user.role,'operator');
 assert.equal((await admin('/internal/admin/users',{json:{username:'shop.ops',password:pass()}})).status,409);
 assert.equal((await admin('/internal/admin/users',{json:{username:'ab',password:pass()}})).status,400);
 assert.equal((await admin('/internal/admin/users',{json:{username:'okname',password:'short'}})).status,400);
 assert.equal((await admin('/internal/admin/users',{json:{username:'okname',password:pass(),role:'root'}})).status,400);
 const before=Date.now();
 const s1=(await api('/v1/login',{json:{username:'shop.ops',password:p1}})).body,s2=(await api('/v1/login',{json:{username:'shop.ops',password:p1}})).body;
 let list=(await admin('/internal/admin/users')).body.users;
 assert.equal(list.length,1);
 const u=list[0];
 assert.deepEqual(Object.keys(u).sort(),['activeSessions','createdAt','enabled','id','lastLoginAt','role','username']);
 assert.equal(u.enabled,true);assert.equal(u.activeSessions,2);assert.ok(u.createdAt<=before);assert.ok(u.lastLoginAt>=before);
 assert.ok(!JSON.stringify(list).includes(p1));
 // 强制下线
 assert.equal((await admin('/internal/admin/users/shop.ops/revoke',{method:'POST'})).status,200);
 assert.equal((await api('/v1/me',{token:s1.token})).status,401);assert.equal((await api('/v1/me',{token:s2.token})).status,401);
 // 停用 → 不能登录；启用 → 可登录
 assert.equal((await admin('/internal/admin/users/shop.ops/disable',{method:'POST'})).status,200);
 assert.equal((await api('/v1/login',{json:{username:'shop.ops',password:p1}})).status,401);
 assert.equal((await admin('/internal/admin/users')).body.users[0].enabled,false);
 assert.equal((await admin('/internal/admin/users/shop.ops/enable',{method:'POST'})).status,200);
 const s3=(await api('/v1/login',{json:{username:'shop.ops',password:p1}})).body;assert.ok(s3.token);
 // 重置密码：旧会话全部失效、旧密码不能再登录、新密码可登录
 const p2=pass();
 assert.equal((await admin('/internal/admin/users/shop.ops/password',{json:{password:'short'}})).status,400);
 assert.equal((await admin('/internal/admin/users/shop.ops/password',{json:{password:p2}})).status,200);
 assert.equal((await api('/v1/me',{token:s3.token})).status,401);
 assert.equal((await api('/v1/login',{json:{username:'shop.ops',password:p1}})).status,401);
 assert.equal((await api('/v1/login',{json:{username:'shop.ops',password:p2}})).status,200);
 // 不存在的账号
 assert.equal((await admin('/internal/admin/users/nobody.x/disable',{method:'POST'})).status,404);
 assert.equal((await admin('/internal/admin/users/nobody.x/password',{json:{password:pass()}})).status,404);
 assert.equal((await admin('/internal/admin/users/shop.ops/delete',{method:'POST'})).status,404);
});

test('/v1/password：校验旧密码，成功后只保留当前会话',async t=>{
 const {api,store}=await fixture(t);
 const p1=pass(),p2=pass();await store.create('self.ops',p1);
 const a=(await api('/v1/login',{json:{username:'self.ops',password:p1}})).body.token,b=(await api('/v1/login',{json:{username:'self.ops',password:p1}})).body.token;
 assert.equal((await api('/v1/password',{json:{oldPassword:p1,newPassword:p2}})).status,401);
 assert.equal((await api('/v1/password',{token:'x'.repeat(43),json:{oldPassword:p1,newPassword:p2}})).status,401);
 const wrong=await api('/v1/password',{token:a,json:{oldPassword:pass(),newPassword:p2}});
 assert.equal(wrong.status,403);assert.equal(wrong.body.error.code,'wrong_password');
 assert.equal((await api('/v1/password',{token:a,json:{oldPassword:p1,newPassword:'short'}})).status,400);
 assert.equal((await api('/v1/password',{token:a,json:{oldPassword:p1,newPassword:p1}})).status,400);
 // 失败尝试不撤销任何会话
 assert.equal((await api('/v1/me',{token:b})).status,200);
 const ok=await api('/v1/password',{token:a,json:{oldPassword:p1,newPassword:p2}});
 assert.equal(ok.status,200);assert.deepEqual(ok.body,{ok:true});
 assert.equal((await api('/v1/me',{token:a})).status,200,'当前会话保留');
 assert.equal((await api('/v1/me',{token:b})).status,401,'其他会话撤销');
 assert.equal((await api('/v1/login',{json:{username:'self.ops',password:p1}})).status,401);
 assert.equal((await api('/v1/login',{json:{username:'self.ops',password:p2}})).status,200);
});
