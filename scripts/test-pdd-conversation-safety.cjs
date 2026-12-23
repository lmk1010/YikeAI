'use strict';
// Never connects to a platform. Synthetic, read-only receipts; real filesystem only in a new temp directory.
const {JSDOM}=require('jsdom'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const code=fs.readFileSync(path.join(__dirname,'../src/injected/pdd.js'),'utf8');
const {createWorkspace}=require('../src/main/workspace');
const tests=[],test=(title,fn)=>tests.push([title,fn]);
function rig({native=true,same=true}={}){
 const d=new JSDOM('<main id="app"></main><section id="list"></section><main id="history" data-chat-id="11"></main><textarea></textarea><button class="send">send</button>',{runScripts:'outside-only'});
 const w=d.window,doc=w.document,history=doc.querySelector('#history'),editor=doc.querySelector('textarea'),btn=doc.querySelector('button'),rows=[];
 for(const id of ['11','22']){const el=doc.createElement('div');el.className='row';if(native)el.dataset.uid=id;
  el.innerHTML='<b>Synthetic</b><i>'+(same?'hello':id)+'</i>';doc.querySelector('#list').append(el);rows.push(el);
  el.onclick=()=>{rows.forEach(n=>n.classList.remove('active'));el.classList.add('active');};}
 doc.querySelector('#app').__vue__={$store:{state:{chatList:['11','22'].map(id=>({userInfo:{uid:id,nickname:'Synthetic'},lastMessage:{content:same?'hello':id}}))}}};
 w.__YIKE_PLATFORM='pdd';w.__YIKE_SELECTORS={convItem:['.row'],convTitle:['b'],convLast:['i'],msgItem:['.msg'],input:['textarea'],sendBtn:['button.send']};
 let clicks=0,edits=0;btn.addEventListener('click',()=>clicks++);editor.addEventListener('input',()=>edits++);
 const handlers={},base=doc.addEventListener.bind(doc);doc.addEventListener=(k,fn,opts)=>{handlers[k]=fn;return base(k,fn,opts);};
 w.eval(code);const sp=w.__sp;
 const append=(role,text,id,status)=>{const n=doc.createElement('div');n.className='msg';n.dataset.role=role;n.textContent=text;if(id)n.dataset.messageId=id;if(status)n.dataset.status=status;history.append(n);return n;};
 const send=(tail={})=>sp.send({chatId:'11',text:'reply',timeoutMs:130,ticket:sp.receptionQueue().rows.find(r=>r.uid==='11'),...tail});
 if(native){rows[0].dataset.needReply='1';assert.equal(sp.open('11').ok,true);append('buyer','question','b1');}
 return {w,doc,sp,rows,editor,btn,history,append,send,clicks:()=>clicks,edits:()=>edits,human:()=>handlers.mousedown({isTrusted:true})};
}
function withRig(fn,params){return async()=>{const q=rig(params);try{await fn(q);}finally{q.w.close();}};}
const guard={onlyIfBuyerLast:true,expectLastBuyerId:'b1',expectLastBuyerText:'question'};
test('distinct IDs survive identical display name and preview',withRig(q=>assert.deepEqual(Array.from(q.sp.collect().conversations,x=>x.id),['11','22'])));
test('ambiguous row remains visible but cannot open, read or send',withRig(async q=>{const rows=q.sp.collect().conversations;assert.equal(rows.length,2);assert.notEqual(rows[0].id,rows[1].id);assert.ok(Array.from(rows).every(x=>x.identityConfirmed===false));assert.equal(q.sp.open(rows[0].id).ok,false);assert.equal(q.sp.messages().ok,false);assert.equal((await q.send()).submitted,false);assert.equal(q.edits(),0);},{native:false}));
test('lost store does not retain obsolete UID on recycled row',withRig(q=>{q.sp.collect();q.rows[0].removeAttribute('data-uid');q.doc.querySelector('#app').__vue__=null;assert.notEqual(q.sp.collect().conversations[0].id,'11');assert.equal(q.sp.open('11').ok,false);}));
test('human activity, human draft, stale buyer and switched target block before editing',withRig(async q=>{
 q.editor.value='operator typing';let r=await q.send(guard);assert.equal(r.submitted,false);assert.equal(q.editor.value,'operator typing');q.editor.value='';
 q.append('buyer','same text, different id','b2');r=await q.send(guard);assert.equal(r.submitted,false);q.history.lastChild.remove();
 q.rows[1].click();r=await q.send(guard);assert.equal(r.submitted,false);q.rows[0].click();
 q.human();r=await q.send({...guard,respectHuman:false});assert.equal(r.submitted,false);assert.equal(q.edits(),0);assert.equal(q.clicks(),0);
}));
test('background open without explicit reception opt-in and a fresh pending ticket never switches',withRig(q=>{
 q.rows[1].click();
 for(const opts of [{background:true},{background:true,autoReply:true}]) {
  assert.equal(q.sp.open('11',opts).ok,false);assert.equal(q.rows[1].classList.contains('active'),true);
 }
}));
test('edited or absent manually reviewed last message stops before edit',withRig(async q=>{const tail={id:'b1',role:'buyer',text:'question'};q.history.lastChild.textContent='changed';assert.equal((await q.send({expectTail:tail})).submitted,false);q.history.lastChild.remove();assert.equal((await q.send({expectTail:tail})).submitted,false);assert.equal(q.edits(),0);}));
test('exact new identified outgoing receipt is confirmed once',withRig(async q=>{q.btn.onclick=()=>{q.editor.value='';q.append('seller','reply','out-1','sent');};const r=await q.send(guard);assert.equal(r.confirmed,true);assert.equal(r.via,'message_receipt');assert.equal(q.clicks(),1);}));
test('clear alone, wrong text, unidentified or failed echo never confirm',withRig(async q=>{for(const kind of ['clear','wrong','unidentified','rejected','optimistic','other-thread']){q.editor.value='';q.btn.onclick=()=>{q.editor.value='';if(kind!=='clear'){const n=q.append('seller',kind==='wrong'?'unrelated':'reply',kind==='unidentified'?null:kind,kind==='optimistic'?'':kind==='rejected'?'failed':'sent');if(kind==='other-thread')n.dataset.chatId='22';}};const r=await q.send();assert.equal(r.submitted,true);assert.equal(r.confirmed,false);assert.equal(r.state,'unconfirmed');}assert.equal(q.clicks(),6);}));
test('old identical receipt, including re-render with same ID, is not new',withRig(async q=>{const old=q.append('seller','reply','old');q.btn.onclick=()=>{q.editor.value='';old.remove();q.append('seller','reply','old');};assert.equal((await q.send()).confirmed,false);}));
test('switch during receipt wait stays unknown and never replays',withRig(async q=>{q.btn.onclick=()=>{q.rows[1].click();q.append('seller','reply','other');q.editor.value='';};const r=await q.send();assert.equal(r.confirmed,false);assert.equal(r.submitted,true);assert.equal(q.clicks(),1);}));
test('late receipt after timeout cannot cause automatic replay',withRig(async q=>{q.btn.onclick=()=>{q.editor.value='';};const r=await q.send();q.append('seller','reply','late','sent');assert.equal(r.confirmed,false);assert.equal(q.clicks(),1);}));
test('messages exclude hidden panes; simultaneous, unowned or conflicting panes block before editing',withRig(async q=>{
 const other=q.doc.createElement('section');other.dataset.chatId='22';
 other.innerHTML='<div class="msg" data-role="buyer" data-message-id="private">other buyer</div>';
 q.doc.body.append(other);
 for(const hide of ['hidden','aria-hidden="true"','style="display:none"','style="visibility:hidden"','style="opacity:0"']){
  const wrapper=q.doc.createElement('div');wrapper.innerHTML='<div '+hide+'></div>';q.doc.body.append(wrapper);
  wrapper.firstChild.append(other);
  assert.deepEqual(Array.from(q.sp.messages('11').messages,m=>m.id),['b1']);
  q.doc.body.append(other);wrapper.remove();
 }
 assert.equal(q.sp.messages('11').ok,false);assert.equal(q.sp.welcomeNeeded(),false);
 assert.equal((await q.send(guard)).submitted,false);
 other.remove();q.history.removeAttribute('data-chat-id');
 assert.equal(q.sp.messages().ok,false);assert.equal((await q.send(guard)).submitted,false);
 q.history.dataset.chatId='11';q.history.firstChild.dataset.conversationId='22';
 assert.equal(q.sp.messages().ok,false);assert.equal((await q.send(guard)).submitted,false);
 assert.equal(q.edits(),0);assert.equal(q.clicks(),0);
}));
test('row changes before history render: no stale body, even when a pane is re-labelled',withRig(q=>{
 assert.equal(q.sp.messages('11').ok,true);
 assert.equal(q.sp.open('22').ok,true);assert.equal(q.sp.messages('22').ok,false);
 q.history.dataset.chatId='22';assert.equal(q.sp.messages('22').ok,false);
 q.history.replaceChildren();q.append('buyer','new question','b2');
 assert.equal(q.sp.messages('11').ok,false);
 assert.deepEqual(Array.from(q.sp.messages('22').messages,m=>m.id),['b2']);
}));
test('hidden receipts and a foreign composer cannot confirm or submit a reply',withRig(async q=>{
 q.editor.dataset.conversationId='22';assert.equal((await q.send(guard)).submitted,false);assert.equal(q.edits(),0);
 delete q.editor.dataset.conversationId;
 q.btn.onclick=()=>{q.editor.value='';const r=q.append('seller','reply','s1','sent');r.style.display='none';};
 const result=await q.send(guard);assert.equal(result.confirmed,false);assert.equal(result.submitted,true);
}));
test('stale identity, page, operator revision or buyer id in a pending ticket never touch the composer',withRig(async q=>{
 const t=q.sp.receptionQueue().rows[0];assert.equal(t.uid,'11');
 for(const delta of [{uid:'22'},{mid:'old'},{page:'prior'},{revision:t.revision-1}]){
  const r=await q.send({...guard,ticket:{...t,...delta}});assert.equal(r.submitted,false);
 }
 assert.equal(q.edits(),0);assert.equal(q.clicks(),0);
}));
for(const kind of ['hidden moved','changed tail','contradictory status','duplicate','switched twice','intervention']){
 test('receipt remains unconfirmed: '+kind,withRig(async q=>{
  const old=q.append('seller','reply','archived','sent');old.hidden=true;
  q.btn.onclick=()=>{
   q.editor.value='';
   if(kind==='hidden moved'){old.hidden=false;return;}
   const n=q.append('seller','reply','out','sent');
   if(kind==='changed tail')q.history.firstChild.dataset.messageId='foreign';
   if(kind==='contradictory status')n.dataset.sendStatus='failed';
   if(kind==='duplicate')q.append('seller','reply','out-extra','sent');
   if(kind==='switched twice'){q.sp.open('22');q.sp.open('11');}
   if(kind==='intervention')q.human();
  };
  const r=await q.send(guard);assert.equal(r.submitted,true);assert.equal(r.confirmed,false);assert.equal(r.state,'unconfirmed');
 }));
}
test('journal preserves draft/hold on unknown across restart; only operator can resume',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-pdd-receipt-'));const id='shop1',cid='live:11';
 try{const w=createWorkspace(dir);const token=w.beginPddDelivery(id,cid,'reply',true);assert.ok(token);assert.equal(w.beginPddDelivery(id,cid,'reply',true),null);assert.throws(()=>w.add(id,'review',{chatId:cid,action:'resume',reason:'checked'}));
  w.settlePddDelivery(id,cid,token,{submitted:true,confirmed:false});const restarted=createWorkspace(dir);assert.ok(restarted.handoffs(id)[cid]);assert.equal(restarted.savedDraft(id,cid).text,'reply');assert.equal(restarted.beginPddDelivery(id,cid,'reply',true),null);
  restarted.add(id,'review',{chatId:cid,action:'resume',reason:'checked in official page'});assert.equal(restarted.beginPddDelivery(id,cid,'reply',true),null,'human draft wins');
  const next=restarted.beginPddDelivery(id,cid,'reply',false,{mid:'b1',role:'buyer'});assert.ok(next);
  assert.equal(restarted.settlePddDelivery(id,cid,next,{ok:true,submitted:true,confirmed:true,via:'message_receipt',
   receipt:{uid:'11',attempt:next,mid:'b1',role:'buyer',text:'reply',outgoingId:'s1'}}),true);
  assert.equal(restarted.handoffs(id)[cid],undefined);assert.equal(restarted.savedDraft(id,cid),null);
 }finally{const file=path.join(dir,'workspace.json');if(fs.existsSync(file))fs.unlinkSync(file);fs.rmdirSync(dir);}
});
(async()=>{for(const [name,fn]of tests){await fn();console.log('PASS '+name);}console.log(tests.length+' PDD conversation safety cases passed');})().catch(e=>{console.error(e);process.exitCode=1;});
