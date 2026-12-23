/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 014-window..js (427 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var T=function(v){return v===undefined||v===null?'':String(v);};var c=window.session&&window.session.customer;if(!c)return '';var sid=T(c.sessionId||c.id),mid=T(c.lastMid||(c.lastMsg&&c.lastMsg.mid)||''),last=c.lastMsg||{},from=last.from||{},app=T(from.app),pin=T(from.pin),cp=T(c.pin);if(!sid||!mid)return '';if(app&&app!=='im.customer'&&(!pin||pin!==cp))return '';return sid+'::'+mid;}catch(e){return '';}})()