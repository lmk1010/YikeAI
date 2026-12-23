'use strict';
// 抖店适配器回归测试：用按真实标定（docs/DOUYIN-CALIBRATION.md）构造的假飞鸽，不访问任何真实店铺。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const CODE=fs.readFileSync(path.join(__dirname,'../src/injected/douyin.js'),'utf8');
const BUYER='AQBbuyer1',CID=BUYER+':900000001::2:1:pigeon',SHOP_SENDER='900000001',SELF='7000000000000000001';

function msg(v2,role,content,extra={}){
 const biz={buyer:'Buyer',seller:'CurrentServer',shop:'Shop'}[role]||'Buyer';
 return {id:'m'+v2,serverId:'s'+v2,content,sender:role==='buyer'?BUYER:role==='shop'?SHOP_SENDER:SELF,createTime:1e12+v2,flightStatus:3,indexInConversationV2:String(v2),
  ext:JSON.stringify({'s:sender_biz_role':biz,type:'text',...extra})};
}
function fakeFeige({messages,flight=4,closed=false,expired=false,moduleIds={im:'435149',store:'653005'},robot=false,failRemark=false}){
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://im.jinritemai.com/pc_seller_v2/main/workspace',runScripts:'outside-only'});
 const w=dom.window,map=new Map(messages.map(m=>[m.id,m])),sent=[];
 const instance={
  shopInfo:{name:'测试店'},selfInfo:{id:SELF,loginExpired:expired,networkError:false,shopRobotSwitch:robot},
  uiState:{customerServiceData:{onlineStatus:1}},
  talkerMap:{buyerValue:new Map([[BUYER,{name:'测试买家'}]])},
  buyerMap:{value:new Map(),waitReplyBuyers:[]},
  conversationsInfo:{conversationMap:new Map([[CID,{id:CID,buyerId:BUYER,unreadCount:0,closed,countdownTime:123}]]),messagesByConversationId:new Map([[CID,{id:CID,map}]])}
 };
 const im={chatWithUid(){},sendText(cid,text){const v2=100+sent.length,m={...msg(v2,'seller',text),flightStatus:flight};sent.push({cid,text});map.set(m.id,m);return Promise.resolve(m);}};
 const calls=[];im.sendTransferService=(cid,to)=>{calls.push(['transfer',cid,to]);instance.conversationsInfo.conversationMap.get(cid).closed=true;return Promise.resolve();};
 // 写动作按真实接口语义模拟：备注成功 / 失败、关机器人后状态跟着变、在线状态回写 uiState。
  // 备注成功后再查订单时会带出这条商家备注，用于验证「提交后回读」。
  let lastRemark='';
  const http={instance:{},get(url,params){calls.push(['get',url,params]);return Promise.resolve(routes[url]||{st:0,data:[]});},post(url,body){
   calls.push(['post',url,body]);const u=String(url);
   if(u.indexOf('/backstage/workshop/addRemark')>=0){if(failRemark)return Promise.resolve({code:10001,msg:'没有权限'});lastRemark=body&&body.remark_info?body.remark_info.remark:'';return Promise.resolve({code:0});}
   if(u.indexOf('/backstage/intelligence_robot/close')>=0){instance.selfInfo.shopRobotSwitch=false;return Promise.resolve({code:0});}
   if(u.indexOf('/backstage/uponlineservice')>=0){instance.uiState.customerServiceData.onlineStatus=Number(body&&body.status);return Promise.resolve({code:0});}
   if(u.indexOf('/backstage/cmpoent/order/query')>=0){const r=JSON.parse(JSON.stringify(routes[u]||{code:0,data:[]}));if(lastRemark&&Array.isArray(r.data)&&r.data[0])r.data[0].seller_remark=lastRemark;return Promise.resolve(r);}
   return Promise.resolve(routes[u]||{st:0,data:[]});}};
 const routes={
  '/backstage/quickreply/replylist':{st:0,data:[{code:'三分膜',content:'三分膜七分贴',group_name:'常用',keyword:'',group_status:0},{code:'停用',content:'x',group_status:1}]},
  '/backstage/workstation/get_product_list':{st:0,data:[{product_id:'p1',product_name:'车衣A',sku_min_price:248000,sku_max_price:278000,stock_num:5,status:0}]},
  '/backstage/cmpoent/order/query':{code:0,total:1,check_spam_resp:{decision:'PASS'},data:[{order_id:'o1',status_desc:'已发货',post_tel:'138',receiver_name:'张三',detail:{address:'某路1号',product_name:'车衣A'}}]},
  '/backstage/getCanAssignStaffList':{st:0,data:[{staffId:'s1',staffName:'王',status:1,currServiceNum:1,maxServiceNum:200}]}
 };
 const req={c:{[moduleIds.im]:{exports:{im}},[moduleIds.store]:{exports:{yh:{instance}}},'272545':{exports:http},'1':{exports:{}}}};
 w['@ecom-vmok/pigeon-im-pc:1.0.1.7447']=Object.assign([],{push(chunk){chunk[2]&&chunk[2](req);}});
 return {w,sent,map,instance,calls,run:c=>w.eval(c)};
}
const tests=[];const test=(n,f)=>tests.push([n,f]);

