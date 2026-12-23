'use strict';
// 通用接待工具层（src/main/channel-tools.js）与提示词缓存前缀。只用假页面和假云端。
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createChannelKit}=require('../src/main/channel-tools');
const ai=require('../src/main/ai');

function fakeCall(log,overrides={}){
 return async(expr,{raw=false}={})=>{
  log.push(expr);
  const data=(()=>{
   if(expr.startsWith('window.__sp.goods('))return {todayBrowsed:[{goodsId:'1',name:'陶瓷宠物碗',price:39}],historyBrowsed:[],onSale:[{goodsId:'1',name:'陶瓷宠物碗',price:39},{goodsId:'2',name:'猫抓板',price:12}]};
   if(expr.startsWith('window.__sp.goodsDetail("2")'))return {name:'防滑拖鞋',skus:[{spec:'颜色：粉色，尺码：36-37',groupPrice:14,stock:5,skuId:'21'},{spec:'颜色：灰色，尺码：40-41',groupPrice:14,stock:5,skuId:'22'},{spec:'颜色：黑色，尺码：40-41',groupPrice:14,stock:0,skuId:'23'}]};
   if(expr.startsWith('window.__sp.goodsDetail('))return {name:'陶瓷宠物碗',skus:[{spec:'纯白',groupPrice:39,price:44,stock:471,skuId:'11'}],shipHours:48,refundable:true,twoPiecesDiscount:98,groupSize:2};
   if(expr.startsWith('window.__sp.logistics('))return {orderSn:'251214-1',shipped:true,company:'极兔速递',trackingNumber:'JT1',traces:[{time:'2026-12-14 12:00',info:'已揽收'}]};
   if(expr.startsWith('window.__sp.coupons('))return overrides.coupons||[{batchSn:'B1',kind:'店铺券',desc:'满30减3',discountYuan:3,minOrderYuan:30}];
   if(expr.startsWith('window.__sp.orders('))return {summary:{unshipped:1},orders:[{orderSn:'251214-1',goodsId:879,goodsName:'猫窝',spec:'绿色',goodsNumber:1,orderAmount:5290,goodsPrice:5390,discountAmount:100}]};
   if(expr.startsWith('window.__sp.aftersaleOptions('))return overrides.options||{orderSn:'251214-1',available:[{type:1,label:'退款'}],shipped:false,hasExisting:false,orderAmount:52.9};
   return null;
  })();
  if(raw)return {ok:true,confirmed:true};
  return data;
 };
}

test('人工起草只给查询类工具；自动接待额外提供动作类工具',()=>{
 const manual=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall([])});
 assert.deepEqual(Object.keys(manual.tools),['search_products','get_product_detail','get_orders','track_logistics','get_coupons','get_aftersale_options']);
 const auto=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall([]),actions:[]});
 assert.deepEqual(Object.keys(auto.tools),['search_products','get_product_detail','send_product_cards','get_orders','track_logistics','send_invite_order','get_coupons','send_coupon','get_aftersale_options','send_aftersale_card']);
 assert.deepEqual(Object.keys(createChannelKit({platform:'taobao',shopId:'s',rid:'9',call:fakeCall([])}).tools),[]);
});

test('查询类工具：订单金额换算为元、带商品 ID；商品详情按 ID 查询',async()=>{
 const log=[],kit=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall(log)});
 const o=await kit.tools.get_orders.run({});
 assert.deepEqual(JSON.parse(JSON.stringify(o.orders[0])),{orderSn:'251214-1',goodsId:'879',goodsName:'猫窝',spec:'绿色',quantity:1,paidYuan:52.9,goodsPriceYuan:53.9,discountYuan:1,orderDate:'2025-12-14',
  logistics:{status:'已发货',company:'极兔速递',trackingNumber:'JT1',latest:{time:'2026-12-14 12:00',info:'已揽收'}}});
 assert.equal(o.summary,null,'统计 sum 为 0 时不给出');
 const d=await kit.tools.get_product_detail.run({goodsId:'1'});
 assert.equal(d.multiPieceDiscount,'两件9.8折');assert.equal(d.detailPoints,'（详情页要点尚未同步）');
 assert.ok(log.includes('window.__sp.goodsDetail("1")'));
});

