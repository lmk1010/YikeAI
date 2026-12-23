/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 041-script.js (957 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function visible(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}try{var all=Array.prototype.slice.call(document.querySelectorAll('.left-panel .header.panel-tab-header i.status'));var icons=all.filter(function(e){return e.querySelector('.status-box li');});var icon=null;for(var i=0;i<icons.length;i++){if(visible(icons[i])){icon=icons[i];break;}}if(!icon&&icons.length)icon=icons[0];if(!icon)return JSON.stringify({ok:0,status:'unknown',status_code:-1,msg:'没有找到拼多多客服状态图标'});var cs=['online','busy','offline'];var current='unknown';for(var j=0;j<cs.length;j++){if(icon.classList.contains(cs[j])){current=cs[j];break;}}var codes={online:1,busy:0,offline:3};var code=Object.prototype.hasOwnProperty.call(codes,current)?codes[current]:-1;return JSON.stringify({ok:1,status:current,status_code:code,msg:''});}catch(e){return JSON.stringify({ok:0,status:'unknown',status_code:-1,msg:String(e&&e.message||e)});}})()