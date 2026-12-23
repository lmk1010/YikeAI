'use strict';
// 拼多多适配器在真实客服页结构下的行为（页面复刻见 pdd-real-page.cjs）。只用内存 JSDOM，不连任何真实页面。
const {test}=require('node:test'),assert=require('node:assert/strict');
const {page,UID,OTHER,ALL_UID}=require('./pdd-real-page.cjs');
const plain=v=>JSON.parse(JSON.stringify(v));

test('列表：data-random 是原生买家标识，隐藏列表里的重复行合并，不再显示「身份待核对」',async t=>{
 const {sp}=page(t);
 const out=sp.collect();
 assert.equal(out.ok,true);
 assert.deepEqual(plain(out.conversations).map(c=>[c.id,c.title,c.identityConfirmed]),[[UID,'杨**露',true],[OTHER,'王**',true]]);
});

test('手动打开：用 mousedown+click 切换，消息取自本买家原文，不含时间和「复制」',async t=>{
 const {sp,ctl,d}=page(t);
 const out=await sp.readThread(UID,false);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.equal(ctl.clicks,1);
 assert.equal(d.querySelector('div.chat-item-box.active').getAttribute('data-random'),UID+'-0-unTimeout');
 assert.deepEqual(plain(out.messages),[
  {role:'buyer',text:'1',id:'1765640000001'},{role:'seller',text:'您好，在的',id:'1765640000002'},{role:'buyer',text:'这款有现货吗',id:'1765640000003'}]);
});

test('只查看当前会话：读取官方页面已打开的买家，不点击',async t=>{
 const {sp,ctl}=page(t);
 await sp.readThread(UID,false);
 const clicks=ctl.clicks,out=await sp.previewCurrentThread();
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.equal(out.chatId,UID);assert.equal(out.readOnly,true);assert.equal(ctl.clicks,clicks);
});

test('消息归属：任一消息的 currentuid 或平台 msg_id 指向别的买家时拒读',async t=>{
 for(const tamper of ['currentuid','store']){
  const {sp,d}=page(t);
  assert.equal((await sp.readThread(UID,false)).ok,true);
  if(tamper==='currentuid')d.querySelector('ul.msg-list [currentuid]').setAttribute('currentuid',OTHER);
  else d.querySelector('ul.msg-list li').id='middlePanel_list_1765640000009';
  const out=await sp.readThread(UID,true);
  assert.equal(out.ok,false,tamper);
  assert.equal(out.diagnostic.reason,'PANE_OWNER_MISMATCH',tamper);
 }
});

test('平台聊天面板的当前会话与列表高亮不一致时，不认定当前买家',async t=>{
 const {sp,ctl}=page(t);
 assert.equal((await sp.readThread(UID,false)).ok,true);
 ctl.panel.currentUid=OTHER;
 const out=await sp.readThread(UID,true);
 assert.equal(out.ok,false);
 assert.equal(sp.messages(UID).ok,false);
});

test('自动接待：原生待回复进入队列，打开后末条是买家消息，发送以平台 msg_id 回执确认',async t=>{
 const {sp,ctl,d}=page(t);
 const q=sp.receptionQueue();
 assert.equal(q.ok,true);
 assert.deepEqual(plain(q.rows).map(r=>[r.uid,r.mid]),[[UID,'1765640000003']]);
 const ticket=q.rows[0];
 const opened=await sp.open(UID,{background:true,autoReply:true,ticket});
 assert.equal(opened.ok,true,JSON.stringify(opened));
 assert.deepEqual(plain(opened.messages.at(-1)),{role:'buyer',text:'这款有现货吗',id:'1765640000003'});
 const sent=await sp.send({chatId:UID,text:'有现货，今天下单48小时内发货',respectHuman:true,onlyIfBuyerLast:true,
  expectLastBuyerId:'1765640000003',expectLastBuyerText:'这款有现货吗',ticket,deliveryId:'d1',timeoutMs:2000});
 assert.equal(sent.confirmed,true,JSON.stringify(sent));
 assert.equal(sent.receipt.outgoingId,'1765640000103');
 assert.equal(sent.receipt.text,'有现货，今天下单48小时内发货');
 assert.equal(d.querySelector('#replyTextarea').value,'');
 assert.equal(ctl.buttonClicks,0);
 assert.equal(sp.receptionQueue().rows.length,0);
});

test('发送失败或平台未分配 msg_id 时不计为成功，提示人工核对',async t=>{
 for(const fail of ['status','id']){
  const {sp,ctl}=page(t);
  assert.equal((await sp.readThread(UID,false)).ok,true);
  if(fail==='status')ctl.sendStatus='send_fail';else ctl.assignId=false;
  const sent=await sp.send({chatId:UID,text:'好的',respectHuman:true,deliveryId:'d2',timeoutMs:600});
  assert.equal(sent.confirmed,false,fail);
  assert.equal(sent.submitted,true,fail);
 }
});