test('商品卡片：可一次多张，去重，只排队不立即发送；文字之后由 execute 逐张发送',async()=>{
 const log=[],actions=[],kit=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall(log),actions});
 const r=await kit.tools.send_product_cards.run({goodsIds:['1','2','1','3','x']});
 assert.deepEqual(r,{ok:true,willSend:3,note:'卡片会在文字回复后发出'});
 assert.deepEqual(actions,[{type:'product_cards',goodsIds:['1','2','3']}]);
 assert.ok(!log.some(x=>x.includes('sendGoodsCard')),'起草阶段不发送');
 const done=await kit.execute(actions[0]);
 assert.equal(done.ok,true);
 assert.deepEqual(log.filter(x=>x.includes('sendGoodsCard')),['window.__sp.sendGoodsCard("9","1")','window.__sp.sendGoodsCard("9","2")','window.__sp.sendGoodsCard("9","3")']);
 assert.equal((await kit.tools.send_product_cards.run({goodsIds:[]})).ok,false);
});

test('售后申请卡片：只在订单支持该类型、无已有售后、金额不超实付时排队',async()=>{
 const actions=[];
 const kit=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall([]),actions});
 assert.equal((await kit.tools.send_aftersale_card.run({orderSn:'251214-1',kind:'return_refund'})).ok,false,'未发货不能退货退款');
 assert.equal((await kit.tools.send_aftersale_card.run({orderSn:'251214-1',kind:'refund',amount:99})).ok,false,'超过实付');
 assert.equal((await kit.tools.send_aftersale_card.run({orderSn:'251214-1',kind:'refund',reason:'不想要了'})).ok,true);
 assert.deepEqual(actions,[{type:'aftersale_card',orderSn:'251214-1',kind:'refund',reason:'不想要了',amount:undefined,message:undefined}]);
 const existing=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall([],{options:{available:[{type:1}],hasExisting:true}}),actions:[]});
 assert.equal((await existing.tools.send_aftersale_card.run({orderSn:'1',kind:'refund'})).ok,false);
});

test('抖店工具：订单字段归一化、物流轨迹走 fxg 通道、商品卡片动作',async()=>{
const log=[],fxgLog=[],actions=[];
const call=async expr=>{
 log.push(expr);
 if(expr.startsWith('window.__sp.products('))return [{id:'3000000000000000001',name:'隐形车衣',price:'2980 元',stock:3,sold:'0',onSale:true}];
 if(expr.startsWith('window.__sp.orders('))return {total:1,orders:[{order_id:'6950000000000000001',status_desc:'待付款',pay_amount:298000,product_id:'3000000000000000001',seller_remark:'买家问过物流',detail:{product_name:'隐形车衣 8mil'}}]};
 if(expr.startsWith('window.__sp.sendGoodsCard('))return {ok:true};
 return null;
};
const fxg=async expr=>{fxgLog.push(expr);return {ok:true,data:[{company:'京东物流',trackingTail:'7992',state:'运输中',stateCode:'0',latest:'离开分拨中心',latestAt:1797830000000,sentAt:1797820000000}]};};
const kit=createChannelKit({platform:'douyin',shopId:'s',rid:'uid1',call,actions,fxg});
assert.deepEqual(Object.keys(kit.tools),['search_products','get_product_detail','send_product_cards','get_orders','track_logistics']);
const o=await kit.tools.get_orders.run({});
assert.deepEqual(JSON.parse(JSON.stringify(o.orders[0])),{orderSn:'6950000000000000001',statusText:'待付款',goodsName:'隐形车衣 8mil',amountYuan:2980,unpaid:true,goodsId:'3000000000000000001',remark:'买家问过物流'});
const lg=await kit.tools.track_logistics.run({orderSn:'6950000000000000001'});
assert.equal(lg.shipped,true);assert.equal(lg.company,'京东物流');assert.equal(lg.state,'运输中');assert.equal(lg.latest,'离开分拨中心');
assert.deepEqual(fxgLog,['window.__sp.logistics("6950000000000000001")']);
assert.equal((await kit.tools.track_logistics.run({orderSn:'o1'})).shipped,false,'非法订单号不调 fxg');
const noBridge=createChannelKit({platform:'douyin',shopId:'s',rid:'uid1',call});
assert.equal((await noBridge.tools.track_logistics.run({orderSn:'6950000000000000001'})).shipped,false,'没有 fxg 通道时如实返回查不到');
const cards=await kit.tools.send_product_cards.run({goodsIds:['3000000000000000001']});
assert.equal(cards.ok,true);assert.deepEqual(actions,[{type:'product_cards',goodsIds:['3000000000000000001']}]);
assert.ok(await kit.execute(actions[0]));
});

