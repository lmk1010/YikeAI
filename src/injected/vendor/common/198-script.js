/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 198-script.js (607 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!='none'&&s.visibility!='hidden';}var p=Array.from(document.querySelectorAll('.transfer-popover')).find(v);if(!p)return 'NO_POPOVER';if(Array.from(p.querySelectorAll('.transfer-popover__loading')).some(v))return 'LOADING';var empty=Array.from(p.querySelectorAll('.transfer-popover__empty')).find(v);var rows=Array.from(p.querySelectorAll('.transfer-popover__kf-list .kf-item')).filter(v);if(rows.length>0)return 'READY';if(empty)return 'EMPTY';return 'NO_ROWS';})()