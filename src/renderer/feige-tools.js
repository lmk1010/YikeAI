'use strict';
// 接待资料栏里的渠道能力：店铺客服状态（在线 / 离线）、平台机器人提醒与关闭、买家订单（抖店支持备注、催付；京东只读）。
// 在已登录的抖店 / 京东官方会话里出现；写操作（切状态、关机器人、备注）都由人点按钮并确认后才提交。
window.yikeFeigeTools=(()=>{
 const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(text,cls,onclick)=>{const b=make('button','btn ghost '+(cls||''),text);b.type='button';b.onclick=onclick;return b;};
 // 按钮忙碌态：提交期间禁用并换文案，结束后恢复，避免重复点击。
 async function busy(b,label,fn){if(b.disabled)return;const text=b.textContent;b.disabled=true;b.textContent=label;try{return await fn();}finally{if(b.isConnected){b.disabled=false;b.textContent=text;}}}

 function create({y,ctx,notice,fail,confirm,form,insertDraft}){
  const shopBox=document.getElementById('detail-shop-ops'),ordersBlock=document.getElementById('detail-orders'),orderList=document.getElementById('detail-order-list');
  const scanHost=make('div','order-scan');if(ordersBlock)ordersBlock.append(scanHost);
  let statusFor='',status=null,statusSeq=0,ordersFor='',ordersSeq=0,orders=null,ordersError='',timer=null;
  const platName=p=>p==='jd'?'京麦／咚咚':p==='pdd'?'拼多多客服':'飞鸽';
  const adminName=p=>p==='jd'?'京麦后台':p==='pdd'?'拼多多商家后台':'抖店后台';
  let scanFor='',scan=null,scanError='',scanBusy=false;

  // ---------- 店铺客服状态 ----------
  async function loadStatus(force=false){
   const c=ctx();const key=c.shop&&['douyin','jd','pdd'].includes(c.platform)&&!c.mock?c.shop:'';
   if(!key){statusFor='';status=null;paintStatus();return;}
   if(!force&&key===statusFor&&status)return;
   statusFor=key;const seq=++statusSeq;
   try{const s=await y.shopStatus({shopId:key});if(seq!==statusSeq)return;status=s||null;}
   catch{if(seq!==statusSeq)return;status={supported:true,live:true,error:'暂时读不到店铺状态'};}
   paintStatus();
  }
  function paintStatus(){
   shopBox.replaceChildren();const c=ctx();
   if(!status||!status.supported||c.shop!==statusFor){shopBox.hidden=true;return;}
   shopBox.hidden=false;
   const desk=platName(c.platform),admin=adminName(c.platform);
   if(!status.live){shopBox.append(make('p','muted-small','官方后台未登录，登录后可在这里切换客服状态。'));return;}
   if(status.error){const row=make('div','shop-ops-row');row.append(make('span','muted-small',status.error),button('重试','shop-ops-btn',()=>void loadStatus(true)));shopBox.append(row);return;}
   const isBusy=c.platform==='pdd'&&(status.status==='busy'||Number(status.onlineStatus)===3);
   const row=make('div','shop-ops-row'),pill=make('span','shop-ops-state',status.online?'在线':isBusy?'小休':'离线');pill.dataset.online=String(!!status.online);
   pill.title=status.online?desk+'会给这个客服号分配新买家':isBusy?'当前处于小休状态':desk+'不会给这个客服号分配新买家';
   const label=make('span','shop-ops-label','客服状态');
   const toggle=button(status.online?'切到离线':'切到在线','shop-ops-btn',()=>void switchStatus(toggle,status.online?2:1));
   row.append(label,pill,toggle);
   if(c.platform==='pdd'&&!isBusy){const busyBtn=button('切到小休','shop-ops-btn',()=>void switchStatus(busyBtn,3));row.append(busyBtn);}
   shopBox.append(row);
   if(status.robot){
    const warn=make('div','shop-ops-warn');warn.setAttribute('role','alert');
    warn.append(make('strong','',c.platform==='jd'?'京东官方机器人开着':'抖店平台机器人开着'),make('span','','它会和易客同时回复买家，同一个问题可能答两遍。'));
    const off=button('关闭平台机器人','shop-ops-btn',()=>void closeRobot(off));warn.append(off);shopBox.append(warn);
   }
  }
  async function switchStatus(b,targetStatus){
   const c=ctx(),target=Number(targetStatus)||(status?.online?2:1);if(!c.shop)return;
   const desk=platName(c.platform),name=target===1?'在线':target===3?'小休':'离线';
   const msg=target===1?'把「'+c.shopName+'」的客服号切到在线？\n'+desk+'会开始给这个号分配新买家。':target===3?'把「'+c.shopName+'」的客服号切到小休？\n平台暂不分配新买家。':'把「'+c.shopName+'」的客服号切到离线？\n'+desk+'不再给这个号分配新买家；正在接待的会话不受影响。';
   const ok=await confirm(msg,{ok:'切到'+name});
   if(!ok)return;
   await busy(b,'切换中…',async()=>{
    try{const r=await y.setOnlineStatus({shopId:c.shop,status:target,confirm:true});
     notice(r.effective===false?'已提交，平台暂未确认，请在'+desk+'核对状态':'已切到'+name);}
    catch(e){fail(e);}
   });
   await loadStatus(true);
  }
  async function closeRobot(b){
   const c=ctx();if(!c.shop)return;
   const admin=adminName(c.platform);
   if(!await confirm('关闭「'+c.shopName+'」的平台官方机器人？\n关闭后由易客 AI 接待（或人工）回复，避免两边同时回答。可随时在'+admin+'重新打开。',{ok:'关闭机器人'}))return;
   await busy(b,'关闭中…',async()=>{
    try{const r=await y.closePlatformRobot({shopId:c.shop,confirm:true});notice(r.changed===false?'平台机器人本来就是关闭的':'已关闭平台机器人');}
    catch(e){fail(e);}
   });
   await loadStatus(true);
  }

  // ---------- 买家订单 ----------
  async function loadOrders(force=false){
   const c=ctx();const key=c.live&&['douyin','jd','pdd'].includes(c.platform)&&c.ready?c.shop+'|'+c.chat:'';
   if(!key){ordersFor='';orders=null;ordersError='';paintOrders();return;}
   if(!force&&key===ordersFor)return;
   ordersFor=key;orders=null;ordersError='';paintOrders();const seq=++ordersSeq;
   try{const r=await y.chatOrders({shopId:c.shop,chatId:c.chat});if(seq!==ordersSeq)return;orders=r?.supported?r.orders||[]:null;if(!r?.supported)ordersFor='';}
   catch(e){if(seq!==ordersSeq)return;ordersError=String(e?.message||e||'订单读取失败');}
   paintOrders();
  }
  function paintOrders(){
   orderList.replaceChildren();
   if(!ordersFor){ordersBlock.hidden=true;paintScan();return;}
   ordersBlock.hidden=false;paintScan();
   if(ordersError){const row=make('div','order-empty');row.append(make('span','',ordersError),button('重试','order-btn',()=>void loadOrders(true)));orderList.append(row);return;}
   if(!orders){orderList.append(make('p','muted-small','正在读取订单…'));return;}
   if(!orders.length){orderList.append(make('p','muted-small','这位买家在本店暂无订单。'));return;}
   const c=ctx();
   for(const o of orders){
    const card=make('article','order-card');card.dataset.unpaid=String(!!o.unpaid);
    const head=make('div','order-head');
    if(o.image){const img=make('img','order-thumb');img.src=o.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';head.append(img);}
    const title=make('div','order-title');title.append(make('strong','',o.product||'商品'),make('span','order-meta',[o.status,o.amount].filter(Boolean).join(' · ')));head.append(title);
    card.append(head);
    const idRow=make('div','order-id');idRow.append(make('span','','订单 '+o.id));
    const copy=button('复制','order-link',async()=>{try{await navigator.clipboard.writeText(o.id);notice('已复制订单号');}catch{notice('复制失败，请手动选中订单号');}});idRow.append(copy);card.append(idRow);
    if(o.remark){const r=make('p','order-remark');r.append(make('span','','备注'),document.createTextNode(o.remark));card.append(r);}
    if(o.canRemark!==false||(o.unpaid&&o.payDraft)){
     const ops=make('div','order-ops');
     if(o.canRemark!==false)ops.append(button(o.remark?'改备注':'加备注','order-btn',()=>remark(o)));
     if(o.unpaid&&o.payDraft){const pay=button('催付','order-btn order-pay',()=>{if(ctx().readOnly){notice('这个会话现在不能回复，暂不能催付');return;}insertDraft(o.payDraft,{payOrder:o.id});notice('催付话术已放进输入框，确认后发送');});
      if(c.readOnly){pay.disabled=true;pay.title='这个会话现在不能回复';}ops.append(pay);}
     card.append(ops);
    }
    orderList.append(card);
   }
  }
  function remark(o){
   const c=ctx();if(!c.shop||!c.chat)return;
   form(o.remark?'修改订单备注':'添加订单备注',[['text','备注内容（只有商家能看到，买家看不到）',o.remark||'','long',200]],async v=>{
    const text=String(v.text||'').trim();if(!text)throw Error('请填写备注内容');
    const r=await y.remarkOrder({shopId:c.shop,chatId:c.chat,orderId:o.id,text});
    notice(r?.verified===false?'备注已提交，请在'+adminName(c.platform)+'核对是否生效':'备注已保存到'+(c.platform==='pdd'?'拼多多订单':'抖店订单'));
    await loadOrders(true);
   },c.shopName+'  /  订单 '+o.id);
  }
  // 全店待催付：只读扫描本店最近 30 个会话的订单，生成催付话术；不自动发送，点按钮填充到对应会话。
  function paintScan(){
   scanHost.replaceChildren();const c=ctx();
   if(!ordersFor||!c.live||c.platform!=='douyin')return;
   const head=make('div','order-scan-head');
   const go=button(scanBusy?'扫描中…':'全店待催付','order-btn',async()=>{if(scanBusy)return;const cc=ctx();if(!cc.shop||!cc.live)return;scanBusy=true;paintScan();try{scan=await y.payScanStore({shopId:cc.shop});scanError='';scanFor=cc.shop;}catch(e){scan=null;scanError=String(e?.message||e||'全店催付扫描失败').replace(/^Error invoking remote method '[^']+': (Error: )?/u,'');}finally{scanBusy=false;paintScan();}});
   go.disabled=scanBusy||c.readOnly||!c.ready;go.title='只读扫描本店最近 30 个会话的订单，找出待付款订单并生成催付话术';
   head.append(go);scanHost.append(head);
   if(scanError){scanHost.append(make('p','muted-small',scanError));return;}
   if(!scan||scanFor!==c.shop)return;
   if(!scan.items?.length){scanHost.append(make('p','muted-small','暂无需要催付的待付款订单'+(scan.skipped?.length?'（跳过 '+scan.skipped.length+' 单）':'')+'。'));return;}
   scanHost.append(make('p','muted-small','待付款 '+scan.unpaid+' 单，可催 '+scan.items.length+' 单（24 小时内已催的不会重复出现）。'));
   for(const it of scan.items.slice(0,10)){
    const row=make('article','order-card order-scan-item');row.dataset.unpaid='true';
    const t=make('div','order-title');t.append(make('strong','',it.product||'待付款订单'),make('span','order-meta',[it.statusText,'¥'+(Math.round(it.amount)/100).toFixed(2).replace(/\.00$/,'')].filter(Boolean).join(' · ')));row.append(t);
    const idr=make('div','order-id');idr.append(make('span','','订单 '+it.orderId));row.append(idr);
    if(it.draft){const r=make('p','order-remark');r.textContent=it.draft;row.append(r);}
    const ops=make('div','order-ops'),same=it.chatId&&it.chatId===c.chat,canOpen=!!(it.chatId&&typeof c.openPayChat==='function');
    const pay=button(same?'填入当前会话':'打开会话并催付','order-btn order-pay',()=>{
     if(same){if(ctx().readOnly){notice('这个会话现在不能回复，暂不能催付');return;}insertDraft(it.draft,{payOrder:it.orderId});notice('催付话术已放进输入框，确认后发送');return;}
     const cc=ctx();if(!canOpen){notice('这个订单没有匹配到当前会话，请打开买家会话后从订单卡片催付');return;}
     Promise.resolve(cc.openPayChat(cc.shop,it.chatId,it.orderId,it.draft)).catch(fail);
    });
    if(!same&&!canOpen){pay.disabled=true;pay.title='该订单没有匹配到可用于催付的会话';}
    if(c.readOnly){pay.disabled=true;pay.title='当前会话不能回复';}
    ops.append(pay);row.append(ops);scanHost.append(row);
   }
   const foot=make('div','order-ops');foot.append(button('收起','order-btn',()=>{scan=null;scanError='';scanFor='';paintScan();}));scanHost.append(foot);
  }

  function update(){
   const c=ctx();if(scanFor&&scanFor!==c.shop){scan=null;scanError='';scanFor='';}
   void loadStatus();void loadOrders();
   if(!timer)timer=setInterval(()=>{if(!document.hidden&&!document.getElementById('details')?.hidden)void loadStatus(true);},30000);
  }
  return {update,refreshOrders:()=>loadOrders(true),refreshStatus:()=>loadStatus(true)};
 }
 return {create};
})();