test('缓存前缀：对话继续进行时，发给云端的系统提示、工具与对话开头保持不变',async()=>{
 const sent=[];
 const cloud={chat:async req=>{sent.push(req);return {message:{content:'好的'}};}};
 const base=Array.from({length:30},(_,i)=>({role:i%2?'seller':'buyer',text:'第'+i+'条',id:String(i)}));
 const run=messages=>ai.draft({messages,allowCloud:true,auto:true,cloud,shopContext:'店铺：测试店\n在售商品目录：· 1 陶瓷宠物碗',context:['当前时间：'+messages.length]});
 await run(base);await run([...base,{role:'buyer',text:'还有别的吗',id:'30'}]);
 const [a,b]=sent;
 assert.equal(a.messages[0].content,b.messages[0].content,'系统提示不变');
 assert.deepEqual(a.tools,b.tools,'工具定义不变');
 const ua=a.messages[1].content,ub=b.messages[1].content,cut=ua.indexOf('【本轮实时资料】');
 assert.ok(cut>0&&ub.startsWith(ua.slice(0,ua.indexOf('\n\n【本轮实时资料】'))),'店铺资料与对话前缀不变，只在末尾追加');
 assert.ok(ua.indexOf('【店铺资料】')<ua.indexOf('【与顾客的对话记录】'));
 assert.ok(ua.indexOf('【与顾客的对话记录】')<ua.indexOf('【本轮实时资料】'));
});

test('邀请下单：单规格直接用；多规格按规格名匹配，未指定时把可选规格交给模型；无库存规格不选',async()=>{
 const log=[],actions=[],kit=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall(log),actions});
 const multi=await kit.tools.send_invite_order.run({items:[{goodsId:'2'}]});
 assert.equal(multi.ok,false);assert.deepEqual(multi.specs,['颜色：粉色，尺码：36-37（14元）','颜色：灰色，尺码：40-41（14元）']);
 const r=await kit.tools.send_invite_order.run({items:[{goodsId:'1',count:2},{goodsId:'2',spec:'灰色，40-41'}]});
 assert.equal(r.ok,true);
 assert.deepEqual(actions,[{type:'invite_order',items:[{goodsId:'1',skuId:'11',count:2},{goodsId:'2',skuId:'22',count:1}]}]);
 await kit.execute(actions[0]);
 assert.ok(log.includes('window.__sp.inviteOrder("9",[{"goodsId":"1","skuId":"11","count":2},{"goodsId":"2","skuId":"22","count":1}])'));
});

test('优惠券：只能发 get_coupons 返回的券；没有券时如实说明',async()=>{
 const actions=[],kit=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall([]),actions});
 assert.equal((await kit.tools.send_coupon.run({batchSn:'NOPE'})).ok,false);
 assert.equal((await kit.tools.send_coupon.run({batchSn:'B1'})).ok,true);
 assert.deepEqual(actions,[{type:'coupon',batchSn:'B1'}]);
 const none=createChannelKit({platform:'pdd',shopId:'s',rid:'9',call:fakeCall([],{coupons:[]})});
 assert.equal((await none.tools.get_coupons.run({})).note,'店铺目前没有可发的优惠券');
 const lg=await kit.tools.track_logistics.run({orderSn:'251214-1'});
 assert.equal(lg.company,'极兔速递');
});
