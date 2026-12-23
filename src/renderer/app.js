'use strict';
let seenRows=new Set(),feedSeen={chat:null,count:0};
const $=(s,r=document)=>r.querySelector(s);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
const y=window.yike;
{const chrome=new URLSearchParams(location.search).get('chrome');document.documentElement.dataset.chrome=['mac','windows'].includes(chrome)?chrome:'native';}
const detailsWidth=matchMedia('(min-width: 1160px)');
let detailsPreference=null;
function renderDetails(){
 const expanded=detailsPreference??detailsWidth.matches;
 $('#details').hidden=!expanded;
 $('#toggle-details').setAttribute('aria-expanded',String(expanded));
}
renderDetails();
detailsWidth.addEventListener('change',renderDetails);
$('#toggle-details').onclick=()=>{detailsPreference=$('#details').hidden;renderDetails();};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('#editor').open&&!$('#inbox').hidden&&!$('#details').hidden&&!detailsWidth.matches){detailsPreference=false;renderDetails();$('#toggle-details').focus();}
});
const S={shops:[],archived:[],snapshot:{shops:[]},shop:null,chat:null,all:true,view:'duty',messages:[],drafts:new Map(),token:0,info:null,ready:false,readError:null,readOnlyOfficial:false,owner:null,workspace:null,busy:false,snapshotKey:''};
const key=(a=S.shop,b=S.chat)=>JSON.stringify([a,b]);
const draft=(k=key())=>{if(!S.drafts.has(k))S.drafts.set(k,{text:'',source:'',dirty:false});return S.drafts.get(k)};
const active=()=>S.shops.find(s=>s.id===S.shop);
const fmt=n=>new Date(n).toLocaleString('zh-CN',{hour12:false});
const platforms=()=>S.info?.platforms??[];
const pname=id=>platforms().find(p=>p.id===id)?.name??id;
function btn(label,run,extra='ghost'){
 const b=el('button','btn '+extra,label);b.type='button';b.onclick=()=>{try{Promise.resolve(run()).catch(fail)}catch(e){fail(e)}};return b;
}
function notice(text,bad=false){const n=$('#toast');n.textContent=text;n.className='toast show'+(bad?' bad':'');clearTimeout(notice.timer);notice.timer=setTimeout(()=>n.className='toast',3500);}
document.addEventListener('yike:toast',e=>{if(e.detail?.text)notice(e.detail.text,!!e.detail.bad);});
function pddIssue(e){
 const raw=String(e?.message||e||'无法读取当前会话').replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');
 const match=raw.match(/ \[((PDD-[12])\|(?:HISTORY|BACKGROUND|PREVIEW)\|(?:SHOP|VISIBLE|NONE|CHANGED)\|([A-Z_]+)\|([U01M]{6})(?:\|([U01M]{2}[U01]{3}))?)\]$/u);
 if(!match||(match[2]==='PDD-2')!==!!match[5])return {text:raw};
 const result={text:raw.slice(0,match.index),diagnostic:match[1],reason:match[3]};
 if(!match[5])return result;
 const [pane,rows,agree,link]=match[5];
 if(match[4].endsWith('0'))result.paneNote='当前没有识别到可见的消息行。';
 else if(pane==='0'&&rows==='0')result.paneNote='已识别的消息区也没有可核对的归属；请在官方后台直接处理。';
 else if(pane==='M'||rows==='M'||agree==='0')result.paneNote='消息区的归属标记有缺漏或冲突；已停止读取。';
 else if(pane==='1'&&rows==='1'&&agree==='1'&&link==='1')result.paneNote='已找到可供核对的官方页面关联，但不会用这些标记认领原记录。';
 else if(pane==='1'||rows==='1')result.paneNote='消息区有归属信息，但没有足够证据确认它属于当前买家；不会绑定旧记录。';
 return result;
}
function readableError(e){return pddIssue(e).text}
function fail(e){notice(readableError(e),true)}
function pddCopyButton(token,current){
 return btn('复制诊断信息',async()=>{
  if(!current())return;
  await y.copyPddDiagnostic(token);
  if(current())notice('已复制匿名诊断，不含聊天、订单或账号资料。');
 });
}
function currentChatRead(token,shop,id){return S.token===token&&S.shop===shop&&S.chat===id}
function chatReadFailed(token,shop,id,error){
 if(!currentChatRead(token,shop,id))return;
 S.ready=false;S.readOnlyOfficial=false;S.messages=[];S.owner=null;S.readError={token,...pddIssue(error)};renderAll();fail(error);
}
let chatRefreshSeq=0;
function refreshChatInPlace(){
 const shop=S.shop,id=S.chat,token=S.token,seq=++chatRefreshSeq;
 const current=()=>chatRefreshSeq===seq&&currentChatRead(token,shop,id);
 return y.openChat({shopId:shop,chatId:id,background:true}).then(res=>{
  if(!current())return;
  if(!res?.ok||res.chatId!==id||!Array.isArray(res.messages))throw Error(res?.error||'会话未确认');
  S.messages=res.messages;captureOwner(res,id);
  const d=draft();if(d.basedOn&&d.basedOn!==buyerContext(S.messages))d.stale=true;
  renderMessages();renderHead();
 }).catch(e=>{if(current())chatReadFailed(token,shop,id,e)});
}
const recordsUnavailable=id=>S.snapshot.shops?.some(s=>s.id===id&&s.ok===false);
function snapshot(next){window.settingsCenter?.setUnread(next.shops);const prevShops=S.snapshot?.shops;S.snapshot=next;S.snapshotKey=JSON.stringify(next.shops??[]);
 if(S.chat&&recordsUnavailable(S.shop)){S.workspace=null;S.ready=false;S.readOnlyOfficial=false;S.owner=null;S.chat=null;S.messages=[];S.token++;renderAll();return;}
 if(S.view==='inbox'){renderShops();renderChats();renderHead();
  // 官方页面会话有新来信（未读数增加）时重新读取消息，保留已编辑草稿并标记待核对。
  if(S.chat?.startsWith('live:')&&S.ready&&!S.readOnlyOfficial){const prev=prevShops?.find(x=>x.id===S.shop)?.conversations?.find(c=>c.id===S.chat),now=next.shops?.find(x=>x.id===S.shop)?.conversations?.find(c=>c.id===S.chat);
   if(now&&prev&&(now.unread||0)>(prev.unread||0))void refreshChatInPlace();}
 }
 else renderShops();
}
let portalConversation=null,officialPreviewSeq=0,officialPreviewBusy=false;
function renderOfficialPreviewAction(){
 const button=$('#pdd-read-current'),host=$('#channel-host');
 button.hidden=!(S.view==='channel'&&active()?.platform==='pdd'&&portalConversation?.shop===S.shop&&portalConversation.recovery===true);
 button.disabled=button.hidden||officialPreviewBusy||host.dataset.browserStarted!=='true'||host.dataset.channelState!=='ready'||(host.dataset.tab||'main')!=='main';
}
function clearOfficialPreview(){
 ++officialPreviewSeq;officialPreviewBusy=false;
 const dialog=$('#pdd-official-history');
 if(dialog.open)dialog.close();
 $('#pdd-official-messages').replaceChildren();renderOfficialPreviewError();
}
function renderChannel(){
 const host=$('#channel-host'),shop=active(),channel=S.view==='channel',mock=!!S.info?.mock,official=!mock&&shop&&platforms().find(p=>p.id===shop.platform)?.canOpen;
 const live=!mock&&!!shop,obscured=$('#editor').open||!!window.shopOnboarding?.isOpen(shop?.id);
 const values={shopId:shop?.id||'',platform:shop?.platform||'',active:String(!!shop&&channel),preview:String(mock),liveApproved:String(live),supported:String(mock||!!official),obscured:String(obscured)};
 for(const [k,v] of Object.entries(values))if(host.dataset[k]!==v)host.dataset[k]=v;
 $('#channel-name').textContent=shop?.name||'店铺后台';$('#channel-name').title=shop?.name||'';
 $('#channel-platform').textContent=shop?pname(shop.platform)+(recordsUnavailable(shop.id)?' · 接待记录未载入':''):'';
 $('#channel-start').hidden=true;const back=$('#wf-back-to-chat'),linked=portalConversation?.shop===S.shop&&S.snapshot.shops?.find(x=>x.id===S.shop)?.conversations?.some(z=>z.id===portalConversation.id);
 back.hidden=!(channel&&linked);back.textContent='返回接待会话';renderOfficialPreviewAction();
 $('#channel-preview').hidden=true;
 if(!shop)$('#channel-retry').hidden=true;
 if(!shop||shop.platform!=='jd'||mock){const ja=$('#channel-jd-admin');if(ja)ja.hidden=true;}
 $('#channel-empty-title').textContent=shop?'店铺后台':'还没有店铺';
 $('#channel-empty-add').hidden=!!shop;
 if(!shop)$('#channel-status').textContent='';
}
// 记住上次停留的页面与店铺（按易客账号区分），下次打开回到原处，而不是每次都回到值守。
const placeKey=()=>'yike.last-place.v1:'+(S.info?.personalScope||'');
function rememberPlace(){if(!S.info||S.view==='appearance')return;try{localStorage.setItem(placeKey(),JSON.stringify({view:S.view,shop:S.shop,all:S.all}));}catch{}}
function recallPlace(){try{const v=JSON.parse(localStorage.getItem(placeKey())||'null');return v&&typeof v==='object'?v:null;}catch{return null}}
function selectView(view){
 if(!['duty','channel','inbox','recent','knowledge','ticket','report','appearance'].includes(view))return;
 if(view!=='appearance')window.settingsCenter?.unmount();
 // Settings is its own full page: the workbench navigation steps aside and comes back on exit.
 if(view==='appearance'&&S.view!=='appearance')S.returnView=S.view||'inbox';
 document.body.classList.toggle('settings-mode',view==='appearance');
 if(S.view==='channel'&&view!=='channel')clearOfficialPreview();
 S.view=view;document.body.dataset.page=view;
 for(const t of document.querySelectorAll('[data-view]'))t.setAttribute('aria-pressed',String(t.dataset.view===view));
 $('#channel-workspace').hidden=view!=='channel';$('#inbox').hidden=view!=='inbox';$('#module').hidden=view==='channel'||view==='inbox';
 renderShops();renderChats();renderHead();
 if(view!=='channel'&&view!=='inbox')renderModule().catch(fail);
 rememberPlace();
}
function selectedChat(){return S.snapshot.shops?.find(s=>s.id===S.shop)?.conversations.find(x=>x.id===S.chat)}
function avatar(title,extra=''){
 const label=title?.trim()||'客',hues=['blue','violet','green','teal','rose','amber'];
 const mark=el('span','conv-mark '+extra,Array.from(label)[0]);mark.setAttribute('aria-hidden','true');
 mark.dataset.hue=hues[Array.from(label).reduce((n,x)=>n+x.codePointAt(0),0)%hues.length];return mark;
}
// 飞鸽能力（店铺客服状态、平台机器人、买家订单的备注与催付），见 feige-tools.js。
const feigeTools=window.yikeFeigeTools.create({y:window.yike,
 ctx:()=>({shop:S.shop,shopName:active()?.name||'',platform:active()?.platform||'',chat:S.chat,live:!!S.chat?.startsWith('live:'),ready:S.ready,mock:!!S.info?.mock,readOnly:readOnlyChat(),openPayChat:openPayChat}),
 notice,fail,confirm:(m,o)=>ykUI.confirm(m,o),form:(t,f,a,r)=>dialog(t,f,a,r),
 insertDraft:(text,meta={})=>{if(!S.chat||!S.ready)return notice('先打开会话');const d=draft();d.text=text;d.dirty=true;d.source='催付话术';d.payOrder=meta.payOrder||null;if(d.revision==null)d.revision=workflowContext().revision;persistEditedDraft();paintDraft();$('#draft').focus();}});
