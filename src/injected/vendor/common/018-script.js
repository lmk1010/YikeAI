/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 018-script.js (520 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var p=document.querySelector('.chat-transfer-w');if(!p)return '1';var key='多跃品牌旗舰店1'.replace(/\s+/g,'');var rows=Array.prototype.slice.call(p.querySelectorAll('.transfer-list-item'));if(!rows.length)return '1';var hit=null;for(var i=0;i<rows.length;i++){var t=(rows[i].innerText||rows[i].textContent||'').replace(/\s+/g,'');if(t.indexOf(key)<0)continue;if((rows[i].className||'').indexOf('transfer-list-item__grey')>=0){if(!hit)hit=rows[i];continue;}return '1'}return hit?'2':'3'}catch(e){return '1'}})()