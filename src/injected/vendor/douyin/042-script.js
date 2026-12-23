/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 042-script.js (793 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var cid='@CID@';var status=@STATUS@;var u='https://pigeon.jinritemai.com/backstage/uponlineservice?biz_type=4&_pms=1&device_platform=web&FUSION=true';try{var x=new XMLHttpRequest();x.open('POST',u,false);x.withCredentials=true;x.setRequestHeader('Content-Type','application/json');x.send(JSON.stringify({status:status,cid:Number(cid),cid_str:cid}));var j=null;try{j=JSON.parse(x.responseText||'{}');}catch(e){}var code=j?Number(j.code):-999;var st=j?Number(j.st):0;var msg=j?String(j.msg||''):('HTTP '+x.status+' 非JSON');return JSON.stringify({ok:(x.status>=200&&x.status<300&&code===0)?1:0,http:x.status,code:code,st:st,msg:msg,cid_str:cid,status:status});}catch(e){return JSON.stringify({ok:0,http:0,code:-999,st:-999,msg:String(e&&e.message||e),cid_str:cid,status:status});}})()