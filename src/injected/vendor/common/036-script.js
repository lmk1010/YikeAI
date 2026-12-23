/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 036-script.js (896 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t){function v(e){if(!e)return false;var r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!='none'&&s.visibility!='hidden';}function c(e){if(!v(e))return false;try{e.scrollIntoView({block:'center'});}catch(x){}try{e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));}catch(x){}try{e.click();}catch(x){}return true;}function set(e,t){e.focus();var d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');d&&d.set?d.set.call(e,t):e.value=t;e.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,data:t}));e.dispatchEvent(new Event('change',{bubbles:true}));}var a=Array.from(document.querySelectorAll('span.mark-note-text')).find(v);if(!c(a))return '0|no_remark_button';return '1|opened';})('替换内容')