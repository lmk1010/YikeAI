'use strict';
// 拼多多真实客服页结构的内存复刻（2026-12-14 在线标定，已去除真实标识），供多个测试共用。
// 会话行无 data-uid，原生标识是 data-random="<uid>-0-<列表>"；行要先 mousedown 再 click 才会切换；
// middlePanel.currentUid 是当前会话；消息行 ul.msg-list > li.onemsg#middlePanel_list_<msg_id>，消息组件根带 currentuid；
// 「发送」按钮丢弃非用户点击，输入框回车发送。只用 JSDOM，不连任何真实页面。
const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const adapter=fs.readFileSync(path.join(__dirname,'../src/injected/pdd.js'),'utf8');
const presets=require('../src/injected/presets.json').pdd;
const UID='1234567890',OTHER='2222222222',ALL_UID='3333333333';
function rowHtml(uid,list,name,last){
 return `<li class="chat-item"><div class="chat-item-box transition un-watch" data-move-dom="true" data-random="${uid}-0-${list}">`+
  `<div class="chat-portrait"><img class="chat-portrait"></div><div class="chat-detail"><div class="chat-nickname"><span class="nickname-span">${name}</span></div>`+
  `<div class="bottom-message"><p class="chat-message-content">${last}</p></div></div><div class="chat-time"><p class="item-note">01:42</p></div></div></li>`;
}
function page(t,{renderDelay=60,otherWaiting=false,allOnly=false,behindLoadMore=false,churning=false}={}){
 const msgs=[
  {msg_id:'1765640000001',from:{role:'user',uid:UID},to:{role:'mall_cs'},type:0,content:'1',status:'read'},
  {msg_id:'1765640000002',from:{role:'mall_cs'},to:{role:'user',uid:UID},type:0,content:'您好，在的',status:'read'},
  {msg_id:'1765640000003',from:{role:'user',uid:UID},to:{role:'mall_cs'},type:0,content:'这款有现货吗',status:'unread'}
 ];
 const otherMsgs=[{msg_id:'1765640000009',from:{role:'user',uid:OTHER},to:{role:'mall_cs'},type:0,content:'别的买家',status:otherWaiting?'unread':'read'}];
 const allMsgs=[{msg_id:'1765640000030',from:{role:'user',uid:ALL_UID},to:{role:'mall_cs'},type:0,content:'全部会话里的买家',status:'read'}];
 const extraAll=allOnly&&!behindLoadMore?rowHtml(ALL_UID,'all','赵**','全部会话里的买家'):'';
 const loadMoreHtml=allOnly&&behindLoadMore?'<div class="load-more-chat">加载更多会话 »</div>':'';
 const dom=new JSDOM('<div id="app"></div><div class="chat-list-box"><div class="chat-tabs"><div class="pdd-switch active" data-tab="today"><span>今日接待</span></div><div class="pdd-switch" data-tab="all"><span>全部会话</span></div></div>'+
  '<div class="chat-list"><ul class="five-minute">'+
  rowHtml(UID,'unTimeout','杨**露','这款有现货吗')+rowHtml(OTHER,'unTimeout','王**','别的买家')+'</ul>'+
  '<div class="all-chat-list group-chat" style="display:none"><ul>'+rowHtml(UID,'all','杨**露','这款有现货吗')+extraAll+'</ul>'+loadMoreHtml+'</div></div></div>'+
  '<div id="merchantChatPanelMain" class="content"><div id="msgListContainer" class="history-box custom-scroll"><ul class="msg-list"></ul></div>'+
  '<textarea id="replyTextarea" class="custom-scroll"></textarea><div class="send-btn">发送</div></div>',{runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,d=w.document;t.after(()=>w.close());
 const state={chatList:[
  {userInfo:{uid:UID,nickname:'杨**露'},lastMessage:msgs[2],messageList:msgs,unReplyTs:1765640000,unRead:1,chat_type:'cs'},
  {userInfo:{uid:OTHER,nickname:'王**'},lastMessage:otherMsgs[0],messageList:otherMsgs,unReplyTs:otherWaiting?1765640001:0,unRead:otherWaiting?1:0,chat_type:'cs'}
 ],l:{selectingChatUid:undefined}};
 if(allOnly)state.chatList.push({userInfo:{uid:ALL_UID,nickname:'赵**'},lastMessage:allMsgs[0],messageList:allMsgs,unReplyTs:0,unRead:0,chat_type:'cs'});
 d.querySelector('#app').__vue__={$store:{state}};
 const panel={$options:{name:'middlePanel'},currentUid:undefined,isMacEnv:false};
 d.querySelector('#merchantChatPanelMain').__vue__=panel;
 const ctl={state,panel,msgs,clicks:0,sendStatus:'unread',assignId:true,buttonClicks:0};
 ctl.render=uid=>{
  const chat=state.chatList.find(c=>c.userInfo.uid===uid);
  d.querySelector('ul.msg-list').innerHTML=chat.messageList.map((m,i)=>`<li class="clearfix onemsg" id="middlePanel_list_${m.msg_id}"><div class="merchantMessage">`+
   `<div class="${m.from.role==='user'?'buyer-item':'cs-item isread'}"><div index="${i}" currentuid="${uid}"><div class="msg-content"><p class="msg-content-box">${m.content}</p></div></div>`+
   `<span class="msg-time">2026年12月14日 01:42:0${i}</span><span class="copy">复制</span></div></div></li>`).join('');
 };
 function bindRow(row){
  let armed=false;
  row.addEventListener('mousedown',()=>{armed=true;});
  row.addEventListener('click',()=>{
   if(!armed)return;armed=false;ctl.clicks++;
   const random=row.getAttribute('data-random'),uid=random.split('-')[0];
   for(const r of d.querySelectorAll('div.chat-item-box')){r.classList.remove('active');r.classList.add('un-watch');}
   row.classList.add('active');row.classList.remove('un-watch');
   state.l.selectingChatUid=random;panel.currentUid=uid;
   d.querySelector('ul.msg-list').innerHTML='';
   setTimeout(()=>ctl.render(uid),renderDelay);
  });
  if(churning){
   const s=d.createElement('span');s.className='msg-state-live';const box=d.querySelector('ul.msg-list li');if(box)box.appendChild(s);
   const timer=setInterval(()=>{s.textContent=String(Math.floor(Math.random()*1e6));},25);
   setTimeout(()=>clearInterval(timer),1500);
  }
 }
 for(const row of d.querySelectorAll('div.chat-item-box'))bindRow(row);
 const loadMore=d.querySelector('.load-more-chat');
 if(loadMore)loadMore.addEventListener('click',()=>{
  loadMore.remove();
  const wrap=d.createElement('div');wrap.innerHTML=rowHtml(ALL_UID,'all','赵**','全部会话里的买家');
  const row=wrap.querySelector('div.chat-item-box');
  d.querySelector('.all-chat-list ul').appendChild(wrap.firstElementChild);
  bindRow(row);
 });
 // 页签：今日接待（默认，ul.five-minute）与全部会话（.all-chat-list）。
 for(const tab of d.querySelectorAll('.pdd-switch')){
  tab.addEventListener('click',()=>{
   const all=tab.dataset.tab==='all';
   for(const t2 of d.querySelectorAll('.pdd-switch'))t2.classList.toggle('active',t2===tab);
   d.querySelector('.all-chat-list').style.display=all?'':'none';
   d.querySelector('ul.five-minute').style.display=all?'none':'';
  });
 }
 // 真实页面：按钮丢弃 isTrusted=false 的点击；输入框回车（非 Ctrl）才走发送；发送后 selectingChatUid 清空。
 d.querySelector('.send-btn').addEventListener('click',e=>{if(!e.isTrusted){ctl.buttonClicks++;return;}send();});
 d.querySelector('#replyTextarea').addEventListener('keydown',e=>{if(e.keyCode===13&&!e.ctrlKey&&e.target.value.trim()){e.preventDefault();send();}});
 function send(){
  const box=d.querySelector('#replyTextarea'),uid=String(panel.currentUid);state.l.selectingChatUid=undefined;
  const chat=state.chatList.find(c=>c.userInfo.uid===uid);
  const m={msg_id:ctl.assignId?String(1765640000100+chat.messageList.length):undefined,from:{role:'mall_cs'},to:{role:'user',uid},type:0,content:box.value,status:ctl.sendStatus};
  chat.messageList.push(m);chat.lastMessage=m;chat.unReplyTs=0;box.value='';
  setTimeout(()=>ctl.render(uid),30);
 }
 w.__YIKE_PLATFORM='pdd';w.__YIKE_SELECTORS=presets;w.eval(adapter);
 return {w,d,sp:w.__sp,ctl};
}
module.exports={page,UID,OTHER,ALL_UID};
