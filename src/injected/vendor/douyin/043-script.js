/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 043-script.js (677 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function s(v){return v==null?'':String(v).replace(/\s+/g,'');}try{var cid='';try{cid=new URL(location.href).searchParams.get('selfId')||'';}catch(e){}if(!cid){var u='https://pigeon.jinritemai.com/backstage/currentuser?biz_type=4&_pms=1&device_platform=web&FUSION=true';var x=new XMLHttpRequest();x.open('GET',u,false);x.withCredentials=true;x.send(null);var j=null;try{j=JSON.parse(x.responseText||'{}');}catch(e){}var c=j&&j.data&&j.data.CustomerServiceInfo;cid=c&&(c.id_str||c.id);}cid=s(cid);if(!cid)return JSON.stringify({ok:0,msg:'未获取到当前客服ID'});return JSON.stringify({ok:1,cid_str:cid});}catch(e){return JSON.stringify({ok:0,msg:String(e&&e.message||e)});}})()