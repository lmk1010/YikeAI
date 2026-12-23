/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 008-script.js (773 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function c(e){if(!e)return false;e.scrollIntoView({block:'center'});e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();return true;}if(document.querySelector('div[title="客服助手"]'))return '1';if(!c(document.querySelector('span.plugin-name-add')))return '0';setTimeout(function(){var p=Array.from(document.querySelectorAll('div.allplug-list-name.line-clamp-2')).find(function(x){return (x.innerText||'').trim()=='客服助手';});c(p);setTimeout(function(){c(document.querySelector('div.c_model-head-close > svg'));},500);},700);return '1';})()