test('注入返回版本，重复注入不重建',()=>{const f=fakeFeige({messages:[]});assert.match(f.run(CODE),/^ok:dy-/);assert.match(f.run(CODE),/^already:dy-/);});

test('角色：系统分配通知不算买家，卡片算店铺',()=>{
 const f=fakeFeige({messages:[msg(1,'shop','[开场白]',{type:'template_card'}),msg(2,'buyer','易客测试'),msg(3,'buyer','客服接入',{type:'allocated_service'}),{...msg(4,'seller','您超时未回复，系统关闭会话'),type:1005},msg(5,'seller','欢迎',{auto_welcome_tag:'1'})]});
 f.run(CODE);f.run(`__sp.open(${JSON.stringify(CID)})`);
 const r=f.run('__sp.messages()');
 assert.deepEqual(Array.from(r.messages,m=>m.role+':'+m.text),['seller:[卡片]','buyer:易客测试','seller:欢迎']);
});

test('待回复：最后一条是买家 → unread=1 且带 lastBuyerId',()=>{
 const f=fakeFeige({messages:[msg(1,'seller','你好'),msg(2,'buyer','多少钱')]});f.run(CODE);
 const c=f.run('__sp.collect()').conversations[0];
 assert.equal(c.title,'测试买家');assert.equal(c.unread,1);assert.equal(c.lastBuyerId,'s2');assert.equal(c.last,'多少钱');
});

test('已回复的会话不算待回复；已结束会话不列出',()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗'),msg(2,'seller','在的')]});f.run(CODE);
 assert.equal(f.run('__sp.collect()').conversations[0].unread,0);
 const g=fakeFeige({messages:[msg(1,'buyer','在吗')],closed:true});g.run(CODE);
 assert.equal(g.run('__sp.collect()').conversations.length,0);
});

test('自动模式：被其他工具抢先回复 → 跳过，不调用发送',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗'),msg(2,'seller','亲亲我在的呢!')]});f.run(CODE);
 const r=await f.run(`__sp.send(${JSON.stringify({chatId:CID,text:'回复',respectHuman:false,onlyIfBuyerLast:true})})`);
 assert.equal(r.skipped,true);assert.equal(f.sent.length,0);
});

test('自动模式：买家又发了新消息 → 跳过',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗'),msg(2,'buyer','多少钱')]});f.run(CODE);
 const r=await f.run(`__sp.send(${JSON.stringify({chatId:CID,text:'回复',respectHuman:false,onlyIfBuyerLast:true,expectLastBuyerId:'s1'})})`);
 assert.equal(r.skipped,true);assert.equal(f.sent.length,0);
});

test('发送：对方已收到 → confirmed + delivered',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 const r=await f.run(`__sp.send(${JSON.stringify({chatId:CID,text:'在的',respectHuman:false,onlyIfBuyerLast:true,expectLastBuyerId:'s1'})})`);
 assert.equal(r.confirmed,true);assert.equal(r.delivered,true);assert.deepEqual(f.sent,[{cid:CID,text:'在的'}]);
});

test('发送：平台拒绝 → 不算成功',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')],flight:-2});f.run(CODE);
 const r=await f.run(`__sp.send(${JSON.stringify({chatId:CID,text:'在的',respectHuman:false})})`);
 assert.equal(r.ok,false);assert.equal(r.confirmed,false);
});

