'use strict';
const {createHash}=require('node:crypto');

// prod 是默认账号服务；local 由本机启动器显式传入 http://127.0.0.1:14815（本机 SQLite）。
const PROD_ORIGIN='https://203.0.113.10',LOCAL_ORIGIN='http://127.0.0.1:14815';
function serviceOrigin(raw=PROD_ORIGIN){
 let u;try{u=new URL(raw)}catch{throw Error('账号服务地址无效')}
 if(u.username||u.password||u.search||u.hash||u.pathname!=='/'||!(u.protocol==='https:'||
  (u.protocol==='http:'&&['127.0.0.1','[::1]','localhost'].includes(u.hostname))))throw Error('账号服务需要 HTTPS 或本机回环地址');
 return u.origin;
}
function createAuth({rawOrigin,mock,onLock,onUnlock,vault=null,loginAccounts=null,now=Date.now,request=globalThis.fetch}){
 let origin=null;try{origin=serviceOrigin(rawOrigin)}catch{}
 // Opaque, canonical service discriminator for a local username-only preference. Never for authentication.
 const loginPreferenceScope=!mock&&origin?createHash('sha256').update(origin).digest('hex'):null;
 let current=null,serial=0,checking=null,deadline=null,lastReason='',restoreTried=false,restoring=null,pendingRestoreToken=null,retrySaved=false,signingOut=null;
 const canPersist=()=>!!(!mock&&origin&&vault&&vault.available());
 const hasHistory=()=>!!(!mock&&origin&&loginAccounts);
 const canSavePassword=()=>!!(hasHistory()&&loginAccounts.available());
 let historyRevision=0;
 function state(){
  let accounts=[],historyWarning='';
  if(!current&&hasHistory())try{accounts=loginAccounts.list(origin);}catch{historyWarning='无法读取账号历史；仍可手动登录。';}
  return {authenticated:!!current,demoAvailable:mock,loginPreferenceScope,loginAccounts:accounts,historyWarning,canSavePassword:canSavePassword(),
   canKeepSignedIn:canPersist(),canRetrySession:!current&&retrySaved,user:current?{username:current.user.username,role:current.user.role}:null,reason:current?'':lastReason};
 }
 function accountHistory(action,username){
  if(!hasHistory()||current)throw Error('此操作仅适用于易客账号登录页。');
  if(action==='migrate')return loginAccounts.migrate(origin,username);
  if(action==='forget-account'||action==='forget-password'){
   const next=loginAccounts.forget(origin,username,action==='forget-password');historyRevision++;return next;
  }
  throw Error('不支持的账号操作。');
 }
 const transient=message=>Object.assign(Error(message),{transient:true});
 async function api(path,{body,token}={}){
  if(!origin)throw Error('账号服务地址配置无效，请联系管理员。');
  let r;try{r=await request(origin+path,{method:body||path.endsWith('/logout')?'POST':'GET',
   headers:{accept:'application/json',...(body?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},
   ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4500)});}
  catch{throw transient('无法连接账号服务，请检查服务或网络后再试。')}
  if(r.status===401||r.status===403){const e=Error(path==='/v1/login'?'账号或密码不正确。':'登录已失效，请重新登录。');e.invalidSession=true;throw e;}
  if(r.status===429)throw transient(path==='/v1/login'?'登录尝试过于频繁，请稍后再试。':'账号服务请求过于频繁，请稍后重试。');
  if(r.status===408||r.status>=500)throw transient('账号服务暂时不可用，请稍后再试。');
  if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('账号服务暂时不可用，请稍后再试。');
  try{return await r.json()}catch{throw Error('账号服务响应无效，请联系管理员。')}
 }
 function parseUser(x){
  if(!x||typeof x.id!=='string'||!x.id||x.id.length>128||typeof x.username!=='string'||!x.username||x.username.length>64||!['admin','operator'].includes(x.role))throw Error('账号服务响应无效，请联系管理员。');
  return {id:x.id,username:x.username,role:x.role};
 }
 function clearSaved(){if(!mock&&origin&&vault)vault.clear(origin);}
 function lock(reason='',discard=true,retry=false){
  retrySaved=retry;
  if(discard&&current?.persistent)try{clearSaved()}catch{reason='已锁定；未能清除本机登录状态，请检查磁盘权限。';}
  serial++;clearTimeout(deadline);deadline=null;checking=null;const prev=current;current=null;lastReason=reason;
  if(prev)onLock(prev,reason);
 }
 function planDeadline(c){clearTimeout(deadline);if(c.demo)return;
  const tick=()=>{if(c!==current)return;if(c.expiresAt<=now()){lock('登录已过期，请重新登录。');return;}deadline=setTimeout(tick,Math.min(2147483647,c.expiresAt-now()));deadline.unref?.()};tick();
 }
 function activate(s){
  const namespace=createHash('sha256').update(JSON.stringify([s.demo?'offline-demo':origin,s.user.id])).digest('hex');
  const c={...s,namespace};current=c;retrySaved=false;lastReason='';try{onUnlock(c);planDeadline(c);return state()}catch(e){lock('此账号的本地工作区无法打开，请联系管理员。');throw e}
 }
 function checked(record){const user=parseUser(record?.user);if(typeof record.token!=='string'||!record.token||record.token.length>4096||!Number.isSafeInteger(record.expiresAt)||record.expiresAt<=now())throw Error('登录已过期或无效，请重新登录。');return {user,token:record.token,expiresAt:record.expiresAt};}
 async function restore(retry=false){
  if(signingOut)return signingOut;if(restoring)return restoring;
  if(current||(restoreTried&&!(retry===true&&retrySaved))||mock||!origin||!vault)return state();
  restoreTried=true;retrySaved=false;const id=serial;
  const task=(async()=>{let stored;
   try{stored=vault.read(origin);}catch(e){if(id===serial)lastReason=e.message;return state();}
   if(!stored)return state();let local;
   try{local=checked(stored);}catch{try{clearSaved()}catch{}lastReason=Number.isSafeInteger(stored.expiresAt)&&stored.expiresAt<=now()?'上次登录已到期，请重新验证账号。':'本机保存的登录状态无效，请重新登录。';return state();}
   pendingRestoreToken=local.token;
   try{
    // Never trust a decrypted token offline. Compare identity, role, and expiration with the same issuing service.
    const remote=await api('/v1/me',{token:local.token});if(id!==serial||current)return state();
    let verified;try{verified=checked({...remote,token:local.token});if(verified.user.id!==local.user.id||verified.user.username!==local.user.username||verified.user.role!==local.user.role)throw Error();}
    catch{const e=Error('账号或权限已变化，请重新登录。');e.invalidSession=true;throw e;}
    // 续期后的到期时间以服务端为准；本机保存的记录同步更新。
    const expiresAt=verified.expiresAt;
    if(expiresAt<=now()){const e=Error('登录已过期，请重新登录。');e.invalidSession=true;throw e;}
    const activated=activate({...verified,expiresAt,persistent:true,demo:false});
    if(verified.expiresAt!==local.expiresAt)try{vault.write(origin,{user:verified.user,token:local.token,expiresAt:verified.expiresAt})}catch{}
    return activated;
   }catch(e){if(id===serial&&!current){
     const expired=local.expiresAt<=now();
     lastReason=expired?'登录已过期，请重新登录。':e.message;
     retrySaved=!expired&&e.transient===true;
     if(expired||e.invalidSession)try{clearSaved()}catch{lastReason='未能清除失效的登录状态，请检查磁盘权限。';}
   }return state();}
   finally{if(pendingRestoreToken===local.token)pendingRestoreToken=null;}
  })();restoring=task;try{return await task;}finally{if(restoring===task)restoring=null;}
 }
 async function login(raw){
  if(mock)throw Error('离线演示不接收账号或密码。');
  if(current)throw Error('请先退出当前账号。');
  if(signingOut)await signingOut;
  if(current)throw Error('请先退出当前账号。');
  const username=typeof raw?.username==='string'?raw.username.trim():'';
  let password=typeof raw?.password==='string'?raw.password:'';
  const remember=raw?.rememberAccount===true,save=raw?.savePassword===true,reuse=raw?.useSavedPassword===true;
  if(!username||username.length>48)throw Error('请输入有效的账号。');
  if(save&&!remember)throw Error('记住密码时，请同时记住账号。');
  if((save||reuse)&&!canSavePassword())throw Error('系统安全存储不可用，请手动输入且不要勾选“记住密码”。');
  if(reuse){if(password)throw Error('请选择已保存的密码，或手动输入，不可同时使用。');password=loginAccounts.credentialForLogin(origin,username);}
  if(!password||password.length>128)throw Error('请输入有效的密码。');
  const keep=raw?.keepSignedIn===true;if(keep&&!canPersist())throw Error('系统安全存储不可用，请取消“保持登录”后再登录。');
  const id=++serial,revision=historyRevision;restoreTried=true;let result;
  try{result=await api('/v1/login',{body:{username,password}});}
  catch(e){
   if(reuse&&e.invalidSession&&serial===id&&revision===historyRevision){
    try{loginAccounts.forget(origin,username,true);}catch{throw Error('已保存的密码未获得验证，且暂时无法移除，请手动输入。');}
    throw Error('已保存的密码已失效，请输入当前密码。');
   }
   throw e;
  }
  const revoke=()=>{if(typeof result?.token==='string')void api('/v1/logout',{token:result.token}).catch(()=>{});};
  if(serial!==id||current||revision!==historyRevision){revoke();throw Error('登录请求已取消。');}
  let session;try{session=checked(result);
   if(session.user.username.toLowerCase()!==username.toLowerCase())throw Error('服务返回的账号不匹配，登录已取消。');
  }catch(e){revoke();throw e;}
  try{if(keep)vault.write(origin,session);else clearSaved();}
  catch{revoke();throw Error('未能更新本机登录状态，请检查系统安全存储或磁盘权限。');}
  let active;try{active=activate({...session,persistent:keep,demo:false});}catch(e){revoke();throw e;}
  if(hasHistory()&&typeof raw?.rememberAccount==='boolean')try{
   // Nothing (not even a username) is saved on sign-in failure, expiry, mere selection or startup.
   if(remember)loginAccounts.upsert(origin,session.user.username,save?password:null);
   else loginAccounts.forget(origin,session.user.username);
  }catch{active.preferenceWarning='已登录，但本次账号或密码记忆设置未能保存。';}
  return active;
 }
 function demo(){if(!mock||current)throw Error('此入口不提供离线演示。');return activate({user:{id:'demo',username:'离线演示',role:'demo'},token:null,demo:true});}
 function assert(c){if(!c||c!==current)throw Error('请先登录易客工作台。');if(!c.demo&&c.expiresAt<=now()){lock('登录已过期，请重新登录。');throw Error('登录已过期，请重新登录。');}return c}
 async function verify(){
  const c=assert(current);if(c.demo)return c;
  if(!checking){
   const promise=(async()=>{
    try{
     const x=await api('/v1/me',{token:c.token});assert(c);
     const u=parseUser(x.user);
     if(u.id!==c.user.id||u.role!==c.user.role||u.username!==c.user.username||!Number.isSafeInteger(x.expiresAt)||x.expiresAt<=now())throw Error('登录信息已变化，请重新登录。');
     // 服务端滑动续期后到期时间会变长，同步到本机保存的登录状态，重启后才能继续使用。
     if(x.expiresAt!==c.expiresAt){c.expiresAt=x.expiresAt;planDeadline(c);if(c.persistent)try{vault.write(origin,{user:c.user,token:c.token,expiresAt:c.expiresAt})}catch{}}
     return assert(c);
    }catch(e){if(c===current){
      // Locked is not revoked: retain only a still-valid, explicitly opted-in
      // encrypted session when the service cannot make an authoritative decision.
      const retry=!!(c.persistent&&e.transient&&c.expiresAt>now());
      lock(e.message,!retry,retry);
     }throw e}
   })();checking=promise;promise.finally(()=>{if(checking===promise)checking=null}).catch(()=>{});
  }
  return checking;
 }
 function logout(){
  if(signingOut)return signingOut;
  let token=current?.token||pendingRestoreToken;restoreTried=true;let reason='';
  if(!token&&retrySaved)try{token=vault?.read(origin)?.token}catch{/* Always attempt local removal below. */}
  try{clearSaved()}catch{reason='已退出；未能清除本机登录状态，请检查磁盘权限。';}
  lock(reason,false);
  if(!token)return Promise.resolve(state());
  const id=serial;
  const task=api('/v1/logout',{token}).catch(e=>{
   if(id===serial&&!current&&!e.invalidSession)lastReason=[reason,'本机已锁定，服务端未确认退出。'].filter(Boolean).join(' ');
  }).then(state).finally(()=>{if(signingOut===task)signingOut=null;});
  signingOut=task;return task;
 }
 // Closing an opted-in window is not sign-out. The next window/process must still validate the token online.
 function close(){const token=current&&!current.persistent?current.token:null;restoreTried=false;pendingRestoreToken=null;restoring=null;lock('',false);if(token)void api('/v1/logout',{token}).catch(()=>{});}
 return {state,login,accountHistory,demo,logout,close,restore,verify,assert,lock,get current(){return current}};
}
module.exports={createAuth,serviceOrigin,PROD_ORIGIN,LOCAL_ORIGIN};
