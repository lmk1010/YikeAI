/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 107-window..js (486 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__excludeService)return;q.__excludeService=true;var orig=q.next.bind(q);q.next=function(){var r=orig(),rows=(r.rows||[]).filter(function(x){return Number(x.chatTypeId)!==9;}),row=null;for(var i=0;i<rows.length;i++){if(!rows[i].filtered){row=rows[i];break;}}return {ok:!!row,reason:row?'found':(rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:rows.length,currentUid:r.currentUid,row:row,rows:rows};};})()