test('不同于目标买家的行不会被当成当前会话；没有 mousedown 的旧式点击不会误报已打开',async t=>{
 const {sp,d,ctl}=page(t);
 d.querySelectorAll('div.chat-item-box')[1].click();
 assert.equal(ctl.clicks,0);
 const out=await sp.readThread(OTHER,false);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.deepEqual(plain(out.messages).map(m=>m.text),['别的买家']);
 assert.equal(sp.messages(UID).ok,false);
});

test('今日接待里找不到目标买家时，自动切到「全部会话」页签兜底读取',async t=>{
 const {sp,d,ctl}=page(t,{allOnly:true});
 const out=await sp.readThread(ALL_UID,false);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.deepEqual(plain(out.messages).map(m=>m.text),['全部会话里的买家']);
 assert.equal(ctl.clicks,1);
 assert.match(d.querySelector('.pdd-switch.active').textContent,/全部会话/);
 assert.equal(d.querySelector('.all-chat-list').style.display,'');
});

test('今日接待没有目标时切到「全部会话」并点「加载更多会话」找到目标后读取',async t=>{
 const {sp,d,ctl}=page(t,{allOnly:true,behindLoadMore:true});
 const out=await sp.readThread(ALL_UID,false);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.deepEqual(plain(out.messages).map(m=>m.text),['全部会话里的买家']);
 assert.equal(ctl.clicks,1);
 assert.equal(d.querySelector('.load-more-chat'),null);
 assert.match(d.querySelector('.pdd-switch.active').textContent,/全部会话/);
});

test('切换会话：消息区文本持续变化但消息区/条数/msg_id 稳定时，不再误报「消息区还在更新」',async t=>{
 const {sp}=page(t,{churning:true});
 const out=await sp.readThread(UID,false);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.deepEqual(plain(out.messages).map(m=>m.text),['1','您好，在的','这款有现货吗']);
});

test('切换会话：官方页消息区 1.5 秒后才渲染完成，确认窗口放宽到 3 秒可以读到',async t=>{
 const {sp}=page(t,{renderDelay:1500});
 const out=await sp.readThread(UID,false);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.deepEqual(plain(out.messages).map(m=>m.text),['1','您好，在的','这款有现货吗']);
});

test('异常：账户在别处登录时停止自动接待与发送，健康检查报告被挤下线且不建议自动重载',async t=>{
 const {sp,ctl}=page(t);
 assert.equal((await sp.readThread(UID,false)).ok,true);
 ctl.state.showLayer=true;ctl.state.layerData={title:'账户在别处登录',content:'网络出现问题，请检查后刷新',type:'alert',okStr:'刷新',okCB(){}};
 assert.deepEqual(plain(sp.health()),{ok:true,loginExpired:true,kicked:true,networkError:false,reason:'账户在别处登录'});
 assert.equal(sp.receptionQueue().ok,false);
 assert.equal(plain(sp.collect().blocked).kind,'kicked');
 const sent=await sp.send({chatId:UID,text:'好的',respectHuman:true,deliveryId:'d3',timeoutMs:300});
 assert.equal(sent.submitted,false);assert.match(sent.error,/账户在别处登录/);
 ctl.state.showLayer=false;
 assert.deepEqual(plain(sp.health()),{ok:true,loginExpired:false,kicked:false,networkError:false,reason:''});
 assert.equal(sp.receptionQueue().ok,true);
});

test('异常：网络断开弹层报告为网络异常；浏览器通知提醒等普通弹窗不算异常',async t=>{
 const {sp,ctl}=page(t);
 ctl.state.showModal=true;ctl.state.modalData={componentId:'openNotification',title:'浏览器未开启通知'};
 assert.equal(sp.health().networkError,false);assert.equal(sp.receptionQueue().ok,true);
 ctl.state.showLayer=true;ctl.state.layerData={title:'',content:'网络连接已断开，正在重连',type:'alert'};
 const h=plain(sp.health());
 assert.equal(h.networkError,true);assert.equal(h.kicked,false);
 assert.equal(sp.receptionQueue().ok,false);
});

test('平台数据：storeThread 不切换会话即可读出买家消息，角色与 msg_id 与页面一致',async t=>{
 const {sp,ctl}=page(t,{otherWaiting:true});
 const out=plain(sp.storeThread(OTHER));
 assert.equal(out.ok,true);assert.equal(ctl.clicks,0);
 assert.deepEqual(out.messages,[{role:'buyer',text:'别的买家',id:'1765640000009'}]);
 assert.equal(sp.storeThread('unresolved:1').ok,false);
 assert.equal(sp.storeThread('9999999999').ok,false);
});

