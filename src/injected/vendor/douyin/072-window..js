/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 072-window..js (316 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var req=window.__pigeonWebpackRequire;if(!req)return '';var store=req(653005);if(!store||typeof store._2!='function')return '';return String(store._2(function(s){var c=s.conversationsInfo&&s.conversationsInfo.currentConversation;return c&&(c.id||c.currentTalkId)||'';})||'');}catch(e){return '';}})()