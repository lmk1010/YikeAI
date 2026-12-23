/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 154-window..js (660 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zhikeVideoSessionQueue;if(!q||q.__hardSelectablePatch)return;q.__hardSelectablePatch=true;var orig=q.next.bind(q);q.next=function(){var r=orig();if(!r||!Array.isArray(r.rows))return r;var eligible=[],blocked=[];for(var i=0;i<r.rows.length;i++){var row=r.rows[i];if(row&&row.filtered!==true&&row.replied!==true)eligible.push(row);else blocked.push(row);}var row=eligible.length?eligible[0]:null;return {ok:!!row,reason:row?'found':(blocked.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:eligible.length,blockedCount:blocked.length,currentRoomId:r.currentRoomId,row:row,rows:eligible,blockedRows:blocked};};})()