test('空文本、未知会话、已结束会话都不发送',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 assert.equal((await f.run(`__sp.send({chatId:${JSON.stringify(CID)},text:'  '})`)).ok,false);
 assert.equal((await f.run(`__sp.send({chatId:'nope',text:'x',respectHuman:false})`)).ok,false);
 const g=fakeFeige({messages:[msg(1,'buyer','在吗')],closed:true});g.run(CODE);
 assert.equal((await g.run(`__sp.send({chatId:${JSON.stringify(CID)},text:'x',respectHuman:false})`)).ok,false);
 assert.equal(f.sent.length+g.sent.length,0);
});

test('模块 ID 变化后仍能按导出形状找到',()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')],moduleIds:{im:'999001',store:'999002'}});f.run(CODE);
 assert.equal(f.run('__sp.collect()').ok,true);
});

test('登录过期状态透出',()=>{const f=fakeFeige({messages:[],expired:true});f.run(CODE);assert.equal(f.run('__sp.status()').loginExpired,true);});

test('飞鸽未加载时接口返回未就绪，不抛错',()=>{
 const dom=new JSDOM('',{url:'https://im.jinritemai.com/',runScripts:'outside-only'});dom.window.eval(CODE);
 const r=dom.window.eval('__sp.collect()');assert.equal(r.ok,false);assert.match(r.error,/未就绪/);
});

test('快捷短语：过滤停用分组',async()=>{const f=fakeFeige({messages:[]});f.run(CODE);const r=await f.run('__sp.phrases()');assert.equal(r.ok,true);assert.equal(r.data.length,1);assert.equal(r.data[0].code,'三分膜');});
test('商品：价格从分换算为元',async()=>{const f=fakeFeige({messages:[]});f.run(CODE);const r=await f.run("__sp.products('')");assert.equal(r.data[0].price,'2480-2780 元');});
test('订单：去掉收件人、电话、地址',async()=>{const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);const r=await f.run(`__sp.orders(${JSON.stringify(CID)})`);
 const txt=JSON.stringify(r.data);assert.equal(r.ok,true);assert.equal(r.data.total,1);assert.match(txt,/车衣A/);assert.doesNotMatch(txt,/张三|138|某路/);
 assert.equal(f.calls.find(c=>c[1]==='/backstage/cmpoent/order/query')[2].security_user_id,BUYER);});
test('转接：未确认不执行；确认后调用并以会话关闭为准',async()=>{const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 assert.equal((await f.run(`__sp.transfer({chatId:${JSON.stringify(CID)},staffId:'s1'})`)).ok,false);assert.equal(f.calls.filter(c=>c[0]==='transfer').length,0);
 const r=await f.run(`__sp.transfer({chatId:${JSON.stringify(CID)},staffId:'s1',confirm:true})`);assert.equal(r.ok,true);assert.equal(r.data.transferred,true);});
test('可转接客服映射',async()=>{const f=fakeFeige({messages:[]});f.run(CODE);const r=await f.run('__sp.staff()');assert.deepEqual(JSON.parse(JSON.stringify(r.data)),[{id:'s1',name:'王',status:1,current:1,max:200,dispatch:false,self:false}]);});

test('图片消息带图片地址；非字节 CDN 地址拒绝读取',async()=>{
 const f=fakeFeige({messages:[{...msg(1,'buyer','[图片]',{type:'file_image',imageUrl:'https://p6-pigeon-sign.ecombdimg.com/x.png'})}]});f.run(CODE);f.run(`__sp.open(${JSON.stringify(CID)})`);
 const m=f.run('__sp.messages()').messages[0];assert.equal(m.text,'[图片]');assert.equal(m.image,'https://p6-pigeon-sign.ecombdimg.com/x.png');
 const r=await f.run("__sp.imageData('https://evil.example.com/a.png')");assert.equal(r.ok,false);
});
test('发图片：非图片 data URL 拒绝，不触发上传',async()=>{const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 const r=await f.run(`__sp.sendImage({chatId:${JSON.stringify(CID)},dataUrl:'data:text/html;base64,PGI+',respectHuman:false})`);assert.equal(r.ok,false);});

