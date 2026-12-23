/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 033-script.js (412 字符)
 * 分组: xhs
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var target='目标会话';try{var xhr=new XMLHttpRequest();xhr.open('POST','https://edith.xiaohongshu.com/api/impaas/message/user/list/batch',false);xhr.withCredentials=true;xhr.setRequestHeader('Content-Type','application/json;charset=UTF-8');xhr.send(JSON.stringify({appCids:[target],count:30}));return String(xhr.status)+'|'+String(xhr.responseText||'');}catch(e){return '0|'+String(e&&e.message||e);}})()