test('平台数据：商品、订单、买家资料只读查询，订单去掉手机号、地址和收件人',async t=>{
 const {sp,w}=page(t);
 const calls=[];
 w.fetch=async(url,init)=>{calls.push([url,JSON.parse(init.body),init.method,init.credentials]);
  const body={'/latitude/goods/recommendGoods':{success:true,result:{todayBrowseGoods:[{goodsId:1,goodsName:'陶瓷宠物碗',minOnSaleGroupPrice:3900,maxOnSaleGroupPrice:4100,quantity:12,soldQuantity:3,discounts:[{desc:'满2件9折'}]}],historyBrowseGoods:[],onSaleGoods:[{goodsId:1,goodsName:'陶瓷宠物碗',minOnSaleGroupPrice:3900,maxOnSaleGroupPrice:3900,quantity:12}]}},
   '/latitude/order/recentGrouped':{success:true,result:{total:1,resultList:[{orderSn:'251214-01',orderStatusStr:'待发货',goodsName:'陶瓷宠物碗',orderAmount:3900,receiverMobile:'13800000000',receiverAddress:'某省某市某路1号',receiverName:'张三',extra:{shippingStatus:0,mobile:'13900000000'}}]}},
   '/latitude/user/userInfoWithTags':{success:true,result:{regularCustomer:true,isShopMember:false,groupNumber:2,nickname:'M***'}}}[url];
  return {json:async()=>body};};
 const g=plain(await sp.goods(UID,'宠物碗'));
 assert.equal(g.ok,true);
 assert.deepEqual(g.data.todayBrowsed[0],{name:'陶瓷宠物碗',price:'39-41',stock:12,sold:3,discounts:['满2件9折'],goodsId:'1'});
 assert.equal(g.data.onSale[0].price,39);
 assert.deepEqual(calls[0].slice(1),[{uid:UID,pageNum:1,pageSize:10,goodsName:'宠物碗'},'POST','include']);
 const o=plain(await sp.orders(UID));
 assert.equal(o.ok,true);
 assert.deepEqual(o.data.orders[0],{orderSn:'251214-01',orderStatusStr:'待发货',goodsName:'陶瓷宠物碗',orderAmount:3900,shippingStatus:0});
 assert.doesNotMatch(JSON.stringify(o),/138|139|某省|张三/);
 assert.deepEqual(plain(await sp.buyer(UID)),{ok:true,data:{regularCustomer:true,shopMember:false,groupNumber:2}});
 assert.equal((await sp.goods('unresolved:1')).ok,false);
 w.fetch=async()=>({json:async()=>({success:false,errorMsg:'无权限'})});
 assert.deepEqual(plain(await sp.orders(UID)),{ok:false,error:'无权限'});
});

test('商品卡片：以平台消息里出现该商品卡片为送达确认；会话里显示为「[商品卡片] 名称 价格」',async t=>{
 const {sp,w,ctl}=page(t);
 const calls=[];
 w.fetch=async(url,init)=>{calls.push([url,JSON.parse(init.body)]);
  if(url==='/plateau/message/send/mallGoodsCard'){
   const chat=ctl.state.chatList.find(c=>c.userInfo.uid===UID);
   setTimeout(()=>chat.messageList.push({msg_id:'1765640000200',from:{role:'mall_cs'},to:{role:'user',uid:UID},type:0,template_name:'goods_info_card',
    content:'https://mobile.yangkeduo.com/goods.html?goods_id=852723248143',info:{goodsName:'陶瓷宠物碗',goodsPrice:'39.0',goodsID:852723248143}}),200);
  }
  return {json:async()=>({success:true,result:true})};};
 const r=plain(await sp.sendGoodsCard(UID,'852723248143'));
 assert.deepEqual(r,{ok:true,confirmed:true,msgId:'1765640000200'});
 assert.deepEqual(calls[0],['/plateau/message/send/mallGoodsCard',{uid:UID,goods_id:852723248143}]);
 assert.equal(plain(sp.storeThread(UID)).messages.at(-1).text,'[商品卡片] 陶瓷宠物碗 39.0元');
 assert.equal((await sp.sendGoodsCard(UID,'abc')).ok,false);
 ctl.state.showLayer=true;ctl.state.layerData={title:'账户在别处登录',type:'alert'};
 assert.equal((await sp.sendGoodsCard(UID,'852723248143')).ok,false,'异常时不发卡片');
});

test('物流：已发货给出单号与多久未更新；平台返回「订单未发货」时是明确状态而不是失败',async t=>{
 const {sp,w}=page(t);
 const old=new Date(Date.now()-40*86400000).toISOString().slice(0,10)+' 12:33:33';
 w.fetch=async url=>({json:async()=>url.includes('251225-1')?{success:true,result:{shipping_name:'极兔速递',tracking_number:'JT001',traces:[{time:old,info:'商家已发货，正在通知极兔速递取件'}]}}:{success:false,error_msg:'订单未发货'}});
 const a=plain(await sp.logistics('251225-1'));
 assert.equal(a.data.status,'已发货');assert.equal(a.data.trackingNumber,'JT001');assert.equal(a.data.stale,true);assert.match(a.data.note,/已 (39|40|41) 天没有更新/);
 const b=plain(await sp.logistics('251217-2'));
 assert.deepEqual(b,{ok:true,data:{orderSn:'251217-2',shipped:false,status:'未发货'}});
});
