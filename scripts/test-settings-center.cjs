'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs'),p=require('node:path');
const rules=require('../src/main/channel-preferences'),{createWorkspace}=require('../src/main/workspace'),{draft}=require('../src/main/ai');
test('channel rules validate whole patches, default without writing, and remain per-shop and per-account',t=>{
 const dir=fs.mkdtempSync(p.join(os.tmpdir(),'yike-rules-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const aa=p.join(dir,'a'),bb=p.join(dir,'b'),A=createWorkspace(aa),B=createWorkspace(bb);
 const initial={...rules.defaults,cloud:false};a.deepEqual(rules.read(A.view('first')),initial);a.ok(!fs.existsSync(aa));
 A.settings('first',{automaticDraft:false});A.settings('first',{knowledgeRequired:true,ticketCategory:'shipping'});A.settings('first',{cloud:true});
 const expect={...rules.defaults,automaticDraft:false,knowledgeRequired:true,ticketCategory:'shipping',cloud:true};a.deepEqual(rules.read(A.view('first')),expect);
 for(const patch of [{ticketCategory:'../../files'},{cloud:'yes'},{automaticDraft:1},{code:'script'},{automaticDraft:true,knowledgeRequired:'bad'},{}])a.throws(()=>A.settings('first',patch));
 a.deepEqual(rules.read(createWorkspace(aa).view('first')),expect);a.deepEqual(rules.read(A.view('second')),initial);a.deepEqual(rules.read(B.view('first')),initial);
});
test('reception mode derives from autoReply and automaticDraft',()=>{
 a.equal(rules.modeOf({replyPreferences:{autoReply:true,automaticDraft:false}}),'auto');
 a.equal(rules.modeOf({replyPreferences:{autoReply:false,automaticDraft:true}}),'assist');
 a.equal(rules.modeOf({replyPreferences:{autoReply:false,automaticDraft:false}}),'manual');
 a.equal(rules.modeOf(rules.read({})),'assist');
});
test('knowledge-required actually withholds an unsupported or conflicting draft without remote call; verified facts work',async()=>{
 const item={id:'a',title:'面料',body:'棉。',tags:['面料']},make=async(q,k,strict)=>draft({messages:[{role:'buyer',text:q}],knowledge:k,allowCloud:false,knowledgeRequired:strict});
 for(const [q,k] of [['你好',[]],['面料',[item,{...item,id:'b',body:'亚麻。'}]],['退款',[item]]]){
  const d=await make(q,k,true);a.equal(d.text,'');a.equal(d.source,'verification');}
 a.match((await make('请问面料？',[item],true)).text,/棉/);a.ok((await make('你好',[],false)).text);
});