function renderContext(){
 const selected=active();feigeTools.update();
 $('#detail-platform').textContent=selected?pname(selected.platform):'';
 $('#detail-history').hidden=!S.ready;
 $('#detail-count').textContent=S.messages.length+' 条';
 $('#detail-delivery').textContent=S.info?.mock?'本地演示':'官方页面内发送';
 const list=$('#detail-tickets');list.replaceChildren();
 const linked=S.chat?(S.workspace?.ticket||[]).filter(t=>t.chatId===S.chat):[],relevant=linked.filter(t=>t.status!=='done');
 const allTickets=()=>{const target=conversationFor(selectedRef());if(target)void conversationAction('tickets',target).catch(fail);};
 if(!relevant.length){list.append(el('p','muted-small',S.chat?'暂无待处理事项':'选择会话后查看跟进事项'));if(linked.length)list.append(btn('查看已核对事项（'+linked.length+'）',allTickets));return;}
 for(const t of relevant.slice(0,3)){const row=btn(t.title,()=>{window.businessPages.reset();focusTicket=t.id;selectView('ticket');},'follow-item');row.title=t.title;list.append(row)}
 if(linked.length>Math.min(3,relevant.length))list.append(btn('查看此会话全部 '+linked.length+' 项',allTickets));
}
const desk=window.yikeChannelDesk.create({
 shops:()=>S.shops,archived:()=>S.archived,current:()=>S.shop,platform:pname,auth:()=>document.documentElement.dataset.authState==='authenticated',
 demo:()=>!!S.info?.mock,canBrowse:shop=>!!S.info?.mock||!!platforms().find(p=>p.id===shop.platform)?.canOpen,
 choose:chooseChannel,navigate:async(id,dest)=>{
  if(!S.shops.some(s=>s.id===id))throw Error('渠道已变更，请刷新列表。');
  if(dest==='inbox'){queueRoute='all';$('#inbox-search').value='';selectView('inbox');await switchShop(id);}
  else{$('#channel-host').dataset.browserStarted='false';selectView('channel');await chooseChannel(id);if(S.shop===id&&S.view==='channel')$('#cb-launch').click();}
 },status:id=>{const x=S.snapshot.shops?.find(z=>z.id===id);return x?{status:x.status||'offline',ai:!!x.ai,reason:typeof x.statusReason==='string'?x.statusReason:''}:null;},
 toggleAi:async id=>{const shop=S.shops.find(x=>x.id===id),rules=await y.channelRules(id),on=!rules.autoReply;
  if(on&&!await ykUI.confirm('开启「'+(shop?.name||'')+'」的 AI 接待？'+(shop?.platform==='pdd'?'\n· 仅在空闲时切换到待回复会话\n· 售后、投诉或需核对的问题转入本机人工队列':'\n· 未读会话在官方页面自动回复，新会话先发欢迎语\n· 售后、投诉和命中转人工规则的会话转人工')+'\n· 使用当前账号的易客云模型，计入套餐用量',{ok:'开启'}))return;
  await y.settings({shopId:id,autoReply:on});snapshot(await y.collect());renderShops();notice(on?'已开启 AI 接待':'已关闭 AI 接待');},
 notice,fail,refresh});
function renderShops(){desk.render();window.yikeDuty?.badge(dutyCtx());if(S.view==='duty')window.yikeDuty?.update(dutyCtx());}
function dutyCtx(){return {shops:S.shops,snapshot:S.snapshot.shops||[],drafts:S.drafts,platform:pname,report:()=>y.report(null,1),
 open:async(shop,chat)=>{queueRoute='all';$('#inbox-search').value='';S.all=true;selectView('inbox');await openChat(shop,chat);},
 openShop:async id=>{$('#channel-host').dataset.browserStarted='false';selectView('channel');await chooseChannel(id);},
 go:view=>selectView(view),current:()=>S.view==='duty'&&document.documentElement.dataset.authState==='authenticated'};}
