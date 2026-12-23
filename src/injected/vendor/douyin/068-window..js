/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 068-window..js (880 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__positionFallbackInstalled)return;q.__positionFallbackInstalled=true;var orig=q.next.bind(q);q.next=function(){var r=orig();if(r.ok||!r.selector||!r.rows||!r.rows.length)return r;var cards=Array.from(document.querySelectorAll(r.selector));if(cards.length!=r.rows.length)return r;var used={};r.rows.forEach(function(x){if(x.domIndex>=0&&x.domIndex<cards.length)used[x.domIndex]=1;});var cursor=0;r.rows.forEach(function(x){if(x.domIndex<0){while(used[cursor])cursor++;if(cursor<cards.length){x.domIndex=cursor;x.fromEnd=cards.length-1-cursor;used[cursor]=1;cursor++;}}});var next=null;for(var i=0;i<r.rows.length;i++){if(!r.rows[i].filtered&&r.rows[i].domIndex>=0){next=r.rows[i];break;}}return Object.assign({},r,{ok:!!next,index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,row:next});};})()