'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{build}=require('../src/renderer/inbox-queue.js');
test('counts cases not unread messages, keys drafts by shop+chat, excludes transferred or reviewed drafts',()=>{
 const make=(id,title,unread,handoff=false)=>({id,title,last:'来信摘要',unread,handoff});
 const shops=[{id:'A',name:'甲店',platform:'pdd',conversations:[make('1','买家',5),make('2','售后',1,true),make('3','已核对',0)]},{id:'B',name:'乙店',platform:'jd',conversations:[make('1','同名另一店',2)]}];
 const drafts=new Map([[JSON.stringify(['A','1']),{text:'甲专用'}],[JSON.stringify(['A','2']),{text:'转人工保留草稿'}],[JSON.stringify(['A','3']),{text:'已经复制',reviewedText:'已经复制'}]]);
 const result=build({shops,drafts,all:true});
 assert.deepEqual(result.counts,{all:4,unread:3,review:1,handoff:1,pending:0});
 assert.deepEqual(build({shops,drafts,all:true,route:'review'}).rows.map(x=>[x.shop,x.id]),[['A','1']]);
 assert.deepEqual(build({shops,drafts,all:false,active:'B',route:'review'}).rows,[]);
 assert.deepEqual(build({shops,drafts,all:false,active:'B'}).counts,{all:1,unread:1,review:0,handoff:0,pending:0});
 assert.equal(build({shops,drafts,all:true,query:'这个查询没有结果'.repeat(1000)}).rows.length,0);
 assert.deepEqual(build({shops:[],drafts,all:true}).counts,{all:0,unread:0,review:0,handoff:0,pending:0});
});
