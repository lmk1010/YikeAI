/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 147-script.js (785 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!='none'&&s.visibility!='hidden';}function c(e){if(!e)return false;e.scrollIntoView({block:'center'});e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));return true;}var e=Array.from(document.querySelectorAll('#session-transfer')).find(v);if(!e){e=Array.from(document.querySelectorAll('div.func-wrap.bold')).find(function(x){return v(x)&&((x.innerText||x.textContent||'').indexOf('转接')>=0);});}return c(e)?'1':'OPEN_TARGET_MISSING';})()