const ORDER='1234567890123';
test('订单备注：未确认、订单号无效、空文本都不提交',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 assert.equal((await f.run(`__sp.remark({orderId:'${ORDER}',text:'AI已答',chatId:${JSON.stringify(CID)}})`)).ok,false);
 assert.equal((await f.run(`__sp.remark({orderId:'o1',text:'AI已答',chatId:${JSON.stringify(CID)},confirm:true})`)).ok,false);
 assert.equal((await f.run(`__sp.remark({orderId:'${ORDER}',text:'   ',chatId:${JSON.stringify(CID)},confirm:true})`)).ok,false);
 assert.equal(f.calls.filter(c=>String(c[1]).indexOf('addRemark')>=0).length,0);
});
test('订单备注：确认后按标定请求体提交，并在订单里回读到同一条',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 const r=await f.run(`__sp.remark({orderId:'${ORDER}',text:'AI已答，待人工核对',star:5,chatId:${JSON.stringify(CID)},confirm:true})`);
 assert.equal(r.ok,true);assert.equal(r.data.code,0);assert.equal(r.data.verified,true);
 const call=f.calls.find(c=>String(c[1]).indexOf('addRemark')>=0);
 assert.equal(call[1],'/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1');
 assert.equal(call[2].order_id,ORDER);assert.equal(call[2].remark_info.remark,'AI已答，待人工核对');
 assert.equal(call[2].remark_info.star,5);assert.equal(call[2].order_remark_auto_expand,false);
});
test('订单备注：平台拒绝时如实报错，不重试',async()=>{
 const f=fakeFeige({messages:[],failRemark:true});f.run(CODE);
 const r=await f.run(`__sp.remark({orderId:'${ORDER}',text:'AI已答',confirm:true})`);
 assert.equal(r.ok,false);assert.match(r.error,/没有权限/);
 assert.equal(f.calls.filter(c=>String(c[1]).indexOf('addRemark')>=0).length,1);
});
test('平台机器人：未确认拒绝；确认后关闭并回读生效',async()=>{
 const f=fakeFeige({messages:[],robot:true});f.run(CODE);
 assert.equal((await f.run('__sp.robotClose({})')).ok,false);
 assert.equal(f.calls.filter(c=>String(c[1]).indexOf('intelligence_robot')>=0).length,0);
 const r=await f.run('__sp.robotClose({confirm:true})');
 assert.equal(r.ok,true);assert.equal(r.data.closed,true);assert.equal(r.data.effective,true);assert.equal(r.data.robot,false);
});
test('在线状态：未确认或非法值拒绝；确认后用 selfInfo.id 提交并回读',async()=>{
 const f=fakeFeige({messages:[]});f.run(CODE);
 assert.equal((await f.run('__sp.setStatus({status:2})')).ok,false);
 assert.equal((await f.run('__sp.setStatus({status:3,confirm:true})')).ok,false);
 assert.equal(f.calls.filter(c=>String(c[1]).indexOf('uponlineservice')>=0).length,0);
 const r=await f.run('__sp.setStatus({status:2,confirm:true})');
 assert.equal(r.ok,true);assert.equal(r.data.onlineStatus,2);assert.equal(r.data.effective,true);
 const call=f.calls.find(c=>String(c[1]).indexOf('uponlineservice')>=0);
 assert.equal(call[2].cid_str,SELF);assert.equal(call[2].status,2);
  // 19 位客服 ID 超出安全整数：cid 保留字符串，不能被 Number 截断。
  assert.equal(call[2].cid,SELF);
});
test('备注界面路径：无入口安全失败；完整流程确认成功',async()=>{
 const f=fakeFeige({messages:[]});f.run(CODE);
 f.w.eval('Element.prototype.getBoundingClientRect=function(){return {width:100,height:30,top:0,left:0,right:100,bottom:30}}');
 assert.equal((await f.run('__sp.remarkUi({text:"已处理",confirm:true})')).ok,false,'无入口不报成功');
 assert.equal((await f.run('__sp.remarkUi({text:"已处理"})')).ok,false,'未确认不执行');
 f.w.document.body.insertAdjacentHTML('beforeend','<button id="rbtn">修改备注</button><button id="rsave" style="display:none">保存</button>');
 f.w.eval("document.getElementById('rbtn').addEventListener('click',function(){var t=document.createElement('textarea');t.id='rbox';t.placeholder='请输入备注';document.body.appendChild(t);document.getElementById('rsave').style.display=''});document.getElementById('rsave').addEventListener('click',function(){var b=document.getElementById('rbox');if(b)b.remove()});");
 const r=await f.run('__sp.remarkUi({text:"客户要改地址，已备注",confirm:true})');
 assert.equal(r.ok,true);assert.equal(r.verified,true);
});
test('视频发送：格式/大小/会话校验，找不到入口就安全失败',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);
 assert.equal((await f.run(`__sp.sendVideo({chatId:${JSON.stringify(CID)},dataUrl:'data:image/png;base64,AA=='})`)).ok,false,'非视频格式拒绝');
 const big=await f.run(`__sp.sendVideo({chatId:${JSON.stringify(CID)},dataUrl:'data:video/mp4;base64,'+'A'.repeat(28*1024*1024+1)})`);
 assert.match(big.error,/20MB/,'超大视频拒绝');
 assert.match((await f.run(`__sp.sendVideo({chatId:'live:nope',dataUrl:'data:video/mp4;base64,AAAA'})`)).error,/会话缺失/);
 f.instance.buyerMap.currentTalkingBuyerId=f.instance.conversationsInfo.conversationMap.get(CID).buyerId;
  assert.match((await f.run(`__sp.sendVideo({chatId:${JSON.stringify(CID)},dataUrl:'data:video/mp4;base64,AAAA',respectHuman:false})`)).error,/没有找到视频发送入口/);
 assert.equal(f.run('__sp.capabilities().video'),true,'视频发送已接入主进程与界面');
});
test('会话直读与待回复队列：不切换当前会话，带末条买家消息 ID',()=>{
 const f=fakeFeige({messages:[msg(1,'seller','你好'),msg(2,'buyer','多少钱')]});f.run(CODE);
 f.run(`__sp.open(${JSON.stringify(CID)})`);
 const t=f.run(`__sp.thread(${JSON.stringify(CID)})`);
 assert.equal(t.ok,true);assert.equal(t.lastBuyerId,'s2');assert.equal(t.messages[t.messages.length-1].role,'buyer');
 const q=f.run('__sp.receptionQueue()');
 assert.equal(q.ok,true);assert.equal(q.rows.length,1);assert.equal(q.rows[0].uid,CID);assert.equal(q.rows[0].mid,'s2');
 const done=fakeFeige({messages:[msg(1,'buyer','在吗'),msg(2,'seller','在的')]});done.run(CODE);
 assert.equal(done.run('__sp.receptionQueue()').rows.length,0,'已回复不排队');
});
test('弹窗清障：只关引导类；资金/售后/地址弹窗绝不点',()=>{
 const f=fakeFeige({messages:[]});f.run(CODE);
 f.w.eval('Element.prototype.getBoundingClientRect=function(){return {width:120,height:40,top:0,left:0,right:120,bottom:40}}');
 f.w.document.body.insertAdjacentHTML('beforeend','<div role="dialog" id="p1"><button>我知道了</button></div><div role="dialog" id="p2"><div>买家申请退款</div><button>同意</button><button>关闭</button></div><div role="dialog" id="p3"><div>请确认收货地址</div><button>关闭</button></div>');
 assert.equal(f.run('__sp.clearPopups({})').ok,false,'未确认不执行');
 const r=f.run('__sp.clearPopups({confirm:true})');
 assert.equal(r.ok,true);assert.deepEqual(JSON.parse(JSON.stringify(r.closed)),['我知道了']);
 assert.equal(f.w.document.querySelector('#p2 button:last-child').textContent,'关闭','退款弹窗的关闭不能被点');
});
test('导出完整性：清单里已实现的能力都挂在 __sp 上',()=>{
 const f=fakeFeige({messages:[]});f.run(CODE);
 const need=['collect','open','messages','thread','receptionQueue','send','presence','status','welcomeNeeded','phrases','products','productDetail','orders','staff','transfer','sendGoodsCard','imageData','sendImage','capabilities','diagnose','remark','remarkUi','robotClose','setStatus','clearPopups','sendVideo','fxgFrame','findConversations','findBuyerByOrder','workOrders'];
 for(const k of need)assert.equal(f.run(`typeof __sp.${k}`),'function','缺少导出：'+k);
 assert.equal(f.run('__sp.capabilities().findBuyerByOrder'),true);
});
test('写动作已接入主进程与界面：能力开关开放，资金动作仍关闭',()=>{
 const f=fakeFeige({messages:[]});f.run(CODE);const c=f.run('__sp.capabilities()');
 assert.equal(c.remark,true);assert.equal(c.robotClose,true);assert.equal(c.setStatus,true);assert.equal(c.guard,true);assert.equal(c.video,true);
 assert.equal(c.fundActions,false);assert.equal(c.aftersale,false);
});

