'use strict';
const fs=require('node:fs'), path=require('node:path'), {randomUUID,createHash}=require('node:crypto');
const digest=t=>createHash('sha256').update(t).digest('hex');
function cleanTags(raw){const a=[...new Set(String(raw??'').normalize('NFKC').split(/[,，、\s]+/u).filter(Boolean))];if(a.length>12)throw Error('关键词最多 12 个');if(a.some(x=>Array.from(x).length>40))throw Error('每个关键词最多 40 字');return a;}
const labels={knowledge:'知识条目',snippet:'快捷话术',ticket:'售后事项',chat:'手动会话'};
function required(raw,min,max,name){const v=typeof raw==='string'?raw.trim():'';if(v.length<min||v.length>max)throw new Error(name+'长度不正确');return v}
function createWorkspace(dir){
 const file=path.join(dir,'workspace.json');
 function read(){
  try{const o=JSON.parse(fs.readFileSync(file,'utf8'));if(!o||!o.shops||!Array.isArray(o.events))throw Error();return o}
  catch(e){if(e.code==='ENOENT')return {shops:{},events:[]};throw new Error('本机工作记录无法读取，原文件已保留')}
 }
 function write(db){fs.mkdirSync(dir,{recursive:true,mode:0o700});const temp=file+'.'+randomUUID();try{fs.writeFileSync(temp,JSON.stringify(db,null,2),{mode:0o600});fs.renameSync(temp,file)}finally{fs.rmSync(temp,{force:true})}}
 function state(db,id){if(!/^[a-zA-Z0-9-]{1,80}$/.test(id)||['constructor','prototype','__proto__'].includes(id))throw new Error('无效店铺');return db.shops[id]??{knowledge:[],snippet:[],ticket:[],chat:[],cloud:false}}
 function view(id){return state(read(),id)}
 function mutate(id,fn){const db=read(),s=state(db,id);db.shops[id]=s;const result=fn(s,db);write(db);return result}
 const delivery=new Set(['copied','demo_sent','unconfirmed','live_sent','auto_sent','auto_welcome']);
 function roomId(x){return required(x,1,160,'会话标识')}
 function flowEvents(s){return Array.isArray(s.flowEvents)?s.flowEvents:[]}
 function handoffs(id){return view(id).handoffs||{}}
 function takeovers(id){return view(id).takeovers||{}}
 const receiptHold='投递待核对：请在官方会话核对原回复后，再决定是否恢复接待。';
 const receiptFlight=new Map();
 // 仅保存有界的、按店铺和会话区分的 ID 摘要，不把买家原话作为去重依据。
 const messageKey=(id,cid,mid)=>digest(JSON.stringify([id,cid,mid]));
 function pddHandled(id,cid,mid,state=view(id)){
  const question=messageKey(id,cid,mid);
  return (state.pddReceipts||[]).some(row=>row.question===question);
 }
 function beginPddDelivery(id,cid,text,automatic=false,proof=null){
  cid=roomId(cid); if(!cid.startsWith('live:')||typeof text!=='string'||!text.trim()||text.length>4000)throw Error('无效投递');
  const token=randomUUID(),key=id+'|'+cid;
  const accepted=mutate(id,s=>{
   if(receiptFlight.has(key)||Object.hasOwn(s.handoffs||{},cid)||Object.hasOwn(s.pddPending||{},cid))return false;
   if(proof && (typeof proof.mid!=='string'||!proof.mid||proof.mid.trim()!==proof.mid||proof.mid.length>80||
      !['buyer','seller'].includes(proof.role)||(automatic&&(proof.role!=='buyer'||pddHandled(id,cid,proof.mid,s)))))return false;
   const draft=s.drafts?.[cid]; if(draft?.text&&(automatic||draft.text.trim()!==text.trim()))return false;
   (s.handoffs??={})[cid]=receiptHold;
   if(!draft)(s.drafts??={})[cid]={text,revision:0,evidence:[],at:Date.now()};
   (s.pddPending??={})[cid]={token,created:!draft,draftAt:s.drafts[cid].at,draftHash:digest(s.drafts[cid].text),
    automatic,proof,replyHash:digest(text.replace(/\r\n/g,'\n').trim())};
   return true;
  });
  if(!accepted)return null;receiptFlight.set(key,token);return token;
 }
 function settlePddDelivery(id,cid,token,result){
  const key=id+'|'+cid;
  if(receiptFlight.get(key)!==token)return false;
  try{return mutate(id,s=>{
   const p=s.pddPending?.[cid];if(!p||p.token!==token||s.handoffs?.[cid]!==receiptHold)return false;
   // 只有点击前明确拒绝，或本次投递的完整回执才能释放。旧记录、丢失/迟到/矛盾回执留待人工核对。
   const skipped=result?.ok===false&&result.submitted===false&&result.confirmed===false&&result.skipped===true;
   if(!skipped){
    const r=result?.receipt, expected=p.proof;
    if(!expected||!r||result.ok!==true||result.confirmed!==true||result.submitted!==true||result.skipped||result.via!=='message_receipt'||
       r.attempt!==token||r.uid!==cid.slice(5)||r.mid!==expected.mid||r.role!==expected.role||
       typeof r.outgoingId!=='string'||!r.outgoingId||r.outgoingId.trim()!==r.outgoingId||r.outgoingId.length>160||r.outgoingId===r.mid||
       typeof r.text!=='string'||digest(r.text)!==p.replyHash||
       (p.automatic&&(!expected.page||r.page!==expected.page||r.revision!==expected.revision)))return false;
    const outgoing=messageKey(id,cid,r.outgoingId);
    if((s.pddReceipts||[]).some(row=>row.outgoing===outgoing))return false;
    const question=r.role==='buyer'?messageKey(id,cid,r.mid):null;
    s.pddReceipts=[...(s.pddReceipts||[]),{question,outgoing}].slice(-2048);
   }
   delete s.handoffs[cid];
   if(s.drafts?.[cid]?.at===p.draftAt && digest(s.drafts[cid].text)===p.draftHash && (!skipped || (p.created && p.automatic)))delete s.drafts[cid];
   delete s.pddPending[cid];return true;
  });}finally{receiptFlight.delete(key);}
 }
 function flowRow(s,cid,action,meta={}){
  const row={id:randomUUID(),chatId:cid,action,at:Date.now(),...meta};
  s.flowEvents=[...flowEvents(s),row].slice(-2500);return row;
 }
 function workflowLog(id,cid,action){
  if(!delivery.has(action))throw Error('无效的投递结果');
  return mutate(id,s=>flowRow(s,roomId(cid),action));
 }
 // Human delivery is an operator attestation about a local copy, never a merchant receipt.
 function manualChat(s,cid){const row=s.chat.find(c=>'manual:'+c.id===cid);if(!row)throw Error('此店铺没有这条本机会话');return row;}
 function metric(db,id,type,operationId){db.events.push({id,type,at:Date.now(),...(operationId?{operationId}:{})});db.events=db.events.filter(e=>e.at>=Date.now()-35*864e5).slice(-15000);}
 function inspectCopy(s,cid,text,revision){
  const chat=manualChat(s,cid),message=required(text,1,4000,'回复'),v=chat.revision||0;
  if(Object.hasOwn(s.handoffs||{},cid))throw Error('请先恢复接待');
  if(revision!=null&&revision!==v)throw Error('顾客有新来信，请重新打开会话并核对');
  const pending=s.pendingReplies?.[cid],hash=digest(message);
  if(pending&&(pending.revision!==v||pending.text!==message))throw Error('还有一条已复制的回复。请先标记已发送，或取消待发送');
  if(!pending&&chat.lastManualReply?.revision===v&&chat.lastManualReply.digest===hash)throw Error('同一条回复已人工标记，本机未再次复制');
  return {pending,message,revision:v,hash};
 }
 function prepareCopy(id,cid,text,rev){inspectCopy(view(id),cid,text,rev);}
 function markCopied(id,cid,text,rev){
  return mutate(id,(s,db)=>{const plan=inspectCopy(s,cid,text,rev);if(plan.pending)return {id:plan.pending.id,reused:true};
   const row=flowRow(s,cid,'copied');(s.pendingReplies??={})[cid]={id:row.id,at:row.at,revision:plan.revision,text:plan.message};
   metric(db,id,'copied',row.id);return {id:row.id};});
 }
 function confirmManualReply(id,cid,copyId){
  return mutate(id,(s,db)=>{const chat=manualChat(s,cid),pending=s.pendingReplies?.[cid];
   if(typeof copyId==='string'&&chat.lastManualReply?.copyId===copyId&&!pending)return {ok:true,unchanged:true};
   if(!pending||typeof copyId!=='string'||pending.id!==copyId)throw Error('没有对应的待发送记录，请刷新会话');
   const row=flowRow(s,cid,'manual_replied',{copyId});
   if(pending.text)chat.messages=[...chat.messages,{role:'seller',text:pending.text,at:row.at,kind:'operator-attested',copyId}].slice(-250);
   const prior=chat.lastManualReply;
   chat.lastManualReply={at:row.at,revision:pending.revision,copyId,copiedAt:pending.at,...(pending.text?{digest:digest(pending.text)}:{}),...(prior?{prior:{at:prior.at,revision:prior.revision,digest:prior.digest}}:{})};chat.updatedAt=row.at;
   if(pending.text&&chat.savedDraft?.text?.trim()===pending.text&&(chat.savedDraft.revision??0)<=pending.revision)delete chat.savedDraft;
   delete s.pendingReplies[cid];metric(db,id,'manual_replied',copyId);return {ok:true};});
 }
 function cancelPending(id,cid,copyId){
  return mutate(id,s=>{manualChat(s,cid);const current=s.pendingReplies?.[cid];
   if(!current||current.id!==copyId)throw Error('待发送记录已变化，请重新打开会话');
   delete s.pendingReplies[cid];flowRow(s,cid,'copy_cancelled',{copyId});return {ok:true};});
 }
 function undoManualReply(id,cid,copyId){
  return mutate(id,(s,db)=>{const chat=manualChat(s,cid),last=chat.lastManualReply;
   if(typeof copyId!=='string'||!last||last.copyId!==copyId||s.pendingReplies?.[cid])throw Error('只可撤销最近一次标记，请先处理当前待发送记录');
   const msg=chat.messages.find(m=>m.kind==='operator-attested'&&m.copyId===copyId);
   if(last.digest&&!msg)throw Error('原回复已超出本机历史保留范围，无法撤销');
   if(msg)chat.messages=chat.messages.filter(m=>m!==msg);
   (s.pendingReplies??={})[cid]={id:copyId,at:last.copiedAt,revision:last.revision,...(msg?{text:msg.text}:{})};
   if(last.prior)chat.lastManualReply=last.prior;else delete chat.lastManualReply;
   flowRow(s,cid,'reply_undone',{copyId});db.events=db.events.filter(e=>!(e.id===id&&e.type==='manual_replied'&&e.operationId===copyId));return {ok:true};});
 }
 function saveDraft(id,cid,raw={}){
  return mutate(id,s=>{
   // 官方页面会话（live:）没有本地消息行，草稿按会话 ID 存在 shop.drafts；手动会话仍存 chat.savedDraft。
   const live=typeof cid==='string'&&cid.startsWith('live:')&&cid.length<=160;
   const chat=live?null:manualChat(s,cid);
   if(live&&s.pddPending?.[cid]){
    if(raw.text===s.drafts?.[cid]?.text)return {saved:true};
    throw Error('投递待核对，已保留原草稿，请核对后恢复接待');
   }
   if(typeof raw.text!=='string'||raw.text.length>4000)throw Error('本机草稿最多可保存 4000 字');
   if(!raw.text.trim()){if(chat)delete chat.savedDraft;else if(s.drafts)delete s.drafts[cid];return {saved:false};}
   const revision=live?0:(chat.revision||0);
   const safeRev=Number.isSafeInteger(raw.revision)&&raw.revision>=0?Math.min(revision,raw.revision):revision;
   const refs=(Array.isArray(raw.evidence)?raw.evidence:[]).slice(0,3).filter(r=>r&&typeof r.id==='string'&&typeof r.title==='string'&&typeof r.body==='string').map(r=>({id:r.id.slice(0,80),title:r.title.slice(0,100),body:r.body.slice(0,3000)}));
   const row={text:raw.text,revision:safeRev,evidence:refs,at:Date.now()};
   if(chat)chat.savedDraft=row;else{(s.drafts??={})[cid]=row;}
   return {saved:true};});
 }
 function savedDraft(id,cid){const s=view(id);if(typeof cid==='string'&&cid.startsWith('live:'))return s.drafts?.[cid]||null;const row=s.chat.find(c=>'manual:'+c.id===cid);return row?.savedDraft||null;}
 function clearDraft(id,cid){return mutate(id,s=>{if(s.pddPending?.[cid])throw Error('投递待核对，已保留原草稿');if(typeof cid==='string'&&cid.startsWith('live:')){if(s.drafts)delete s.drafts[cid];return {ok:true};}const row=s.chat.find(c=>'manual:'+c.id===cid);if(row)delete row.savedDraft;return {ok:true};});}
 function review(id,data){
  const cid=roomId(data.chatId);
  if(['__proto__','prototype','constructor'].includes(cid))throw Error('无效会话标识');
  const allowed=new Set(['handoff','resume','reviewed','transferred','takeover','release']);if(!allowed.has(data.action))throw Error('无效的接待操作');
  return mutate(id,s=>{
   if(!/^live:/.test(cid))manualChat(s,cid);
   s.handoffs=s.handoffs||{};
   if(data.action==='handoff'){const reason=required(data.reason,1,160,'转人工原因');if(Object.hasOwn(s.handoffs,cid)&&s.handoffs[cid]!==receiptHold)throw Error('会话已进入人工队列');
    s.handoffs[cid]=reason;return flowRow(s,cid,'handoff',{reason});}
   if(data.action==='resume'){if(receiptFlight.has(id+'|'+cid))throw Error('正在等待回执，请稍后核对');if(!Object.hasOwn(s.handoffs,cid))throw Error('会话不在人工队列');const reason=required(data.reason,1,160,'人工处置说明');delete s.handoffs[cid];if(s.pddPending)delete s.pddPending[cid];return flowRow(s,cid,'resume',{reason});}
   // 人工接管：AI 自动接待暂停在此会话，人工可正常发送；交回 AI 后恢复自动接待。
   if(data.action==='takeover'){if(Object.hasOwn(s.handoffs||{},cid))throw Error('会话在人工队列中，请先恢复接待');const reason=typeof data.reason==='string'&&data.reason.trim()?data.reason.trim().slice(0,160):'人工接管';s.takeovers=s.takeovers||{};if(Object.hasOwn(s.takeovers,cid))throw Error('会话已人工接管');s.takeovers[cid]={at:Date.now(),reason};return flowRow(s,cid,'takeover',{reason});}
   if(data.action==='release'){if(!Object.hasOwn(s.takeovers||{},cid))throw Error('会话未人工接管');delete s.takeovers[cid];return flowRow(s,cid,'release',{reason:'交回 AI 接待'});}
   // 飞鸽转接成功后的留痕（主进程在官方页面确认转接后写入）。
   if(data.action==='transferred')return flowRow(s,cid,'transferred',{reason:required(data.reason,1,160,'转接说明')});
   if(Object.hasOwn(s.handoffs,cid))throw Error('请先恢复接待，再确认回复');
   const sourceTitles=Array.isArray(data.sources)?data.sources.filter(x=>typeof x==='string').slice(0,3).map(x=>x.slice(0,100)):[];
   return flowRow(s,cid,'reviewed',{sources:sourceTitles,edited:data.edited===true});
  });
 }
 function add(id,kind,data={}){
  if(kind==='review')return review(id,data);
  if(!Object.hasOwn(labels,kind))throw new Error('未知记录类型');
  return mutate(id,(s,db)=>{
   if(data.requestId){if(!/^[a-zA-Z0-9-]{12,80}$/.test(data.requestId))throw Error('录入标识无效');const prior=s[kind].find(x=>x.requestId===data.requestId);if(prior)return prior;}
   if(s[kind].length>=1000)throw new Error('记录已满，请先整理');
   const row={id:randomUUID(),...(data.requestId?{requestId:data.requestId}:{}),title:required(data.title,1,100,'标题'),createdAt:Date.now()};
   if(kind==='chat'){row.messages=[{role:'buyer',text:required(data.body,1,4000,'来信'),at:row.createdAt}];row.unread=1;metric(db,id,'import');}
   else row.body=required(data.body,1,3000,'内容');
   if(kind==='knowledge')row.tags=cleanTags(data.tags);
   if(kind==='ticket'){row.category=['refund','shipping','address','other'].includes(data.category)?data.category:'other';row.status='pending';
    // 官方页面会话（live:）没有本地消息行，按会话 ID 直接关联；手动会话仍校验存在。
    const cid=data.chatId?String(data.chatId):'';
    if(cid.startsWith('live:')){if(cid.length>160)throw Error('无效会话标识');row.chatId=cid;}
    else row.chatId=cid?('manual:'+manualChat(s,cid.startsWith('manual:')?cid:'manual:'+cid).id):null;
    metric(db,id,'ticket');}
   s[kind].unshift(row);return row;
  });
 }
 function edit(id,kind,rowId,data={}){
  if(!['knowledge','snippet','ticket'].includes(kind))throw Error('不可编辑这类记录');
  return mutate(id,s=>{const row=s[kind].find(x=>x.id===rowId);if(!row)throw Error('记录不存在');
   if(data.version!==(row.version||0))throw Error('这条记录已更新，请关闭后重开编辑');
   row.title=required(data.title,1,100,'标题');row.body=required(data.body,1,3000,'内容');
   if(kind==='knowledge')row.tags=cleanTags(data.tags);
   if(kind==='ticket'){if(!['refund','shipping','address','other'].includes(data.category))throw Error('请选择有效的类型');row.category=data.category;}
   row.version=(row.version||0)+1;row.updatedAt=Date.now();return row;});
 }
 // Linking never reparents an existing case or reopens a completed one.
 function linkTicket(id,cid,ticketId,expectedVersion){
  return mutate(id,s=>{if(!String(cid).startsWith('live:'))manualChat(s,roomId(cid));const row=s.ticket.find(t=>t.id===ticketId);
   if(!row)throw Error('本店没有此待办，请重新选择');if(row.chatId===cid)return {ok:true,unchanged:true};
   if(row.chatId)throw Error('这条待办已关联其他会话');if(row.status!=='pending')throw Error('这条待办已结单，不能关联');
   if(!Number.isSafeInteger(expectedVersion)||expectedVersion!==(row.version||0))throw Error('待办已变更，请关闭后重新选择');
   row.chatId=cid;row.updatedAt=Date.now();row.version=(row.version||0)+1;
   return {ok:true,unchanged:false};
  });
 }
 function remove(id,kind,rowId){if(!['knowledge','snippet'].includes(kind))throw new Error('这类记录不可直接删除');return mutate(id,s=>{const pos=s[kind].findIndex(x=>x.id===rowId);if(pos<0)throw new Error('记录不存在');s[kind].splice(pos,1);return {ok:true}})}
 function ticket(id,rowId,status,note,version){
  if(!['done','pending'].includes(status))throw new Error('未知处理状态');
  return mutate(id,s=>{const row=s.ticket.find(x=>x.id===rowId);if(!row)throw new Error('售后事项不存在');if(row.status===status)return row;if(version!=null&&version!==(row.version||0))throw Error('待办已更新，请重新核对');
   const text=required(note,1,300,status==='done'?'核对结果':'重开原因');row.status=status;row.version=(row.version||0)+1;row.updatedAt=Date.now();row.activity=[...(row.activity||[]),{at:row.updatedAt,status,note:text}].slice(-50);return row});
 }
 function settings(id,data){return mutate(id,s=>require('./channel-preferences').update(s,data))}
 function chat(id,cid,mark=false){
  const find=s=>{const v=s.chat.find(x=>x.id===cid);if(!v)throw new Error('会话不存在');if(mark){v.unread=0;delete v.unreadReminder;}return {ok:true,chatId:cid,messages:v.messages}};
  return mark?mutate(id,find):find(view(id));
 }
 // A manual unread marker is a follow-up reminder, not an incoming message or receipt.
 // 官方页面会话（live:）没有本地消息行，已读/提醒状态存在 shop.readState。
 function setChatRead(id,cid,readFlag,expectedRevision){
  if(typeof readFlag!=='boolean'||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('会话状态无效，请重新打开菜单');
  return mutate(id,s=>{
   if(typeof cid==='string'&&cid.startsWith('live:')){
    if(cid.length>160)throw Error('无效会话标识');
    const st=(s.readState??={})[cid]||{};
    if(readFlag){delete st.reminder;st.readRev=expectedRevision;}
    else st.reminder=true;
    s.readState[cid]=st;
    return {ok:true,unread:0,unreadReminder:st.reminder===true};
   }
   const c=manualChat(s,roomId(cid));
   if((c.revision||0)!==expectedRevision)throw Error('刚刚有新来信，请核对后再标记');
   if(readFlag){c.unread=0;delete c.unreadReminder;}
   else if(!c.unread)c.unreadReminder=true;
   return {ok:true,unread:c.unread||0,unreadReminder:c.unreadReminder===true};
  });
 }
 function liveReadState(id,cid){const s=view(id);return s.readState?.[cid]||null;}
 function append(id,cid,text,role='seller',requestId){
  return mutate(id,(s,db)=>{const v=s.chat.find(x=>x.id===cid);if(!v)throw new Error('会话不存在');if(requestId){if(typeof requestId!=='string'||!/^[a-zA-Z0-9-]{12,80}$/.test(requestId))throw Error('来信标识无效');if(v.messages.some(m=>m.requestId===requestId))return {ok:true,chatId:cid,messages:v.messages};}const msg={role:role==='buyer'?'buyer':'seller',text:required(text,1,4000,'消息'),at:Date.now(),...(requestId?{requestId}:{})};v.updatedAt=msg.at;if(msg.role==='buyer')metric(db,id,'import');v.messages=[...v.messages,msg].slice(-250);if(msg.role==='buyer'){v.unread=Math.max(0,Number(v.unread)||0)+1;v.revision=(v.revision||0)+1;}return {ok:true,chatId:cid,messages:v.messages}});
 }
 function recentChatTitles(refs){const db=read(),titles=new Map();for(const [shopId,ids] of refs){for(const c of state(db,shopId).chat){if(ids.has(c.id))titles.set(shopId+':'+c.id,c.title);}}return titles;}
 function conversations(id){const s=view(id),counts=new Map();let linkable=0;for(const t of s.ticket){if(t.chatId)counts.set(t.chatId,(counts.get(t.chatId)||0)+1);else if(t.status==='pending')linkable++;}
  return s.chat.map(c=>({id:c.id,title:c.title,last:c.messages.at(-1)?.text??'',lastAt:c.updatedAt||c.messages.at(-1)?.at||c.createdAt||0,unread:c.unread??0,unreadReminder:c.unreadReminder===true,revision:c.revision||0,linkedTickets:counts.get('manual:'+c.id)||0,linkableTickets:linkable,hasSavedDraft:!!c.savedDraft?.text,manualReplyState:s.pendingReplies?.['manual:'+c.id]?'pending':c.lastManualReply?.revision===(c.revision||0)?'replied':null}));}
 function event(id,type,value){if(!['draft','sent','unconfirmed','copied','ticket','import','auto','handoff','conv','resp'].includes(type))return;mutate(id,(_s,db)=>{db.events.push({id,type,at:Date.now(),...(Number.isFinite(value)?{v:Math.round(value)}:{})});db.events=db.events.filter(e=>e.at>=Date.now()-35*864e5).slice(-15000)})}
 function report(ids,days=7){
  if(![1,7,30].includes(days))throw Error('统计仅支持今天、近 7 天或近 30 天');
  const db=read(),counts={}, perShop={},start=new Date();start.setHours(0,0,0,0);start.setDate(start.getDate()-(days-1));
  counts.open_tickets=ids.reduce((sum,id)=>sum+state(db,id).ticket.filter(r=>r.status!=='done').length,0);
  counts.pending_replies=ids.reduce((sum,id)=>sum+Object.keys(state(db,id).pendingReplies||{}).length,0);
  // Local-midnight buckets, oldest first; DST-safe because each bucket start is computed by date arithmetic.
  const daily=Array.from({length:days},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return {day:+d,counts:{}};});
  const bucket=at=>{for(let i=daily.length-1;i>=0;i--)if(at>=daily[i].day)return daily[i];return null;};
  for(const e of db.events){if(!ids.includes(e.id)||e.at<+start)continue;counts[e.type]=(counts[e.type]??0)+1;const s=perShop[e.id]??(perShop[e.id]={});s[e.type]=(s[e.type]??0)+1;const b=bucket(e.at);if(b)b.counts[e.type]=(b.counts[e.type]??0)+1;}
  // Today by hour (reference dashboard: 今日对话趋势 全部对话 / AI 接待) and response time.
  const today=new Date();today.setHours(0,0,0,0);const hourly=Array.from({length:24},(_,h)=>({h,conv:0,auto:0}));let respSum=0,respN=0;
  for(const e of db.events){if(!ids.includes(e.id))continue;if(e.at>=+today){const b=hourly[new Date(e.at).getHours()];if(e.type==='conv')b.conv++;if(e.type==='auto')b.auto++;}
   if(e.at>=+start&&e.type==='resp'&&Number.isFinite(e.v)){respSum+=e.v;respN++;}}
  const todayCounts={};for(const e of db.events)if(ids.includes(e.id)&&e.at>=+today)todayCounts[e.type]=(todayCounts[e.type]??0)+1;
  return {days,counts,perShop,daily,hourly,today:todayCounts,avgResponseMs:respN?Math.round(respSum/respN):null,from:+start,through:Date.now(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 }
 function purgeShop(id){
  if(!/^[a-zA-Z0-9-]{1,80}$/.test(id)||['constructor','prototype','__proto__'].includes(id))throw new Error('无效店铺');
  const db=read(),had=Object.hasOwn(db.shops,id),before=db.events.length;
  if(had)delete db.shops[id];
  db.events=db.events.filter(e=>e.id!==id);
  const removed=had||db.events.length!==before;
  if(removed)write(db);
  return {ok:true,removed};
 }
 function pruneOrphans(keepIds){
  const keep=keepIds instanceof Set?keepIds:new Set(Array.isArray(keepIds)?keepIds:[]);
  const db=read();let removedShops=0;
  for(const k of Object.keys(db.shops)){if(!keep.has(k)){delete db.shops[k];removedShops++;}}
  const before=db.events.length;
  db.events=db.events.filter(e=>keep.has(e.id));
  const removedEvents=before-db.events.length;
  if(removedShops>0||removedEvents>0)write(db);
  return {ok:true,removedShops,removedEvents};
 }
 return {view,pddHandled,beginPddDelivery,settlePddDelivery,add,edit,remove,ticket,linkTicket,settings,chat,setChatRead,append,prepareCopy,markCopied,confirmManualReply,cancelPending,undoManualReply,saveDraft,savedDraft,clearDraft,liveReadState,conversations,recentChatTitles,event,report,workflowLog,handoffs,takeovers,purgeShop,pruneOrphans};
}
function rankedKnowledge(message,entries){
 const t=String(message??'').normalize('NFKC').toLowerCase();
 return entries.filter(e=>e?.enabled!==false).map(e=>{const tags=new Set([...(e.tags??[]),e.title].map(x=>String(x||'').normalize('NFKC').trim().toLowerCase()).filter(x=>x.length>=2));return {e,score:[...tags].filter(x=>t.includes(x)).reduce((a,x)=>a+x.length,0)}}).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,3);
}
function matchKnowledge(message,entries){return rankedKnowledge(message,entries).map(x=>x.e);}
module.exports={createWorkspace,matchKnowledge,rankedKnowledge};
