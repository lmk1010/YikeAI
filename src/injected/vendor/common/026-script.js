/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 026-script.js (493 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{function obj(k){try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch(e){return {};}}var s=obj('selectAccount'),u=obj('userInfo');var a=localStorage.getItem('auth-token')||localStorage.getItem('authToken')||s.authToken||u.authToken||'';var ac=localStorage.getItem('accessToken')||s.accessToken||u.accessToken||'';var b=s.bUserId||u.bUserId||'';return 'authToken:'+String(a||'')+'|accessToken:'+String(ac||'')+'|bUserId:'+String(b||'')+'|end';}catch(e){return '';}})()