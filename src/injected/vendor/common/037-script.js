/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 037-script.js (1515 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t){
  function v(e){
    if(!e)return false;
    var r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return r.width>0&&r.height>0&&s.display!='none'&&s.visibility!='hidden';
  }
  function set(e,t){
    e.focus();
    if(e.isContentEditable){
      document.execCommand('selectAll');
      document.execCommand('insertText',false,t);
    }else{
      var p=e.tagName=='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
      var d=Object.getOwnPropertyDescriptor(p,'value');
      d&&d.set?d.set.call(e,t):e.value=t;
    }
    e.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,data:t}));
    e.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function click(e){
    e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));
    e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    e.click();
  }
  var i=[...document.querySelectorAll('#jarvis-reply-textarea,textarea,[contenteditable="true"]')].find(v);
  if(!i)return '0|no_input';
  set(i,t);
  var b=[...document.querySelectorAll('button,[role="button"]')].find(function(e){
    return v(e)&&!/disabled/.test(e.className)&&/发送/.test(e.innerText||e.textContent||'');
  });
  if(b){click(b);return '1|button';}
  i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',which:13,keyCode:13,bubbles:true}));
  i.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter',code:'Enter',which:13,keyCode:13,bubbles:true}));
  return '1|enter';
})('测试消息')