/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 157-script.js (773 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{function T(v){return v===undefined||v===null?'':String(v).trim();}function N(v){return T(v).replace(/^u_/,'').replace(/^jd_/,'').replace(/:im\.customer:/g,'imcustomer');}function V(e){try{var r=e.getBoundingClientRect(),s=getComputedStyle(e);return !!e.isConnected&&r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0';}catch(x){return false;}}var uid=T('@UID').replace(/^u_/,''),target=N(uid),want='u_'+uid,c=window.session&&window.session.customer;if(c&&N(c.sessionId||c.id)===target)return '1';return Array.prototype.slice.call(document.querySelectorAll('div.alluser-item')).some(function(e){return V(e)&&(T(e.id)===want||N(e.id)===target)&&T(e.className).indexOf('alluser-current')>=0;})?'1':'0';}catch(e){return '0';}})()