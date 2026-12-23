/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 030-window..js (768 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var target='目标会话';function clickEl(el){if(!el)return false;try{el.scrollIntoView({block:'center'});}catch(e){}try{el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));}catch(e){}try{el.click();}catch(e){}return true;}var rows=Array.from(document.querySelectorAll('.chat-item[data-key],div[data-key].chat-item,[data-key].chat-item'));for(var i=0;i<rows.length;i++){var key=(rows[i].getAttribute&&rows[i].getAttribute('data-key'))||'';if(key===target){window.__zhikeQianfanSwitch={rows:rows.length,target:target,hit:1};return clickEl(rows[i])?'1':'0';}}window.__zhikeQianfanSwitch={rows:rows.length,target:target,hit:0};return '0';})()