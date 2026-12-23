/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 158-script.js (1112 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  function vis(el){ if(!el) return false; var r=el.getBoundingClientRect(); return r.width>0 && r.height>0; }
  function click(el){
    if(!el) return false;
    try{ el.scrollIntoView({block:'center'}); }catch(e){}
    var r = el.getBoundingClientRect();
    var opt = {bubbles:true, cancelable:true, composed:true, view:window,
               clientX:r.left+r.width/2, clientY:r.top+r.height/2};
    try{ el.dispatchEvent(new MouseEvent('mousedown', opt)); }catch(e){}
    try{ el.dispatchEvent(new MouseEvent('mouseup', opt)); }catch(e){}
    try{ el.dispatchEvent(new MouseEvent('click', opt)); }catch(e){}
    try{ el.click(); }catch(e){}
    return true;
  }
  var sel = 'body > div.root > div > div.container > div.plugin-wrap > div.plugin-body-w > div.plugin-name-w > div > div.plugin-name-op > span.plugin-name-refresh';
  var el = document.querySelector(sel);
  if (!el) {
    var list = Array.prototype.slice.call(document.querySelectorAll('span.plugin-name-refresh')).filter(vis);
    el = list[0] || null;
  }
  if (!el) return 'ERR:no-refresh';
  click(el);
  return 'OK:clicked';
})()