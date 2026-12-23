'use strict';
// Allow Electron's drive-letter and query-encoding differences, not another file, host, or renderer variant.
function sameShellUrl(frameUrl,shellHref,platform=process.platform){
 try{
  const a=new URL(frameUrl),b=new URL(shellHref);
  if(a.protocol!=='file:'||b.protocol!=='file:'||a.host||b.host||a.username||a.password||b.username||b.password)return false;
  const normalize=u=>platform==='win32'?u.pathname.replace(/^\/([a-z]):\//i,(_,d)=>'/'+d.toUpperCase()+':/'):u.pathname;
  return normalize(a)===normalize(b)&&a.searchParams.toString()===b.searchParams.toString();
 }catch{return false;}
}
module.exports={sameShellUrl};
