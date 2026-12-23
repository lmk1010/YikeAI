/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 092-window..js (912 字符)
 * 分组: douyin
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(t,o){window.__ddRemark={done:0,code:-1,msg:''};var u='https://pigeon.jinritemai.com/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1';var b=JSON.stringify({order_id:o,remark_info:{is_add_remark:true,is_add_star:true,remark:t,star:4},order_remark_auto_expand:false});try{fetch(u,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json;charset=UTF-8','accept':'application/json, text/plain, */*','x-secsdk-csrf-token':'DOWNGRADE'},body:b}).then(function(r){return r.text();}).then(function(x){var j=null;try{j=JSON.parse(x);}catch(e){}window.__ddRemark={done:1,code:(j?j.code:-2),msg:(j?String(j.msg||''):String(x||'').slice(0,150))};}).catch(function(e){window.__ddRemark={done:1,code:-3,msg:String(e&&e.message?e.message:e).slice(0,150)};});}catch(e){window.__ddRemark={done:1,code:-4,msg:String(e&&e.message?e.message:e).slice(0,150)};}return '1|started';})('替换内容','订单号占位')