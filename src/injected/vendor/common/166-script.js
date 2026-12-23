/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 166-script.js (541 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function c(e){if(!e)return false;e.click();return true;}function cs(s){return c(document.querySelector(s));}cs('@关闭固定选择器1');cs('@关闭固定选择器2');Array.from(document.querySelectorAll('@关闭弹窗选择器')).some(function(x){var s=(x.innerText||x.textContent||x.title||x.getAttribute('aria-label')||x.getAttribute('class')||'').trim();if(v(x)&&(s=='知道了'||s=='我知道了'||s=='关闭'||s=='取消'||s.indexOf('close')>=0)){return c(x);}return false;});return '1';})()