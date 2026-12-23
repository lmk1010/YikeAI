/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 101-window..js (1018 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__disputeForceReplyPatch)return;q.__disputeForceReplyPatch=true;function T(v){return v===undefined||v===null?'':String(v);}function markDomArgue(){try{var a=Array.prototype.slice.call(document.querySelectorAll('div.chat-item-box.transition')),warn=[];for(var i=0;i<a.length;i++){var t=T(a[i].innerText||a[i].textContent);if(t.indexOf('纠纷预警')>=0||t.indexOf('请立即跟进')>=0)warn.push(t);}if(!warn.length)return;var e=document.querySelector('#app'),root=e&&e.__vue__,store=root&&root.$store,list=store&&store.state&&Array.isArray(store.state.chatList)?store.state.chatList:[];for(var j=0;j<list.length;j++){var item=list[j]||{},u=item.userInfo||{},name=T(u.nickname||u.nick_name||u.nickName||u.name);if(!name)continue;for(var k=0;k<warn.length;k++){if(warn[k].indexOf(name)>=0){item.isArgue=true;break;}}}}catch(err){}}var orig=q.next.bind(q);q.next=function(){markDomArgue();var r=orig();if(r&&r.row&&r.row.argue){r.row.clickOnly=false;r.reason='found';}return r;};})()