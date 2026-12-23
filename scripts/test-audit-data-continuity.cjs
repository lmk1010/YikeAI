'use strict';
// Temporary owned documents only. Verifies directory identity against the actual workspace.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createWorkbenchShops}=require('../src/main/workbench-shops'),{createWorkspace}=require('../src/main/workspace');
test('model outage is explicit about local fallback; no network/reflected private data',async t=>{
 const {draft}=require('../src/main/ai'),old={key:process.env.SHOP_PILOT_AI_KEY,base:process.env.SHOP_PILOT_AI_BASE,fetch:global.fetch};
 t.after(()=>{global.fetch=old.fetch;for(const [k,v] of [['SHOP_PILOT_AI_KEY',old.key],['SHOP_PILOT_AI_BASE',old.base]])if(v===undefined)delete process.env[k];else process.env[k]=v;});
 process.env.SHOP_PILOT_AI_KEY='synthetic-only';process.env.SHOP_PILOT_AI_BASE='https://qa.invalid';const args={messages:[{role:'buyer',text:'合成验收'}],allowCloud:true};
 for(const [status,re] of [[401,/未授权/],[403,/未授权/],[429,/受限/],[503,/暂时异常/],[0,/超时/]]){
  let calls=0;global.fetch=async()=>{calls++;if(!status)throw Object.assign(new Error('synthetic'),{name:'TimeoutError'});return {ok:false,status};};
  const result=await draft(args);a.equal(calls,1);a.equal(result.source,'fallback');a.match(result.notice,re);a.match(result.notice,/本地草稿/);
 }
});
test('3000/3001 and 12/13 term boundaries never truncate a saved source/phrase silently',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-limits-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const w=createWorkspace(dir);
 for(const kind of ['knowledge','snippet','ticket']){
  const m=w.add('a',kind,{title:'合成',body:'甲'.repeat(3000)});a.equal(m.body.length,3000);
  a.throws(()=>w.edit('a',kind,m.id,{title:'合成',body:'甲'.repeat(3001),version:0}),/长度/);a.equal(w.view('a')[kind][0].body.length,3000);
 }
 const tags=Array.from({length:12},(_,i)=>'词'+i),row=w.add('a','knowledge',{title:'合成词',body:'合成',tags:[...tags,tags[0]].join(',')});a.deepEqual(row.tags,tags);
 a.throws(()=>w.edit('a','knowledge',row.id,{title:'合成词',body:'合成',tags:[...tags,'超'].join(','),version:0}),/12/);
 a.throws(()=>w.edit('a','knowledge',row.id,{title:'合成词',body:'合成',tags:'甲'.repeat(41),version:0}),/40/);a.deepEqual(w.view('a').knowledge[0].tags,tags);
});
test('failed disk commit exposes neither half of the local intake; retry with the same operation produces exactly one row and metric',t=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'yike-intake-atomic-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const w=createWorkspace(base),input={title:'合成采购',body:'合成来信',requestId:'offline-intake-001'},rename=fs.renameSync;
 try{fs.renameSync=function(src,dst){if(dst===path.join(base,'workspace.json'))throw new Error('synthetic commit failure');return rename.call(this,src,dst);};
  a.throws(()=>w.add('shop','chat',input),/synthetic commit failure/);
 }finally{fs.renameSync=rename;}
 a.equal(w.view('shop').chat.length,0);a.equal(w.report(['shop']).counts.import||0,0);
 const row=w.add('shop','chat',input);a.equal(w.add('shop','chat',input).id,row.id);a.equal(w.view('shop').chat.length,1);a.equal(w.report(['shop']).counts.import,1);
});
test('last store archive and restore: same identity, knowledge, original message, ticket and no reseeding',t=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'yike-audit-data-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const d=createWorkbenchShops(base),w=createWorkspace(base),s=d.add({platform:'pdd',name:'门店甲'});
 const kb=w.add(s.id,'knowledge',{title:'材质',body:'测试资料'}),chat=w.add(s.id,'chat',{title:'合成客户',body:'测试问题'});
 const ticket=w.add(s.id,'ticket',{title:'核对',body:'本机测试',chatId:'manual:'+chat.id});
 d.change(s.id,'rename','门店乙');d.change(s.id,'archive');
 a.equal(d.list().length,0);a.equal(d.hasAny(),true);a.equal(d.archived()[0].name,'门店乙');
 const after=createWorkbenchShops(base),rw=createWorkspace(base);a.equal(after.list().length,0);after.change(s.id,'restore');
 a.equal(after.list()[0].id,s.id);const view=rw.view(s.id);
 a.equal(view.knowledge[0].id,kb.id);a.equal(view.ticket[0].id,ticket.id);a.equal(view.ticket[0].chatId,'manual:'+chat.id);
 a.equal(rw.chat(s.id,chat.id).messages[0].text,'测试问题');
});
