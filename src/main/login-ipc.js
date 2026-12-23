'use strict';
// Only the verified, top-level local login frame is bound here (see workbench-main).
// There is deliberately no method exposing a password, sealed blob, or session token.
function bindLoginHandlers(bind,auth,{localDevelopment=false}={}){
 bind('auth:state',async(options)=>{
  if(auth.current)await auth.verify().catch(()=>{});else await auth.restore(options?.retry===true);
  return {...auth.state(),localDevelopment};
 },true);
 bind('auth:login',raw=>auth.login(raw),true);
 bind('auth:demo',()=>auth.demo(),true);
 bind('auth:logout',()=>auth.logout(),true);
 bind('auth:history-import',username=>auth.accountHistory('migrate',username),true);
 bind('auth:history-forget',username=>auth.accountHistory('forget-account',username),true);
 bind('auth:history-forget-password',username=>auth.accountHistory('forget-password',username),true);
}
module.exports={bindLoginHandlers};