test('买家浏览商品：ext consulting_product 解析进消息上下文',()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','这适配Model Y吗',{consulting_product:[{product_id:'p1',product_name:'测试车衣膜',promotion:'立减10元'}]})]});
 f.run(CODE);f.run(`__sp.open(${JSON.stringify(CID)})`);
 const r=f.run('__sp.messages()');
 const c=r.messages[0].consulting;
 assert.equal(c.id,'p1');assert.equal(c.name,'测试车衣膜');assert.equal(c.promotion,'立减10元');
});

test('资金动作开关未标定前不对外宣称可用',()=>{
 const f=fakeFeige({messages:[]});f.run(CODE);const c=f.run('__sp.capabilities()');
 assert.equal(c.fundActions,false);
});

// 飞鸽真实形状（2026-12-13 示例店只读标定）：分给其他客服号的会话在本号上 closed=true、chattingWithOther=true，
// chattingWithOtherReason 即页面底部提示「【车丫丫...】正在服务该用户，可刷新查看聊天内容」。
function otherSeat(f,closed=true){const c=f.instance.conversationsInfo.conversationMap.get(CID);c.closed=closed;c.chattingWithOther=true;c.chattingWithOtherReason='【车丫丫...】正在服务该用户，可刷新查看聊天内容';c.chattingWithOtherReasonCode=0;}
test('他人接待中：列出并标 owner=other，不算待回复',()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);otherSeat(f);
 const c=f.run('__sp.collect()').conversations[0];
 assert.equal(c.owner,'other');assert.equal(c.ownerNote,'【车丫丫...】正在服务该用户');assert.equal(c.unread,0);assert.equal(c.lastBuyerId,'');
});
test('我们接待：owner=self',()=>{const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);const c=f.run('__sp.collect()').conversations[0];assert.equal(c.owner,'self');assert.equal(c.unread,1);});
test('他人接待中：可打开查看，消息带 owner；发送、转接、商品卡都被拒',async()=>{
 const f=fakeFeige({messages:[msg(1,'buyer','在吗')]});f.run(CODE);otherSeat(f,false);
 assert.equal(f.run(`__sp.open(${JSON.stringify(CID)})`).ok,true);
 const m=f.run('__sp.messages()');assert.equal(m.ok,true);assert.equal(m.owner,'other');
 const r=await f.run(`__sp.send({chatId:${JSON.stringify(CID)},text:'在的',respectHuman:false})`);
 assert.equal(r.ok,false);assert.equal(r.owner,'other');assert.match(r.error,/他人接待中/);
 assert.equal((await f.run(`__sp.transfer({chatId:${JSON.stringify(CID)},staffId:'s1',confirm:true})`)).ok,false);
 assert.equal((await f.run(`__sp.sendGoodsCard({chatId:${JSON.stringify(CID)},productId:'p1'})`)).ok,false);
 assert.equal(f.sent.length,0);assert.equal(f.calls.filter(c=>c[0]==='transfer').length,0);
});

