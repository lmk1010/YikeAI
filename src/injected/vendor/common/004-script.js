/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 004-script.js (813 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t){
  function s(v){return String(v||'').replace(/\s+/g,' ').trim();}
  function c(e){
    if(!e)return '0';
    try{e.scrollIntoView({block:'center'});}catch(x){}
    try{e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));}catch(x){}
    try{e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));}catch(x){}
    try{e.click();}catch(x){}
    return '1';
  }

  var list = document.querySelectorAll('[data-key],[data-chat-id],[title],li,div,span');
  for(var i=0;i<list.length;i++){
    var e=list[i];
    var v=s(e.getAttribute('data-key'))+' '+s(e.getAttribute('data-chat-id'))+' '+s(e.getAttribute('title'))+' '+s(e.innerText||e.textContent);
    if(v.indexOf(t)>=0) return c(e);
  }
  return '0';
})('目标买家昵称或ID')