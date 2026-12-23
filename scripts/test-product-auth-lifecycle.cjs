'use strict';
// Product contract, not a live service check. Stub account records only; the one local HTTP
// endpoint is an ephemeral loopback server. Does not read profiles, tokens or any credentials.
const {test}=require('node:test');
const a=require('node:assert/strict');
const {once}=require('node:events');
const {createApp}=require('../apps/auth/server.js');
const {createAuth}=require('../src/main/account-session.js');
const {randomBytes}=require('node:crypto');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function latch(){let release;return {wait:new Promise(r=>{release=r}),done:()=>release()};}
test('HTTP sign-out acknowledges a normal async store only after it finishes',async()=>{
 const entered=latch(),settle=latch();
 const server=createApp({store:{current:async()=>({user:{id:'fixture'}}),logout:async()=>{entered.done();await settle.wait;return true;}}});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  let returned=false;
  const call=fetch('http://127.0.0.1:'+server.address().port+'/v1/logout',{
   method:'POST',headers:{authorization:'Bearer '+randomBytes(32).toString('base64url')}
  }).then(r=>{returned=true;return r;});
  await entered.wait;await sleep(40);const early=returned;settle.done();
  const status=(await call).status;
  a.deepEqual({early,status},{early:false,status:200},'UI cannot receive success before commit');
 }finally{settle.done();await new Promise(r=>{server.close(r);server.closeAllConnections();});}
});
test('an offline kept session locks immediately and may resume only after online verification',async()=>{
 const identity={id:'fixture',username:'fixture',role:'operator'};
 const record={user:identity,token:randomBytes(32).toString('base64url'),expiresAt:Date.now()+3600e3};
 let stored=null,online=true,verified=0;
 const vault={available:()=>true,write:(_o,s)=>{stored=s},read:()=>stored,clear:()=>{stored=null}};
 const make=()=>createAuth({rawOrigin:'http://127.0.0.1:4815',mock:false,vault,onUnlock(){},onLock(){},
  request:async input=>{if(!online)throw Error('simulated offline');const p=new URL(input).pathname;
   if(p==='/v1/me')verified++;return Response.json(p==='/v1/me'?{user:identity,expiresAt:record.expiresAt}:record);}});
 const desktop=make();try{
  await desktop.login({username:'fixture',password:'synthetic-only',keepSignedIn:true});online=false;
  await a.rejects(()=>desktop.verify());a.equal(desktop.state().authenticated,false,'never unlock offline');
  const start=make();try{
   a.equal((await start.restore()).authenticated,false);online=true;
   const restarted=make();try{
    const s=await restarted.restore();a.equal(s.authenticated,true,'still-valid saved opt-in must survive a missed check');
    a.equal(verified,1,'restore must revalidate online, not use cached identity');
   }finally{restarted.close();}
  }finally{start.close();}
 }finally{desktop.close();}
});
test('async sign-out: already-revoked and unavailable stores never report success',async t=>{
 for(const [label,revoke,status,code] of [
  ['already gone',async()=>false,401,'invalid_session'],
  ['commit unavailable',async()=>{throw Error('private fixture error')},500,'server_error']
 ])await t.test(label,async()=>{
  const server=createApp({store:{current:async()=>({user:{id:'fixture'}}),logout:revoke}});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{const r=await fetch('http://127.0.0.1:'+server.address().port+'/v1/logout',{method:'POST',headers:{authorization:'Bearer '+randomBytes(32).toString('base64url')}});
   a.equal(r.status,status);const body=await r.json();a.equal(body.error.code,code);a.equal(body.ok,undefined);a.doesNotMatch(JSON.stringify(body),/private fixture/);
  }finally{await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});}
 });
});

test('retry on the lock screen validates the same origin again; terminal outcomes never retry',async t=>{
 for(const status of [408,429,503,401,403])await t.test('HTTP '+status,async()=>{
  const user={id:'fixture',username:'fixture',role:'operator'},record={user,token:randomBytes(32).toString('base64url'),expiresAt:Date.now()+3600000};
  let stored,meStatus=status,checks=0;
  const auth=createAuth({rawOrigin:'http://127.0.0.1:4815',mock:false,onUnlock(){},onLock(){},
   vault:{available:()=>true,write:(_o,v)=>{stored=v},clear:()=>{stored=null},read:()=>stored},
   request:async url=>{if(new URL(url).pathname==='/v1/me'){checks++;return Response.json({user,expiresAt:record.expiresAt},{status:meStatus});}return Response.json(record);}});
  try{await auth.login({username:'fixture',password:'fixture',keepSignedIn:true});await a.rejects(()=>auth.verify());
   a.throws(()=>auth.assert(auth.current));a.equal(auth.state().authenticated,false);
   const recoverable=[408,429,503].includes(status);a.equal(auth.state().canRetrySession,recoverable);a.equal(Boolean(stored),recoverable);
   await auth.restore();a.equal(checks,1,'no repeated network request just for querying state');
   meStatus=200;const result=await auth.restore(true);a.equal(result.authenticated,recoverable);a.equal(checks,recoverable?2:1);a.equal(result.canRetrySession,false);
  }finally{auth.close();}
 });
});

test('failed remote sign-out locks locally, clears opt-in, and reports no remote acknowledgement',async()=>{
 const user={id:'fixture',username:'fixture',role:'operator'},record={user,token:randomBytes(32).toString('base64url'),expiresAt:Date.now()+3600000};
 let stored=null;const started=latch(),finish=latch();
 const auth=createAuth({rawOrigin:'http://127.0.0.1:4815',mock:false,onUnlock(){},onLock(){},
  vault:{available:()=>true,write:(_o,v)=>{stored=v},clear:()=>{stored=null},read:()=>stored},
  request:async url=>{if(new URL(url).pathname==='/v1/logout'){started.done();await finish.wait;return Response.json({error:{}},{status:503});}return Response.json(record);}});
 try{await auth.login({username:'fixture',password:'fixture',keepSignedIn:true});
  const call=auth.logout();await started.wait;a.equal(auth.state().authenticated,false);a.equal(stored,null);a.equal(auth.state().canRetrySession,false);
  const newWindowState=auth.restore();finish.done();a.match((await call).reason,/服务端未确认退出/);a.match((await newWindowState).reason,/服务端未确认退出/);
 }finally{finish.done();auth.close();}
});
