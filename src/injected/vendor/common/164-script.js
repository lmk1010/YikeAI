/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 164-script.js (743 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function c(e){if(!e)return false;e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();return true;}var f=Array.from(document.querySelectorAll('@文件输入选择器')).find(v);if(c(f))return '1';var key='@媒体';var a=Array.from(document.querySelectorAll('@媒体按钮选择器')).find(function(x){var s=(x.innerText||x.title||x.getAttribute('aria-label')||x.getAttribute('alt')||'');return v(x)&&(s.indexOf(key)>=0||s.indexOf('上传')>=0||s.indexOf('文件')>=0||s.indexOf('图片')>=0||s.indexOf('视频')>=0);});if(c(a))return '1';return '0';})()