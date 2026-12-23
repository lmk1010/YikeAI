/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 021-window..js (659 字符)
 * 分组: common
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){try{var S=window.session,cid=S.customer&&S.customer.id;if(!cid)return 'ERR:no-customer';var url='@URL';var id='m'+Date.now()+Math.floor(Math.random()*1000);var body={process:100,error:false,folder:'',status:'up',url:url,width:150,height:150};var m=S.createMessage('image',body,{id:id},cid);if(!m)return 'ERR:createMessage-null';window.__jdSendResult='PENDING';Promise.resolve(S.send(m)).then(function(r){window.__jdSendResult='type='+(r&&r.type)+' msg='+JSON.stringify(r&&r.msg).slice(0,200)}).catch(function(e){window.__jdSendResult='ERR:'+(e&&e.message?e.message:e)});return 'OK:dispatched'}catch(e){return 'ERR:'+(e&&e.message?e.message:e)}})()