document.addEventListener('yike:inbox-for-current-shop',()=>{
 if(!active()||document.documentElement.dataset.authState!=='authenticated')return;
 const id=S.shop;queueRoute='all';$('#inbox-search').value='';selectView('inbox');
 void switchShop(id).catch(fail);
});
let queueRoute='all',accountEpoch=0;
function conversationFor(ref){
 if(!ref||S.view!=='inbox'||document.documentElement.dataset.authState!=='authenticated')return null;
 const shop=S.snapshot.shops?.find(s=>s.id===ref.shop&&s.ok!==false),row=shop?.conversations?.find(c=>c.id===ref.id);
 return row?{...row,shop:shop.id,shopName:shop.name,shopLabel:shop.name+' · '+pname(shop.platform),platform:shop.platform,reference:shop.conversations.some(x=>x.id!==row.id&&x.title===row.title)?'编号 '+row.id.slice(-6):'',mock:!!S.info?.mock,canOpen:!!platforms().find(p=>p.id===shop.platform)?.canOpen}:null;
}
function selectedRef(){return S.chat?{shop:S.shop,id:S.chat}:null;}
// 转接给同事（飞鸽）：列出本店在线客服（不含本号），选定后在官方页面执行转接。
async function transferChat(target){
 if(!target)return notice('先打开会话');
 const {shop,id,title}=target,epoch=accountEpoch,recipient=target.shopLabel+'  /  '+title;
 const staff=await y.listStaff({shopId:shop});
 if(epoch!==accountEpoch)return;
 const online=staff.filter(x=>x.online&&!x.self);
 if(!online.length)throw Error('本店没有其他在线客服可以接手。');
 const offline=staff.filter(x=>!x.online&&!x.self).map(x=>x.name).filter(Boolean);
 dialog('转接给同事',[['staff','接收客服'+(offline.length?'（离线不可选：'+offline.slice(0,4).join('、')+(offline.length>4?' 等':'')+'）':''),'',[['','请选择'],...online.map(x=>[x.id,x.name+' · 接待 '+x.current+(x.max?'/'+x.max:'')])]]],async v=>{
  if(epoch!==accountEpoch||!conversationFor(target))throw Error('这条会话已不在当前工作台，请重新打开。');
  const to=online.find(x=>x.id===v.staff);if(!to)throw Error('请选择接收客服');
  const r=await y.transferChat({shopId:shop,chatId:id,staffId:to.id});
  snapshot(await y.collect());if(S.shop===shop&&S.view==='inbox')await syncWorkspace();renderAll();
  notice(r.transferred?'已转接给「'+to.name+'」':'已提交转接给「'+to.name+'」，请在飞鸽确认');
 },recipient);
}
const conversationMenu=window.yikeConversationActions.create({lookup:conversationFor,current:selectedRef,choose:conversationAction,notice,fail});
async function conversationAction(op,target){
 const {shop,id,shopName,title,revision=0}=target,epoch=accountEpoch,recipient=target.shopLabel+'  /  '+title+(target.reference?' · '+target.reference:'');
 const verify=()=>{if(epoch!==accountEpoch||!conversationFor(target))throw Error('这条会话已不在当前工作台，请重新打开。');};
 const update=async()=>{if(epoch!==accountEpoch)return;snapshot(await y.collect());if(S.shop===shop&&S.view==='inbox')await syncWorkspace();};
 verify();
 if(op==='open'){if(S.shop!==shop||S.chat!==id||!S.ready)await openChat(shop,id);else $('#inbox').dataset.queueOpen='false';if(S.shop===shop&&S.chat===id&&S.ready)$('#draft').focus();return;}
 if(op==='read'||op==='unread'){await y.setChatRead({shopId:shop,chatId:id,read:op==='read',revision});await update();notice(op==='read'?'已标为已读':'已标为未读，方便稍后跟进');return;}
 if(op==='store'){if(target.mock||!target.canOpen)throw Error('此渠道没有可打开的官方后台');$('#channel-host').dataset.browserStarted='false';selectView('channel');await chooseChannel(shop);if(epoch!==accountEpoch||S.view!=='channel'||S.shop!==shop)return;
  portalConversation={shop,id};renderChannel();$('#cb-launch').click();return;}
 if(op==='tickets'){S.all=false;if(S.shop!==shop)await switchShop(shop);if(epoch!==accountEpoch||S.view!=='inbox'||S.shop!==shop)return;window.businessPages.presetChat(shop,id,title);selectView('ticket');return;}
 if(op==='newTicket'){return createTicket(target);}
 if(op==='transfer')return transferChat(target);
 if(op==='exportHistory'){
  const r=await y.exportChatHistory({shopId:shop,chatId:id,format:'txt'});
  if(!r?.canceled)notice('已导出 '+Number(r?.count||0)+' 条聊天记录');
  return;
 }
 if(op==='link'){
  const workspace=await y.workspace(shop);verify();const choices=workspace.ticket.filter(t=>!t.chatId&&t.status==='pending');if(!choices.length)throw Error('没有可关联的待办，请先创建独立待办。');
  dialog('关联已有待办',[['ticket','选择本店待办','',[['','请选择待办'],...choices.map(t=>[t.id,t.title+' · '+(category.find(v=>v[0]===t.category)?.[1]||'其他')+' · '+t.id.slice(-6)])]]],async values=>{verify();const record=choices.find(t=>t.id===values.ticket);if(!record)throw Error('请选择需要关联的待办');
   await y.linkTicket({shopId:shop,chatId:id,ticketId:record.id,version:record.version||0});await update();notice('已关联。可从会话或待办返回另一侧。');},recipient);window.yikeCasePicker($('#editor select[name=ticket]'));return;
 }
 if(op==='handoff'||op==='resume'){
  const resume=op==='resume';
  dialog(resume?'恢复接待':'转人工',[['reason',resume?'人工处置说明':'转人工原因（勿填客户隐私）','','long',160]],async v=>{
   verify();await y.addRecord({shopId:shop,kind:'review',data:{chatId:id,action:op,reason:v.reason}});await update();renderHead();notice(resume?'已恢复这条会话的接待。':'已转人工，小易不会自动回复');
  },recipient);
 }
}
new MutationObserver(()=>{if(document.documentElement.dataset.authState!=='authenticated'){accountEpoch++;conversationMenu.close();clearOfficialPreview();portalConversation=null;queueRoute='all';
 for(const id of ['#wf-dialog','#editor']){const modal=$(id);if(modal?.open)modal.close('cancel');}
 for(const id of ['#editor-title','#editor-fields','#editor-error','#wf-copy','#wf-recipient','#wf-sources','#wf-note'])$(id)?.replaceChildren();window.businessPages.reset();if(!['inbox','channel'].includes(S.view))$('#module').replaceChildren();renderChats();}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-auth-state']});
function renderChats(){
 const box=$('#conversations'),q=$('#inbox-search').value.trim(),focused=document.activeElement;
 const previous=focused?.closest('#conversations .conv-entry'),previousRef=previous?{shop:previous.dataset.shop,id:previous.dataset.chat,more:focused.classList.contains('conv-more')}:null;
 const restore=()=>{conversationMenu.refresh();if(previousRef){const row=[...box.querySelectorAll('.conv-entry')].find(n=>n.dataset.shop===previousRef.shop&&n.dataset.chat===previousRef.id);const b=row?.querySelector(previousRef.more?'.conv-more':'.conv')||document.querySelector('[data-queue][aria-pressed=true]')||$('#inbox-search');if(b?.getClientRects().length)b.focus({preventScroll:true});}};
 box.replaceChildren();
 const authorized=document.documentElement.dataset.authState==='authenticated';
 const {counts,rows:list}=inboxQueue.build({shops:authorized?S.snapshot.shops:[],active:S.shop,all:S.all,query:q,route:queueRoute,drafts:S.drafts,platform:pname});
 const scopedShops=authorized?(S.snapshot.shops||[]).filter(s=>S.all||s.id===S.shop):[],missing=scopedShops.filter(s=>s.ok===false).length,unknown=missing>0&&missing===scopedShops.length;
 const issue=$('#queue-data-issue');issue.hidden=!missing;$('#queue-data-label').textContent=unknown?'接待记录未能载入，数量未知。':missing+' 个渠道的接待记录未载入，只显示已读取的会话。';
 const asCount=n=>unknown?'—':missing?'≥'+n:String(n);
 for(const button of document.querySelectorAll('[data-queue]')){
  const name=button.dataset.queue,strong=button.querySelector('strong'),v=asCount(counts[name]);if(strong.textContent!==v&&strong.textContent!==''){strong.classList.remove('bump');void strong.offsetWidth;strong.classList.add('bump');}strong.textContent=v;button.dataset.zero=String(v==='0');button.setAttribute('aria-pressed',String(queueRoute===name));
 }
 const title=({all:'全部会话',unread:'未读会话',review:'待核对草稿',handoff:'人工队列'})[queueRoute];
 $('#queue-results').replaceChildren(document.createTextNode(title+' · '),Object.assign(el('span','',asCount(list.length)),{id:'queue-count'}));
 $('#queue-clear').hidden=!q&&queueRoute==='all';
 if(!authorized){conversationMenu.close();return;}
 if(!list.length){
  if(unknown){box.append(el('p','queue-empty','未读取到记录，不代表没有会话。'));restore();return;}
  const message=q?'没有匹配的结果':queueRoute==='handoff'?'没有待人工的会话':queueRoute==='review'?'没有待核草稿':queueRoute==='unread'?'没有未读会话':S.info?.mock?'还没有会话':(S.snapshot?.shops||[]).some(x=>x.live)?'暂无会话，买家发来消息后会出现在这里':'登录店铺后，会话会出现在这里';
  {const empty=el('div','queue-empty-state');empty.append(el('p','queue-empty',message));box.append(empty);}restore();return;
 }
 const nextRows=new Set();queueMicrotask(()=>{seenRows=nextRows;});
 for(const c of list){
  const selected=S.shop===c.shop&&S.chat===c.id;
  const b=btn('',()=>openChat(c.shop,c.id),'conv'+(selected?' active':''));
  b.setAttribute('aria-current',String(selected));const plat=S.shops.find(x=>x.id===c.shop)?.platform,mark=plat&&window.channelIdentity?window.channelIdentity.badge(plat):avatar(c.title);mark.classList.add('conv-mark','conv-logo');
  const body=el('span','conv-body'),ttl=el('span','conv-title',c.title);
  // 同一店铺里有重名买家时，在列表上直接标出会话编号，避免两个会话看起来一模一样。
  const dup=S.snapshot.shops?.find(x=>x.id===c.shop)?.conversations?.some(x=>x.id!==c.id&&x.title===c.title);
  if(dup){const ref=el('small','conv-ref','会话 '+String(c.id).slice(-4));ref.title='同名买家的不同会话，按编号区分';ttl.append(ref);}
  // 接待归属：他人接待中 = 飞鸽已分给店里其他客服号（人工在接），本号只读；我们接待 = 分给了本客户端登录的客服号。
  if(c.live){const verified=selected&&S.ready&&S.readOnlyOfficial,uncertain=c.identityConfirmed===false,other=!uncertain&&c.owner==='other',ended=!uncertain&&!other&&c.closed===true,tag=el('small','conv-live'+(other?' conv-other':ended?' conv-ended':''),verified?'已核对 · 仅查看':uncertain?'身份待核对':other?'他人接待中':ended?'已结束':'我们接待');tag.title=verified?'已核对当前官方消息区，请在官方页面回复':uncertain?'未能唯一核对买家，不开放读取或发送':other?(c.ownerNote||'其他客服正在服务该用户')+'。本号只能查看，不会自动回复。':ended?'飞鸽「最近联系」里已结束的会话，可以查看聊天记录。':'由本客户端登录的客服号接待';ttl.append(tag);}body.append(ttl,el('span','conv-last',(c.handoff?'待人工 · ':'')+(c.live&&c.owner==='other'?'人工接待中 · ':'')+(c.last||'暂无消息')));
  if(S.all&&S.shops.length>1)body.append(el('span','queue-source',c.shopName));
  b.title=c.title+' · '+c.shopName;
  b.append(mark,body);if(c.unread){const badge=el('span','badge',c.unread>99?'99+':String(c.unread));badge.setAttribute('aria-label',c.unread+' 条未读');b.append(badge)}else if(c.unreadReminder){const dot=el('span','conv-reminder');dot.setAttribute('role','img');dot.setAttribute('aria-label','手动标为未读');dot.title='手动标为未读';b.append(dot);}
  {const row=conversationMenu.wrap(b,c,selected),rk=c.shop+'|'+c.id;if(seenRows.size&&!seenRows.has(rk))row.classList?.add('is-new');nextRows.add(rk);box.append(row);}
 }restore();
}
// 当前打开的会话是否被店里其他客服号接待（只认与当前会话一致的结果，切会话/店铺后自动失效）。
const ownedByOther=()=>selectedChat()?.owner==='other'||(S.owner?.owner==='other'&&S.owner.chat===S.chat);
// 已结束（飞鸽「最近联系」）：可以看聊天记录，不能回复。
const chatClosed=()=>selectedChat()?.closed===true||(S.owner?.closed===true&&S.owner.chat===S.chat);
const readOnlyChat=()=>S.readOnlyOfficial||ownedByOther()||chatClosed();
function captureOwner(res,id){S.owner=res.owner==='other'?{chat:id,owner:'other',ownerNote:res.ownerNote||''}:res.closed?{chat:id,owner:'self',closed:true}:null;}
const messageFeed=$('#messages');
let keepLatestVisible=true,lastFeedKey=null;
messageFeed.addEventListener('scroll',()=>{keepLatestVisible=messageFeed.scrollHeight-messageFeed.clientHeight-messageFeed.scrollTop<4;},{passive:true});
new ResizeObserver(()=>{if(keepLatestVisible&&messageFeed.clientHeight)messageFeed.scrollTop=messageFeed.scrollHeight;}).observe(messageFeed);
function renderMessages(){const box=messageFeed,k=key(),stay=lastFeedKey!==k||keepLatestVisible,at=box.scrollTop;lastFeedKey=k;keepLatestVisible=stay;box.replaceChildren();
 if(!S.chat){const state=el('div','chat-empty');
  if(recordsUnavailable(S.shop)){state.append(ykUI.art('think',104),el('strong','','暂时读不到本店会话'),el('p','','原始记录已保留，可重试或切换其他店铺。'),btn('重新读取',refresh,'primary'));box.append(state);return;}
  {const next=(S.snapshot?.shops||[]).some(x=>(x.conversations||[]).some(c=>c.unread>0)),anyLive=(S.snapshot?.shops||[]).some(x=>x.live);
   const art=ykUI.art(!active()?'wave':next?'think':anyLive||S.info?.mock?'ok':'sleep',104);art.classList.add('chat-empty-art');
   const acts=el('div','chat-empty-actions');
   if(!active())acts.append(btn('添加店铺',addShop,'primary'));
   else if(next)acts.append(btn('打开下一条未读',()=>document.querySelector('#conversations .conv:has(.badge)')?.click(),'primary'));
   else if(!anyLive&&!S.info?.mock)acts.append(btn('登录店铺后台',()=>{$('#channel-host').dataset.browserStarted='false';selectView('channel');$('#cb-launch').click();},'primary'));
   state.append(art,el('strong','',!active()?'先添加店铺':next?'有未读会话':anyLive||S.info?.mock?'都处理完了':'店铺还没登录'),acts);box.append(state);return;}
}
 if(S.readError?.token===S.token){
  const {shop,chat:id,token}=S,state=el('div','chat-empty chat-read-error'),acts=el('div','chat-empty-actions');
  state.setAttribute('role','status');
  const error=S.readError,current=()=>currentChatRead(token,shop,id),resolvedByRetry=error.reason!=='ORIGINAL_REF_UNRESOLVED';
  const needsOfficial=!resolvedByRetry||['ROW_ID_MISSING','ROW_IDS_CONFLICT','ACTIVE_ROW_MISSING','ACTIVE_NOT_REQUESTED'].includes(error.reason);
  if(resolvedByRetry)acts.append(btn('重试读取',()=>{if(current())return openChat(shop,id);},needsOfficial?'ghost':'primary'));
  if(!S.info?.mock&&active()&&platforms().find(p=>p.id===active().platform)?.canOpen)
   acts.append(btn('去官方后台核对',()=>{if(!current())return;portalConversation={shop,id,recovery:active()?.platform==='pdd'};selectView('channel');renderChannel();$('#cb-launch').click();},needsOfficial?'primary':'ghost'));
  if(error.diagnostic)acts.append(pddCopyButton(error.diagnostic,current));
  const hint=active()?.platform==='pdd'?'在官方后台打开要查看的买家，再点「只查看当前会话」。如果仍失败，可复制匿名诊断。':'请核对买家和消息区后重试。核对前不能发送。';
  state.append(el('strong','','暂时读不到这条会话'),el('p','',error.text));
  if(error.paneNote)state.append(el('p','pdd-preview-context',error.paneNote));
  state.append(el('p','',hint),acts);
  box.append(state);return;
 }
 if(S.readOnlyOfficial)box.append(el('p','empty pdd-readonly-note','已核对当前官方会话，仅供查看。人工状态保持不变，请在官方后台回复。'));
 if(!ownedByOther()&&chatClosed()){const n=el('div','chat-owner-note chat-ended-note');n.setAttribute('role','status');n.append(el('strong','','已结束'),el('span','','这是「最近联系」里已结束的会话，可以查看聊天记录；买家再发消息后会回到当前会话，那时可以回复。'));box.append(n);}
 if(ownedByOther()){const n=el('div','chat-owner-note');n.setAttribute('role','status');n.append(el('strong','','他人接待中'),el('span','',(S.owner?.ownerNote||selectedChat()?.ownerNote||'其他客服正在服务该用户')+'。本号只能查看，不能回复，也不会自动接待；需要接手请让对方在飞鸽里转接给本号。'));box.append(n);}
 if(!S.messages.length){box.append(el('p','empty',S.ready?'还没有消息。':'正在读取会话…'));return;}
 const buyer=(S.readOnlyOfficial?'买家':selectedChat()?.title)||'买家',seller=active()?.name||'店铺客服';
 const feedChat=S.shop+'|'+S.chat,fresh=feedChat!==feedSeen.chat,from=fresh?Math.max(0,S.messages.length-6):feedSeen.count;feedSeen={chat:feedChat,count:S.messages.length};
 for(const [index,m] of S.messages.entries()){
  const me=m.role==='seller',b=el('div','bubble '+(me?'me':'them')),grouped=index>0&&S.messages[index-1].role===m.role;
  const who=me?seller:(m.role==='unknown'?'来源未确认':buyer), mark=avatar(who,me?'seller-avatar':'');if(me)mark.textContent='客';
  const stack=el('div','msg-stack');if(!grouped)stack.append(el('span','msg-who',me?'店铺客服':who));stack.append(el('div','bubble-text',m.text));const timestamp=Number(m.at),valid=Number.isFinite(timestamp)&&timestamp>0,live=S.chat?.startsWith('live:'),type=live?'官方页面':me?'客服':'买家',time=el('time','msg-local-time',valid?type+' · '+new Date(timestamp).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):live?type:type+' · 时间未记录');
  if(valid){time.dateTime=new Date(timestamp).toISOString();time.title=type+' · '+fmt(timestamp);}stack.append(time);
  if(grouped)b.classList.add('grouped');if(index>=from){b.classList.add('is-new');b.style.animationDelay=Math.min(index-from,5)*35+'ms';}b.append(mark,stack);box.append(b);
 }box.scrollTop=stay?box.scrollHeight:at;
}
function renderHead(){
 $('#inbox').dataset.chatSelected=String(!!S.chat);renderChannel();$('#shop-name').textContent=active()?.name??'未选择店铺';
 $('#scope-name').textContent=S.all?'全部渠道':active()?.name??'选择渠道';
 $('#scope-name').title=$('#scope-name').textContent;
 renderContext();
 const c=selectedChat();
 $('#chat-title').textContent=S.readOnlyOfficial&&S.chat?'当前官方会话 · 仅查看':(c?.title??(S.chat?'会话':'客服接待'));$('#chat-title').title=S.readOnlyOfficial?'':(c?.title||'');$('#chat-more').hidden=!c||S.readOnlyOfficial;$('#chat-shop').title=active()?.name||'';
 $('#chat-shop').textContent=active()?active().name:'';$('#chat-shop').hidden=!S.chat;
 const otherSeat=readOnlyChat(),held=workflow.held(workflowContext()),canEdit=S.ready&&!otherSeat;
 $('#composer').hidden=!S.chat||S.readOnlyOfficial;
 $('#draft').disabled=!canEdit;
 $('#insert-snippet').disabled=!canEdit;
 $('#make-ticket').disabled=!S.ready||S.readOnlyOfficial;
 $('#mode').textContent=S.info?.mock?'演示':'';
 {const pref=S.workspace?.replyPreferences||{},modeName=pref.autoReply?'自主接待':(pref.automaticDraft===false?'纯人工':'AI 辅助');
  const taken=S.chat&&Object.hasOwn(S.workspace?.takeovers||{},S.chat);
  $('#ai-mode').textContent=modeName+(taken?' · 本会话人工接管中':'')+(pref.knowledgeRequired?' · 只用知识库':'');}
 $('#send').textContent=S.info?.mock?'发送演示回复':active()?.platform==='pdd'?'核对并发送':'发送';
 {const t=$('#wf-transfer');if(t){const c=selectedChat();t.hidden=!(c?.live&&['douyin','jd','pdd'].includes(active()?.platform));t.disabled=!S.ready||S.busy||otherSeat;t.title=otherSeat?(ownedByOther()?'他人接待中，本号不能转接':'会话已结束，不能转接'):'把这位买家转给店里其他在线客服';}}
 $('#send').disabled=!S.ready||S.busy||otherSeat||held||!draft().text.trim();{const b=$('#send-image');if(b){b.hidden=!(S.chat?.startsWith('live:')&&['douyin','jd','pdd'].includes(active()?.platform));b.disabled=!S.ready||S.busy||otherSeat||held;}}{const bv=$('#send-video');if(bv){bv.hidden=!(S.chat?.startsWith('live:')&&['douyin','jd','pdd'].includes(active()?.platform));bv.disabled=!S.ready||S.busy||otherSeat||held;}}if(otherSeat)$('#send').title=S.readOnlyOfficial?'仅查看，请在官方页面处理':ownedByOther()?'他人接待中，本号不能回复':'会话已结束，买家再发消息后可以回复';else $('#send').removeAttribute('title');$('#regen').disabled=!canEdit||held||draft().generationToken===S.token;
 const partner=$('#wf-xiaotu');partner.hidden=!(S.chat?.startsWith('live:')&&platforms().find(p=>p.id===active()?.platform)?.manualXiaotu);partner.disabled=partner.hidden||$('#regen').disabled;
 const canOpen=!!active()&&!S.info?.mock&&platforms().find(p=>p.id===active()?.platform)?.canOpen;
 $('#login').hidden=!canOpen;
 $('#login-note').hidden=!active()||!!S.info?.mock||!!canOpen;
 $('#inbox-all').setAttribute('aria-pressed',S.all?'true':'false');workflow.render();
}
const draftWrites=new Map();
function saveStatus(d){const n=$('#wf-save-status');n.textContent=d.saveStatus||'';n.dataset.error=String(!!d.saveError);$('#wf-retry-save').hidden=!d.saveError||d.text.length>4000;}
// 编辑过的草稿防抖落盘；同一会话串行写入，旧结果不覆盖新编辑；失败保留现场并显示「未保存」+重试。
function persistEditedDraft(k=key()){
 const d=draft(k);if(!S.chat||k!==key())return;
 clearTimeout(d._saveTimer);d._saveTimer=setTimeout(()=>flushDraft(k),400);
}
async function flushDraft(k=key()){
 const d=S.drafts.get(k);if(!d)return;
 clearTimeout(d._saveTimer);
 const [shopId,chatId]=JSON.parse(k);
 if(d.text.length>4000){d.saveError=true;d.saveStatus='未保存：超出 4000 字，上一份已保存内容仍在。';if(k===key())saveStatus(d);return;}
 // 快照当前文本；同一会话串行写入，旧结果不覆盖新编辑。
 const payload={shopId,chatId,text:d.text,revision:d.revision??0,evidence:(d.evidence||[]).slice(0,3)};
 const seq=(draftWrites.get(k)||0)+1;draftWrites.set(k,seq);
 const prior=d._saving||Promise.resolve();
 d._saving=prior.then(async()=>{
  if(draftWrites.get(k)!==seq||!S.drafts.has(k))return;
  try{await y.saveDraft(payload);
   if(draftWrites.get(k)!==seq)return;
   d.saveError=false;d.saveStatus=payload.text.trim()?'草稿已保存':'';
  }catch(e){
   if(draftWrites.get(k)!==seq)return;
   d.saveError=true;d.saveStatus='未保存，请重试。';
  }
  if(k===key())saveStatus(d);
 });
 return d._saving;
}
function paintDraft(){const d=draft();saveStatus(d);$('#draft').value=S.readOnlyOfficial?'':d.text;workflow.sizeEditor();$('#draft-source').textContent=d.source;$('#draft-source').title=d.source;$('#send').disabled=!S.ready||S.busy||readOnlyChat()||!d.text.trim()||workflow.held(workflowContext());workflow.render();renderChats()}
function loadSnippets(){const s=$('#insert-snippet');s.replaceChildren(new Option('快捷话术',''));const rows=S.workspace?.snippet??[];for(const x of rows)s.append(new Option(x.title,x.id));if(!rows.length){const none=new Option('还没有快捷话术','');none.disabled=true;s.append(none);}}
async function syncWorkspace(){const id=S.shop,token=S.token;if(!id){S.workspace=null;loadSnippets();renderContext();return};const data=await y.workspace(id);if(id!==S.shop||token!==S.token)return;S.workspace=data;loadSnippets();renderContext();workflow.render();}
function renderAll(){renderShops();renderMessages();renderHead();paintDraft();loadSnippets()}
async function refresh(){const [shops,archive]=await Promise.all([y.listShops(),y.archivedShops?.()||[]]);S.shops=shops;S.archived=archive;if(!active()){S.shop=S.shops[0]?.id??null;S.chat=null;S.ready=false;S.messages=[];S.token++}renderShops();snapshot(await y.collect());if(recordsUnavailable(S.shop)){S.workspace=null;S.ready=false;S.chat=null;S.messages=[];S.token++;}else await syncWorkspace();renderAll();if(S.view!=='inbox'&&S.view!=='channel')await renderModule()}
async function switchShop(id){if(S.shop!==id){S.token++;S.chat=null;S.ready=false;S.readOnlyOfficial=false;S.owner=null;S.readError=null;S.messages=[];S.workspace=null}S.shop=id;S.all=false;rememberPlace();window.shopOnboarding?.syncActiveShop(id);renderAll();if(S.view==='appearance'){await renderModule();return;}if(!recordsUnavailable(id))await syncWorkspace();if(S.view!=='inbox'&&S.view!=='channel')await renderModule()}
async function noteVisit(ref){try{await y.recentVisit(ref);}catch{if(document.documentElement.dataset.authState==='authenticated')notice('未能保存最近访问；仍可继续使用。');}}
async function chooseChannel(id){
 const channel=S.view==='channel';clearOfficialPreview();portalConversation=null;await switchShop(id);
 if(channel&&S.view==='channel'&&S.shop===id&&active())await noteVisit({kind:'channel',shopId:id});
}
function buyerContext(messages){const b=messages.filter(m=>m.role==='buyer');return JSON.stringify([b.length,b.at(-1)?.text||'']);}
async function openChat(shopId,chatId,{remember=true}={}){
 if(portalConversation?.recovery&&(portalConversation.shop!==shopId||portalConversation.id!==chatId)){clearOfficialPreview();portalConversation=null;}
 const token=++S.token;$('#inbox').dataset.queueOpen='false';S.shop=shopId;S.chat=chatId;S.ready=false;S.readOnlyOfficial=false;S.messages=[];S.owner=null;S.workspace=null;S.readError=null;renderAll();
 try{const res=await y.openChat({shopId,chatId});if(!currentChatRead(token,shopId,chatId))return;
 if(!res?.ok||res.chatId!==chatId||!Array.isArray(res.messages))throw Error(res?.error??'会话未确认');
 if(res.readOnly===true){S.messages=res.messages;S.readOnlyOfficial=true;S.ready=true;renderAll();return;}
 const data=await y.workspace(shopId);if(!currentChatRead(token,shopId,chatId))return;
 S.workspace=data;S.messages=res.messages;S.ready=true;captureOwner(res,chatId);
 const d=draft(),changed=!!d.basedOn&&d.basedOn!==buyerContext(S.messages);if(changed)d.stale=true;
 // 本机已保存的草稿优先恢复；新来信时保留原文但标记待核对，不静默当作新回答。
 if(res.savedDraft?.text&&!d.dirty){d.text=res.savedDraft.text;d.evidence=res.savedDraft.evidence||[];d.revision=res.savedDraft.revision;d.source='人工编辑';d.dirty=true;d.basedOn=buyerContext(S.messages);d.saveStatus='已恢复草稿';d.saveError=false;if(changed)d.stale=true;}
 renderAll();if(!currentChatRead(token,shopId,chatId))return;
 const c=workflowContext();
 if(!readOnlyChat()&&S.workspace?.replyPreferences?.automaticDraft!==false&&token===S.token&&(!d.text||(changed&&!d.dirty))&&!workflow.held(c)&&!workflow.taken?.(c))await generate(false);}
 catch(e){chatReadFailed(token,shopId,chatId,e)}
}
function renderOfficialPreviewError(error,current){
 const box=$('#pdd-preview-error');
 box.replaceChildren();box.hidden=!error;
 if(!error)return;
 const issue=pddIssue(error);
 const details=el('div','pdd-preview-details');details.append(el('p','',issue.text));
 if(issue.paneNote)details.append(el('p','pdd-preview-context',issue.paneNote));
 box.append(details);
 if(issue.diagnostic)box.append(pddCopyButton(issue.diagnostic,current));
}
async function previewCurrentOfficialChat(){
 const ref=portalConversation,host=$('#channel-host'),shop=active(),dialog=$('#pdd-official-history'),messages=$('#pdd-official-messages');
 if(!ref?.recovery||S.view!=='channel'||ref.shop!==shop?.id||shop.platform!=='pdd'||host.dataset.browserStarted!=='true'||host.dataset.channelState!=='ready'||officialPreviewBusy||dialog.open)return;
 const seq=++officialPreviewSeq,token=S.token,epoch=accountEpoch;
 const current=()=>seq===officialPreviewSeq&&S.token===token&&accountEpoch===epoch&&S.view==='channel'&&S.shop===shop.id&&portalConversation===ref;
 officialPreviewBusy=true;renderOfficialPreviewAction();renderOfficialPreviewError();
 try{
  const res=await y.previewOfficialChat({shopId:shop.id});
  if(!current()||host.dataset.browserStarted!=='true'||host.dataset.channelState!=='ready')return;
  if(res?.stale)throw Error('当前显示的拼多多页面已切换，请重新打开会话后再试。 [PDD-1|PREVIEW|CHANGED|VIEW_CHANGED|UUUUUU]');
  if(!res?.ok||res.shopId!==shop.id||!Array.isArray(res.messages))throw Error('无法核对当前官方会话，未读取。');
  messages.replaceChildren();
  for(const m of res.messages){
   const item=el('li','pdd-official-message');
   item.append(el('strong','',m.role==='seller'?'店铺客服':m.role==='buyer'?'买家':'来源未确认'),el('p','',m.text));
   messages.append(item);
  }
  if(!res.messages.length)messages.append(el('li','','未读取到可显示的文字。'));
  dialog.showModal();
 }catch(e){if(current())renderOfficialPreviewError(e,current);}
 finally{if(seq===officialPreviewSeq){officialPreviewBusy=false;renderOfficialPreviewAction();const button=$('#pdd-read-current');if(!dialog.open&&!button.disabled)button.focus({preventScroll:true});}}
}
async function generate(allowRemote=true,manualProvider){
 if(!S.ready||readOnlyChat()||!S.chat)return notice('请先打开可编辑的会话');
 const shopId=S.shop,chatId=S.chat,k=key(),d=draft(k),token=S.token;
 if(d.generationToken===token)return;
 const partner=allowRemote===true&&manualProvider==='xiaotu';
 if(partner){
  if(!platforms().find(p=>p.id===active()?.platform)?.manualXiaotu||!S.chat.startsWith('live:')||workflow.held(workflowContext()))return;
  const detail='将把经脱敏处理的当前会话、匹配知识和必要商品信息交给小途，只生成草稿，不向买家发送。'+(d.dirty?'新草稿将覆盖已编辑的内容。':'');
  if(!await ykUI.confirm(detail,{ok:'用小途起草'}))return;
 }else if(allowRemote&&d.dirty&&!await ykUI.confirm('重新生成会覆盖已编辑的草稿',{ok:'重新生成'}))return;
 if(d.generationToken===token||!currentChatRead(token,shopId,chatId)||!S.ready||readOnlyChat()||(partner&&workflow.held(workflowContext())))return;
 const text=d.text,basedOn=buyerContext(S.messages),requestId=Symbol(),revision=workflowContext().revision;d.generation=requestId;d.generationToken=token;renderHead();d.source='正在生成…';$('#draft-source').textContent=d.source;
 try{const r=await y.draft({shopId,chatId,allowRemote,...(partner?{manualProvider:'xiaotu'}:{})});if(draft(k)!==d||d.text!==text||d.generation!==requestId||S.token!==token)return;
 if(r.source==='verification'){d.triage=r.triage;d.source=r.notice;if(!d.dirty){d.text='';d.evidence=[];d.basedOn=basedOn;}paintDraft();return;}
 const replacing=d.dirty;d.payOrder=null;d.text=r.text;d.revision=revision;d.reviewedText=null;d.dirty=false;d.basedOn=basedOn;d.stale=false;d.evidence=r.evidence||[];d.triage=r.triage||null;d.source=(r.source==='welcome'?'本店欢迎语':r.source==='model'?(r.model==='小途'?'小途草稿':'AI 草稿'):r.source==='knowledge'?'商品知识草稿':'话术模板')+(r.references?.length?' · '+r.references.join('、'):'')+(r.notice?' · '+r.notice:'');
 if(S.token===token){if(replacing){persistEditedDraft();}paintDraft();}}
 catch(e){if(d.generation!==requestId)return;d.source='生成失败';if(S.token===token){paintDraft();fail(e)}}finally{if(d.generation===requestId){delete d.generationToken;if(S.token===token)renderHead();}}
}
function workflowContext(){
 const current=S.workspace?.chat?.find(r=>'manual:'+r.id===S.chat),revision=current?.revision||0;
 return {current,live:!!S.chat?.startsWith('live:'),manual:false,canOpen:!!platforms().find(p=>p.id===active()?.platform)?.canOpen,revision,shop:S.shop,shopName:active()?.name??'',chat:S.chat,selected:selectedChat(),workspace:S.workspace,draft:draft(),mock:S.info?.mock,ready:S.ready&&!readOnlyChat(),busy:S.busy,token:S.token};
}
async function recordFlow(c,action,fields={}){
 return y.addRecord({shopId:c.shop,kind:'review',data:{chatId:c.chat,action,...fields}});
}
// 全店催付：打开对应买家会话并把催付话术放进输入框，由人确认后发送。
async function openPayChat(shopId,chatId,orderId,text){
 if(!shopId||!chatId)return;
 if(S.shop!==shopId)await switchShop(shopId);queueRoute='all';$('#inbox-search').value='';S.all=true;selectView('inbox');
 await openChat(shopId,chatId);
 if(S.shop===shopId&&S.chat===chatId&&S.ready){const d=draft();d.text=text;d.dirty=true;d.source='催付话术';d.payOrder=orderId||null;if(d.revision==null)d.revision=workflowContext().revision;persistEditedDraft();paintDraft();$('#draft').focus();notice('催付话术已放进输入框，确认后发送');}
}
// 发图片：主进程弹出系统文件选择，读文件并经官方页面发送；渲染端不接触文件路径。
async function sendImage(){
 if(!S.ready||readOnlyChat()||!S.chat?.startsWith('live:')||S.busy)return;
 const shopId=S.shop,chatId=S.chat,token=S.token,c=workflowContext();if(workflow.held(c))return notice('此会话已转人工，请先恢复接待。');
 S.busy=true;renderHead();
 try{const r=await y.sendImage({shopId,chatId});if(r?.canceled)return;if(!r?.ok)throw Error(r?.error||'图片未发送');
  notice(r.delivered?'图片已送达买家。':'图片已发送。');
  if(token===S.token)await refreshChatInPlace();
 }catch(e){notice(e.message||'图片未发送',true)}finally{S.busy=false;renderHead();}
}
async function sendVideo(){
 if(!S.ready||readOnlyChat()||!S.chat?.startsWith('live:')||S.busy)return;
 const shopId=S.shop,chatId=S.chat,token=S.token,c=workflowContext();if(workflow.held(c))return notice('此会话已转人工，请先恢复接待。');
 S.busy=true;renderHead();
 try{const r=await y.sendVideo({shopId,chatId});if(r?.canceled)return;if(!r?.ok)throw Error(r?.error||'视频未发送');
  notice(r.delivered?'视频已送达买家。':'视频已发送。');
  if(token===S.token)await refreshChatInPlace();
 }catch(e){notice(e.message||'视频未发送',true)}finally{S.busy=false;renderHead();}
}
async function send(){
 if(!S.ready||readOnlyChat()||!S.chat||S.busy)return;
 const shopId=S.shop,chatId=S.chat,k=key(),token=S.token,text=draft(k).text.trim();if(!text)return notice('请先填写回复');if(draft(k).text.length>4000)return notice('回复最多 4000 字，请缩短后再确认。',true);
 const c=workflowContext();if(workflow.held(c))return notice('此会话已转人工，请先恢复接待。');
 const tail=active()?.platform==='pdd'&&S.messages.at(-1),pddTail=tail?{id:tail.id,role:tail.role,text:tail.text}:undefined;
 S.busy=true;renderHead();
 // 不再弹「确认回复」：草稿就在输入框里，人已看过；拼多多投递前还会核对会话末条未变化。
 try{if(token!==S.token||k!==key()||text!==draft(k).text.trim()||S.view!=='inbox')return notice('会话或草稿已变化，请重新核对。');
 await recordFlow(c,'reviewed',{edited:!!c.draft.dirty,sources:(c.draft.evidence||[]).map(x=>x.title)});
 if(token!==S.token||k!==key()||text!==draft(k).text.trim()||S.view!=='inbox')return notice('目标会话已变化，未投递。');
  const r=await y.send({shopId,chatId,text,revision:c.revision,pddTail});if(r?.skipped)throw Error(r.error||'未发送');if(!r?.ok)throw Error((r?.error||'未确认')+'。请先核对原会话，不要重复提交');
  if(!r.confirmed)throw Error('官方页面未回显这条回复。请先核对原会话，不要重复提交');
 // 催付话术发出去了才记「已催付」（同一订单 24 小时内不重复提示）。
 if(draft(k).payOrder&&draft(k).text.trim()===text)void y.payMark({shopId,orderId:draft(k).payOrder}).catch(()=>{});
 if(draft(k).text.trim()===text){await flushDraft(k).catch(()=>{});S.drafts.delete(k);draftWrites.delete(k);try{await y.saveDraft({shopId,chatId,text:'',revision:c.revision})}catch{}}
 if(token===S.token){await refreshChatInPlace();if(token===S.token&&S.ready)paintDraft();}
 notice(r.mode==='live'?'已发送':'演示：已发送');}
 catch(e){fail(e)}finally{S.busy=false;renderChats();if(S.shop===shopId){try{await syncWorkspace()}catch(e){fail(e)}}renderHead()}
}
function dialog(title,fields,action,recipient=''){
 const requestId=crypto.randomUUID();let submitting=false;const primaryBtn=$('#editor-form .editor-foot .btn.primary');if(primaryBtn){primaryBtn.disabled=false;primaryBtn.textContent='保存';}
 const d=$('#editor'),f=$('#editor-form'),container=$('#editor-fields');$('#editor-title').textContent=title;$('#editor-error').textContent='';container.replaceChildren();if(recipient){const info=el('p','conv-dialog-target',recipient);container.append(info);}
 for(const [name,label,value,options,limit] of fields){const l=el('label','field'), caption=el('span','',label);let input;
  if(Array.isArray(options)){input=el('select');for(const [k,v] of options)input.append(new Option(v,k));}
  else input=el(options==='long'?'textarea':'input');
  input.name=name;input.setAttribute('aria-label',label);input.required=options!=='optional';input.value=value||'';if(input.tagName!=='SELECT')input.maxLength=limit??(options==='long'?4000:100);l.append(caption,input);
  if(options==='long'||name==='tags'){const span=el('small','business-field-hint');span.id='editor-hint-'+name;input.setAttribute('aria-describedby',span.id);
   const refreshHint=()=>{if(name==='tags'){const tags=[...new Set(input.value.normalize('NFKC').split(/[,，、\s]+/u).filter(Boolean))];const issue=tags.length>12?'最多 12 个关键词':tags.some(x=>Array.from(x).length>40)?'每个关键词最多 40 字':'';input.setCustomValidity(issue);span.textContent=issue||('去重后 '+tags.length+' / 12 个');}
    else span.textContent=(input.maxLength-input.value.length)+' 字可用';};input.addEventListener('input',refreshHint);refreshHint();l.append(span);}
  container.append(l);}
 let composing=false,compositionEnded=-Infinity;
 f._imeListeners?.abort();const listeners=new AbortController();f._imeListeners=listeners;
 f.addEventListener('compositionstart',()=>{composing=true;},{signal:listeners.signal});f.addEventListener('compositionend',()=>{composing=false;compositionEnded=performance.now();},{signal:listeners.signal});
 // Candidate selection is not an instruction to save/close the surrounding dialog.
 d.oncancel=e=>{if(composing||performance.now()-compositionEnded<80)e.preventDefault();};
 f.onkeydown=e=>{if(!composing&&!e.isComposing&&e.key==='Enter'&&e.target.tagName!=='TEXTAREA'&&performance.now()-compositionEnded<80)e.preventDefault();};
 f.onsubmit=async e=>{e.preventDefault();if(submitting||composing||(!e.submitter&&performance.now()-compositionEnded<80))return;submitting=true;const save=f.querySelector('[type=submit]')||f.lastElementChild;save.disabled=true;
  try{await action(Object.fromEntries(new FormData(f)),requestId);if(f.onsubmit===handler&&d.open)d.close()}catch(e){if(f.onsubmit===handler)$('#editor-error').textContent=String(e.message||e).replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');}finally{submitting=false;if(f.onsubmit===handler)save.disabled=false}};const handler=f.onsubmit;
 $('#channel-host').dataset.obscured='true';d.showModal();container.querySelector('input:not([type=hidden]),textarea')?.focus();
}
function addShop(){
 dialog('添加店铺',[['platform','平台','pdd',platforms().map(x=>[x.id,x.name])]],async data=>{
  const s=await y.addShop(data);desk.clearFilter();S.shop=s.id;S.all=false;S.chat=null;S.ready=false;S.messages=[];S.token++;await refresh();
  const canOpen=!S.info?.mock&&platforms().find(p=>p.id===s.platform)?.canOpen;
  if(canOpen){
   $('#channel-host').dataset.browserStarted='false';selectView('channel');await chooseChannel(s.id);$('#cb-launch')?.click();
   notice('请登录官方后台，登录成功后将自动识别真实店名');
  }else notice('已添加店铺');
 });
 const submitBtn=$('#editor-form .editor-foot .btn.primary');if(submitBtn)submitBtn.textContent=S.info?.mock?'添加':'去登录';
 window.channelIdentity.enhance($('#editor-fields select[name=platform]'),platforms(),{demo:!!S.info?.mock});
}
const category=[['refund','退款／换货'],['shipping','补发／物流'],['address','修改地址'],['other','其他']];
async function createTicket(target=null){if(!active())return notice('请先添加店铺');const ref=target&&typeof target.shop==='string'&&typeof target.id==='string'?target:null;
 const id=ref?ref.shop:S.shop,chatId=ref?ref.id:S.view==='inbox'?S.chat:null,originView=S.view,epoch=accountEpoch;
 let defaultCategory=S.workspace?.replyPreferences?.ticketCategory||'other';if(ref&&S.shop!==id){try{defaultCategory=(await y.channelRules?.(id))?.ticketCategory||'other';}catch(e){return fail(e);}if(epoch!==accountEpoch||!conversationFor(ref)||$('#editor').open)return;}
 dialog('新建工单',[['title','事项名称',''],['category','类型',defaultCategory,category],['body','核对事项（不要填地址或付款凭据）','','long',3000]],async(data,requestId)=>{
  if(epoch!==accountEpoch||S.view!==originView||(ref?!conversationFor(ref):(S.shop!==id||(chatId&&S.chat!==chatId))))throw Error('店铺或会话已切换，请重新打开待办');
  const saved=await y.addRecord({shopId:id,kind:'ticket',data:{...data,chatId,requestId}});notice('已记录，不会在平台执行');if(S.view!=='inbox'&&S.view!=='channel'){
   await renderModule();if(S.view==='ticket'&&S.shop===id&&!Array.from($('#module').querySelectorAll('[data-record-id]')).some(n=>n.dataset.recordId===saved.id)){
    const note=el('div','business-conversation-scope');note.setAttribute('role','status');note.append(el('span','','新待办已保存，不在当前筛选内。'),btn('查看新待办',()=>{if(S.view!=='ticket'||S.shop!==id)return;window.businessPages.preset(id,'ticket','all');focusTicket=saved.id;return renderModule();},'business-link'));$('#module .business-head')?.after(note);
   }
  }else if(S.shop===id)await syncWorkspace();
 },ref?ref.shopLabel+'  /  '+ref.title+(ref.reference?' · '+ref.reference:''):'');}
let moduleSeq=0,reportDays=7,focusTicket=null;
async function renderModule(){
 const box=$('#module'),id=S.shop,view=S.view,seq=++moduleSeq;
 if(view==='appearance'){window.settingsCenter.mount(box,{back:()=>selectView(S.returnView&&S.returnView!=='appearance'?S.returnView:'inbox'),id,shop:active()?.name||'',role:S.info?.accountRole,mock:!!S.info?.mock,model:S.info?.ai==='model',current:()=>S.shop===id&&S.view==='appearance',sync:syncWorkspace});return;}
 window.settingsCenter.unmount();box.replaceChildren();
 if(view==='recent'){
  const current=()=>S.view==='recent'&&seq===moduleSeq&&document.documentElement.dataset.authState==='authenticated';
  return window.yikeRecent.display(box,{current,fail,clear:async()=>{await y.recentClear();if(current())await renderModule();},open:async r=>{
   if(!current())return;
   if(r.kind==='chat'){queueRoute='all';$('#inbox-search').value='';S.all=false;selectView('inbox');await openChat(r.shopId,r.chatId);}
   else{const host=$('#channel-host');host.dataset.browserStarted='false';selectView('channel');await chooseChannel(r.shopId);}
  }});
 }
 if(view==='duty'){window.businessPages.reset?.();return window.yikeDuty.display(box,dutyCtx());}
 const pages=window.businessPages,current=()=>seq===moduleSeq&&S.view===view&&S.shop===id&&document.documentElement.dataset.authState==='authenticated',shop=active()?.name||'';
 if(id&&recordsUnavailable(id)){pages.problem(box,{view,shop,retry:()=>refresh().catch(fail)});return;}
 if(!id){pages.problem(box,{view,shop,missing:true,retry:()=>{if(current())addShop();}});return;}
 try{
  if(view==='report'){
   const [r,today]=await Promise.all([y.report(null,reportDays),y.report(null,1)]);if(!current())return;
   const shops=S.shops.map(x=>{const snap=S.snapshot.shops?.find(z=>z.id===x.id)||{};return {...x,platformName:pname(x.platform),status:snap.status||'offline',statusAt:snap.statusAt||null};});
   pages.analytics(box,{r,today,shops,onRange:days=>{if(current()){reportDays=days;return renderModule();}},
    drill:key=>{if(!current())return;if(key==='handoff'){queueRoute='handoff';$('#inbox-search').value='';S.all=true;selectView('inbox');}}});
   return;
  }
  await syncWorkspace();if(!current())return;
  const data=S.workspace;
  const add=(kind,title,fields)=>()=>{if(!current())return;dialog(title,fields,async(values,requestId)=>{if(!current())throw Error('店铺已切换，请重新打开录入窗口。');const saved=await y.addRecord({shopId:id,kind,data:{...values,requestId}});if(current()){focusTicket=saved?.id||null;await renderModule();if(saved?.id&&!Array.from(box.querySelectorAll('[data-record-id]')).some(n=>n.dataset.recordId===saved.id))notice('已保存。新资料不在当前筛选中，清除筛选后可查看。');}});};
  const syncSupported=!S.info?.mock&&['douyin','pdd','jd','xsd'].includes(active()?.platform);
  const syncBtn=syncSupported?btn('同步商品',async()=>{
   const b=$('#knowledge-sync-products');
   if(!current()||!b||b.disabled)return;
   b.disabled=true;b.textContent='同步中…';
   try{await y.syncProducts({shopId:id});}
   catch(err){if(current())fail(err);}
   finally{if(current()&&b.isConnected){b.disabled=false;b.textContent='同步商品';}}
  },'ghost'):null;
  if(syncBtn){
   syncBtn.id='knowledge-sync-products';syncBtn.dataset.shopId=id;
   void y.syncProductStatus?.({shopId:id}).then(st=>{
    if(!current()||!syncBtn.isConnected||st?.state!=='running')return;
    syncBtn.disabled=true;syncBtn.textContent=st.total>0?('同步中 '+st.done+'/'+st.total):'同步中…';
   }).catch(()=>{});
  }
  const pullLogBtn=syncSupported&&S.info?.localDebug===true?btn('同步日志',async()=>{
   try{await window.productPullLogUI?.open(id);}
   catch(err){if(current())fail(err);}
  },'ghost'):null;
  if(pullLogBtn)pullLogBtn.title='查看本店商品同步日志（仅本地调试）';
  const actions=view==='ticket'?[btn('新建工单',createTicket,'primary')]:[
   ...(syncBtn?[syncBtn]:[]),
   ...(pullLogBtn?[pullLogBtn]:[]),
   btn('新增商品知识',add('knowledge','新增商品知识',[['title','标题',''],['tags','关键词（逗号分隔）','','optional',500],['body','核实过的规则或商品信息','','long',3000]]),'primary'),
   btn('新增快捷话术',add('snippet','新增快捷话术',[['title','名称',''],['body','话术内容','','long',3000]]))];
  const cloudControl=view==='knowledge'?btn('本店回复规则',()=>{selectView('appearance');window.settingsCenter.open('channel')},'ghost settings-crosslink'):null;
  const guarded=cb=>async(...args)=>{if(!current())return;try{await cb(...args);}catch(e){if(current())fail(e);}};
  pages.records(box,{view,shop,id,data,actions,cloudControl,category,focusId:focusTicket,
   openChatFrom:row=>{if(!current()||!row.chatId)return;queueRoute='all';$('#inbox-search').value='';S.all=false;selectView('inbox');openChat(id,row.chatId).catch(fail);},
   edit:(kind,row)=>{if(!current())return;const fields=kind==='ticket'?[['title','事项名称',row.title],['category','类型',row.category,category],['body','核对事项（不要填地址或付款凭据）',row.body,'long',3000]]:
     [['title',kind==='snippet'?'名称':'标题',row.title],...(kind==='knowledge'?[['tags','关键词（逗号分隔）',(row.tags||[]).join('，'),'optional',500]]:[]),['body',kind==='snippet'?'话术内容':'核实过的规则或商品信息',row.body,'long',3000]];
    dialog(kind==='ticket'?'编辑工单':kind==='snippet'?'编辑快捷话术':'编辑商品知识',fields,async values=>{if(!current())throw Error('当前店铺已切换');await y.editRecord({shopId:id,kind,id:row.id,data:{...values,version:row.version||0}});if(current()){focusTicket=row.id;await renderModule();}});},

   toggle:guarded(async row=>{const reopening=row.status==='done',status=reopening?'pending':'done',name=reopening?'重开原因':'核对结果';
    dialog(reopening?'重新打开待办':'核对售后事项',[['note',name,'','long',300]],async v=>{if(!current())throw Error('店铺或页面已切换');await y.ticketStatus({shopId:id,id:row.id,status,note:v.note,version:row.version||0});if(current()){focusTicket=row.id;await renderModule();}});
   }),
   remove:guarded(async(kind,row)=>{if(!await ykUI.confirm('删除「'+row.title+'」？',{ok:'删除',danger:true}))return;await y.removeRecord({shopId:id,kind,id:row.id});if(current())await renderModule();})});focusTicket=null;
 }catch(e){if(current())pages.problem(box,{view,shop,retry:()=>renderModule().catch(fail)});}

}
async function boot(){
 // Until the platform registry and workspace have loaded, these controls have nothing valid to add.
 for(const sel of ['#add-shop','#channel-empty-add'])$(sel).disabled=true;
 workflow.start(workflowContext,{form:dialog,record:recordFlow,sync:async()=>{await syncWorkspace();snapshot(await y.collect());renderHead();},notice,fail});
 for(const button of document.querySelectorAll('[data-queue]'))button.onclick=()=>{queueRoute=queueRoute===button.dataset.queue?'all':button.dataset.queue;renderChats()};
 $('#queue-retry-data').onclick=async e=>{const b=e.currentTarget;if(b.disabled)return;b.disabled=true;try{await refresh();}catch(err){fail(err);}finally{b.disabled=false;}};
 $('#queue-clear').onclick=()=>{queueRoute='all';$('#inbox-search').value='';renderChats()};
 S.info=await y.info();window.yikeAppearance.bindAccount(S.info.personalScope);y.onState(snapshot);
 window.shopOnboarding?.init({api:y,platformName:pname,notice,onVisibilityChange:()=>renderChannel(),onDone:async()=>{await refresh();}});
 const syncKnowledgeBtn=ev=>{
  const b=$('#knowledge-sync-products');
  if(!b||b.dataset.shopId!==ev?.shopId)return;
  if(ev.state==='running'){b.disabled=true;b.textContent=ev.total>0?('同步中 '+ev.done+'/'+ev.total):'同步中…';}
  else{b.disabled=false;b.textContent='同步商品';}
 };
 y.onNotify?.(x=>{
  if(x?.type==='shop-updated')void refresh().then(()=>{window.shopOnboarding?.updateShop(x);notice('已识别店铺「'+x.name+'」');}).catch(()=>{});
  else if(x?.type==='shop-duplicate')void (async()=>{window.shopOnboarding?.dismiss(x.duplicateId);await refresh();if(S.shop===x.duplicateId&&S.shops.some(s=>s.id===x.existingId))await switchShop(x.existingId);notice('「'+x.existingName+'」已添加，已切换到原店铺并清理重复项');})().catch(()=>{});
  else if(x?.type==='shop-onboarding')void refresh().then(async()=>{
   if(!x.shopId||!S.shops.some(s=>s.id===x.shopId))return;
   if(S.shop===x.shopId||!S.shop||S.view==='channel'){
    if(S.shop!==x.shopId)await switchShop(x.shopId);
    if(S.view!=='channel')selectView('channel');
   }
   window.shopOnboarding?.open(x);
  }).catch(()=>{});
  else if(x?.type==='product-sync'){
   window.shopOnboarding?.onSyncEvent(x);
   syncKnowledgeBtn(x);
   if(x.state==='done'){
    if(S.view==='knowledge'&&S.shop===x.shopId)void renderModule().catch(()=>{});
    if(x.trigger==='manual'||x.trigger==='onboarding'||x.added>0||x.updated>0){
     const who=x.name?'「'+x.name+'」':'';
     if(x.total===0&&x.added===0)notice(who+'暂未读取到在售商品，可稍后在知识页手动同步');
     else if(x.added>0||x.updated>0)notice(who+'商品同步完成：新增 '+x.added+' 条'+(x.updated?'，更新 '+x.updated+' 条':''));
     else notice(who+'商品知识已是最新（共 '+x.total+' 件）');
    }
   }else if(x.state==='error'){
    if(x.trigger==='onboarding'&&!window.shopOnboarding?.isOpen(x.shopId)){
     notice((x.name?'「'+x.name+'」':'')+'后台商品同步失败：'+(x.error||'请稍后在知识页重试'),true);
    }
   }
  }
 });
 await refresh();
 for(const sel of ['#add-shop','#channel-empty-add']){const b=$(sel);b.onclick=addShop;b.disabled=false;}
 $('#editor').addEventListener('close',renderChannel);
 $('#wf-back-to-chat').onclick=()=>{const ref=portalConversation;if(ref&&S.shop===ref.shop){selectView('inbox');if(ref.recovery)return;if(S.shop!==ref.shop||S.chat!==ref.id||!S.ready)void openChat(ref.shop,ref.id).then(()=>{if(S.ready&&!S.readOnlyOfficial&&S.shop===ref.shop&&S.chat===ref.id)$('#draft').focus();}).catch(fail);else if(!S.readOnlyOfficial)$('#draft').focus();}};
 $('#pdd-read-current').onclick=previewCurrentOfficialChat;
 $('#pdd-official-history').addEventListener('close',()=>{$('#pdd-official-messages').replaceChildren();renderOfficialPreviewAction();});
 $('#channel-host').addEventListener('channel-collapse',()=>{clearOfficialPreview();renderOfficialPreviewAction();});
 $('#channel-preview').onclick=()=>{renderChannel()};
 $('#channel-retry').onclick=()=>{$('#channel-host').dataset.retry=String(Date.now());};
 let pendingRecentLaunch=null;
 $('#cb-launch').addEventListener('click',e=>{if(e.isTrusted&&S.view==='channel'&&active())pendingRecentLaunch=S.shop;},true);
 $('#channel-host').addEventListener('channel-status',e=>{const state=e.detail?.state;
  if(pendingRecentLaunch&&(S.view!=='channel'||S.shop!==pendingRecentLaunch||state==='error'))pendingRecentLaunch=null;
  if(pendingRecentLaunch&&state==='ready'&&e.detail?.shopId===pendingRecentLaunch){void noteVisit({kind:'channel',shopId:pendingRecentLaunch});pendingRecentLaunch=null;}
 $('#channel-retry').hidden=state!=='error';renderOfficialPreviewAction();if(!active())$('#channel-status').textContent=''});
 $('#channel-start').onclick=()=>{if(S.info.mock||!active())return;renderChannel()};
 const setQueue=open=>{$('#inbox').dataset.queueOpen=String(open);requestAnimationFrame(()=>{const target=open?$('#conversations .active')||$('#inbox-search'):$('#queue-show');if(target?.getClientRects().length)target.focus();});};
 $('#queue-show').onclick=()=>setQueue(true);$('#queue-current').onclick=()=>setQueue(false);
 $('#inbox').addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&!document.querySelector('dialog[open]')&&$('#inbox').dataset.queueOpen==='true'&&$('#queue-current').getClientRects().length){e.preventDefault();setQueue(false);}});
 $('#inbox-search').oninput=()=>{if($('#inbox-search').value.trim())$('#inbox').dataset.queueOpen='true';renderChats();};
 $('#inbox-all').onclick=()=>{S.all=!S.all;renderChats();renderHead()};
 $('#draft').onkeydown=e=>{if(workflow.editorKeys(e)){e.preventDefault();void send();}};
 $('#regen').onclick=()=>void generate(true);$('#wf-xiaotu').onclick=()=>void generate(true,'xiaotu');{const t=$('#wf-transfer');if(t)t.onclick=()=>void transferChat(conversationFor(selectedRef())).catch(fail);}$('#send').onclick=()=>void send();{const b=$('#send-image');if(b)b.onclick=()=>void sendImage();}{const bv=$('#send-video');if(bv)bv.onclick=()=>void sendVideo();}
 $('#make-ticket').onclick=createTicket;
 $('#draft').oninput=()=>{if(readOnlyChat())return;const d=draft(),before=inboxQueue.needsReview(d);d.text=$('#draft').value;d.dirty=true;if(d.revision==null)d.revision=workflowContext().revision;persistEditedDraft();if(inboxQueue.needsReview(d)!==before)renderChats();d.source='人工编辑';$('#draft-source').textContent=d.source;$('#draft-source').title=d.source;$('#send').disabled=!S.ready||S.busy||!d.text.trim();workflow.render()};
 $('#wf-retry-save').onclick=()=>{const d=draft();d.saveStatus='正在保存…';saveStatus(d);void flushDraft();};
 $('#insert-snippet').onchange=e=>{const row=S.workspace?.snippet.find(x=>x.id===e.target.value);if(row&&S.chat){const d=draft();const editor=$('#draft'),at=editor.selectionStart??d.text.length,end=editor.selectionEnd??at;const addition=(at&&d.text[at-1]!=='\n'?'\n':'')+row.body;const next=d.text.slice(0,at)+addition+d.text.slice(end);
   if(next.length>4000){e.target.value='';return notice('插入后会超过 4000 字，原草稿已保留。',true);}
   d.text=next;d.dirty=true;d.source='快捷话术';if(d.revision==null)d.revision=workflowContext().revision;persistEditedDraft();paintDraft();editor.focus();editor.setSelectionRange(at+addition.length,at+addition.length)}e.target.value=''};
 $('#refresh').onclick=()=>refresh().catch(fail);
 $('#login').onclick=()=>{if(S.info.mock||!active())return;selectView('channel')};
 $('#editor-cancel-top').onclick=()=>$('#editor').close();$('#editor-cancel').onclick=()=>$('#editor-cancel-top').click();
 for(const tab of document.querySelectorAll('[data-view]'))tab.onclick=()=>selectView(tab.dataset.view);
 { const card=$('#account-card');if(card)card.onclick=()=>{window.settingsCenter?.open('account');selectView('appearance');}; }
 const last=recallPlace();
 if(last&&S.shops.some(s=>s.id===last.shop)){const moved=last.shop!==S.shop;S.shop=last.shop;S.all=last.all===true;if(moved){await syncWorkspace().catch(()=>{});renderAll();}}
 selectView(last&&last.view&&last.view!=='appearance'?last.view:S.view);
 // 上次停在店铺后台：直接把该店官方页面显示出来（页面本身一直在后台常驻）。
 if(S.view==='channel'&&active()&&!S.info.mock&&platforms().find(p=>p.id===active().platform)?.canOpen)$('#cb-launch').click();
 const enterOfficial=async id=>{
  if(S.info.mock||!id)return;
  if(!S.shops.some(s=>s.id===id))await refresh();
  if(!S.shops.some(s=>s.id===id))return;
  await switchShop(id);selectView('channel');$('#cb-launch').click();
 };
 y.onOpenOfficial(id=>{enterOfficial(id).catch(fail)});
 if(S.info.launchShopId)await enterOfficial(S.info.launchShopId);
}
document.addEventListener('yike:authenticated',()=>boot().catch(fail),{once:true});