test('客服列表：标出本号（转接时排除自己）',async()=>{const f=fakeFeige({messages:[]});f.run(CODE);
 const r=await f.run('__sp.staff()');assert.equal(r.ok,true);assert.equal(r.data[0].self,false);
 f.instance.selfInfo.id='s1';const r2=await f.run('__sp.staff()');assert.equal(r2.data[0].self,true);});

test('最近联系：3 天内已结束的会话列出并标 closed，不算待回复；更早的不列',async()=>{
 const recent={...msg(1,'buyer','在吗'),createTime:Date.now()-3600e3};
 const f=fakeFeige({messages:[recent],closed:true});f.run(CODE);
 const c=f.run('__sp.collect()').conversations[0];
 assert.equal(c.closed,true);assert.equal(c.unread,0);assert.equal(c.owner,'self');assert.ok(c.lastAt>0);
 assert.equal(f.run(`__sp.open(${JSON.stringify(CID)})`).ok,true,'可以打开看聊天记录');
 assert.equal(f.run('__sp.messages()').closed,true);
 assert.equal((await f.run(`__sp.send({chatId:${JSON.stringify(CID)},text:'x',respectHuman:false})`)).ok,false,'已结束不发送');
 const g=fakeFeige({messages:[msg(1,'buyer','在吗')],closed:true});g.run(CODE);
 assert.equal(g.run('__sp.collect()').conversations.length,0,'很久以前结束的不列');
});

(async()=>{let fail=0;for(const [n,f] of tests){try{await f();console.log('✓',n);}catch(e){fail++;console.log('✗',n,'\n ',e.message);}}
 console.log(`\n${tests.length-fail}/${tests.length} 通过`);process.exitCode=fail?1:0;})();
