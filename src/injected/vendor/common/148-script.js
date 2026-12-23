/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 148-script.js (554 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}var rows=Array.from(document.querySelectorAll('.transfer-popover__kf-list .kf-item')).filter(v);var e=rows[@索引];if(!e)return 'ROW_MISSING';e.scrollIntoView({block:'center'});e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));return '1';})()