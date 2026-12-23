/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 024-script.js (1026 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var c=document.querySelector('div.S4bPmrAoU1NNbhajURv5')||document.querySelector('div#workspace-chat')||document.body;var nodes=Array.from(c.querySelectorAll('div[class*=message],div[class*=Message],div[class*=leaveMessage],div[class*=auxo-dropdown-trigger]')).filter(function(e){var t=(e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();if(!t||t.length>500)return false;return !Array.from(e.children||[]).some(function(ch){return /message|Message|leaveMessage/.test(ch.className||'')&&((ch.innerText||'').trim().length>0);});});var out=[];nodes.forEach(function(e){var t=(e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();if(!t)return;var h=e.outerHTML||'';if(t.indexOf('客服助手')>=0||t.indexOf('使用说明')>=0||t.indexOf('由系统')>=0||t.indexOf('机器人')>=0)return;var role=(t.indexOf('已读')>=0||t.indexOf('未读')>=0||h.indexOf('messageNotMe')<0&&h.indexOf('leaveMessage')>=0)?'assistant':'user';t=t.replace(/已读/g,'').replace(/未读/g,'').trim();if(t)out.push(role+'|@|'+t);});return out.slice(-20).join('|#|');})()