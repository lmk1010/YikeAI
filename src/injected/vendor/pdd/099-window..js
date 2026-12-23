/*
 * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）
 * 原始片段: 099-window..js (1047 字符)
 * 分组: pdd
 * 由 scripts/vendorize.js 自动导入，请勿手工修改。
 */
(function(){var q=window.__zkPddPositionQueue;if(!q||q.__reviewStablePatch)return;q.__reviewStablePatch=true;function T(v){return v===undefined||v===null?'':String(v);}function load(){try{var a=JSON.parse(sessionStorage.getItem('zk_pdd_filtered_msg_ids')||'[]');return new Set(Array.isArray(a)?a:[]);}catch(e){return new Set();}}function save(s){try{sessionStorage.setItem('zk_pdd_filtered_msg_ids',JSON.stringify(Array.from(s).slice(-800)));}catch(e){}}function bucket(){return Math.floor(Date.now()/600000);}function stable(uid){return T(uid)+'::review@'+bucket();}var orig=q.next.bind(q);q.next=function(){for(var n=0;n<40;n++){var r=orig();if(!r||!r.row||!r.row.review)return r;var uid=T(r.row.uid),oldKey=T(r.row.key),key=stable(uid),s=load();if(s.has(key)){if(oldKey){s.add(oldKey);save(s);}continue;}r.row.msgId='review@'+bucket();r.row.key=key;r.row.filtered=false;return r;}return {ok:false,reason:'review_all_filtered',index:-1,count:0,currentUid:'',row:null,rows:[]};};q.reviewHandled=function(uid){return load().has(stable(uid));};})()