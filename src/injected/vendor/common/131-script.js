/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 131-script.js (1137 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  function clickElement(btn){
    try{btn.focus();}catch(e){}
    try{btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,view:window}));}catch(e){}
    try{btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,view:window}));}catch(e){}
    try{btn.dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));}catch(e){}
  }
  function one(xpath){
    try{return document.evaluate(xpath,document,null,XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;}catch(e){return null;}
  }
  var startBtn = document.querySelector('p.add-new-con[title="发起会话"]');
  if(!startBtn) return '0';
  startBtn.click();
  var input = document.querySelector('input[placeholder="请输入订单号"]');
  if(!input) return '0';
  input.value = '';
  input.dispatchEvent(new Event('input',{bubbles:true}));
  var orderNo = '260322-456245963173488';
  input.value = orderNo;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
  var btn = one('//button[normalize-space(.)="添加会话"]');
  if(!btn) return '0';
  clickElement(btn);
  return '1';
})();