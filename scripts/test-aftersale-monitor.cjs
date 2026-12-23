'use strict';
// 抖店售后监控回归测试：数据按 2026-12-10 真实标定的字段结构构造（docs/DOUYIN-CALIBRATION.md §8），值全部虚构；不访问任何店铺。
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{JSDOM}=require('jsdom');
const {createWorkspace}=require('../src/main/workspace');
const AS=require('../src/main/aftersale-monitor');
const CODE=fs.readFileSync(path.join(__dirname,'../src/injected/douyin.js'),'utf8');
const SHOP={id:'shop-dy-1',name:'测试抖店',platform:'douyin'};
const BUYER='AQAJ'+'x'.repeat(84),CONV=BUYER+':900000001::2:1:pigeon';
const H=3600e3;let T0=Date.UTC(2026,11,10,4,0,0);

// ---- 平台原始结构（虚构值）----
function rawItem({id='100000000000001347',order='6950000000000000001',type=1,deadlineSec=Math.floor(T0/1000)+15*3600,amount=260000}={}){
 return {after_sale_info:{after_sale_id:id,after_sale_type:type,after_sale_status:6,related_id:order,apply_time:Math.floor(T0/1000)-3600,status_deadline:deadlineSec,refund_amount:amount,after_sale_quantity:1,
   user_id:'',post_receiver:'王小明',storeTel:'13800001111',return_book_info:{addr:'某省某市某路 1 号'},encrypted_buyer_info:{nickname:'买家昵称',avatar:'https://p3.douyinpic.com/a.png'},
   after_sale_status_tag:{text:'待商家处理'},detail_link:'https://fxg.jinritemai.com/ffa/maftersale/aftersale/detail-v3?aftersale_id='+id,
   deadline_text:{item_list:[{content:{ui_type:4,content:String(deadlineSec)}},{content:{ui_type:1,content:'后自动同意'}}]}},
  order_info:{shop_order_id:order,related_order_info:[{sku_order_id:order,pay_amount:amount,product_name:'隐形车衣 9mil',product_id:'3700000000000000001',return_quantity:1}],receiver_info:{receiver:'王小明',tel_sec:'138****1111',address_sec:'某路 1 号'}},
  buttons:[{button:'refund_audit',text:'直接退款',server_url:''},{button:'im_contact_user',text:'联系买家',server_url:'https://im.jinritemai.com/pc_seller_v2/main/workspace?fromOrder='+order+'&otherSideId='+BUYER}],
  text_part:{after_sale_type_text:'已发货退款',reason_text:'不想要了',logistics_shipped_text:'1/1待取件',return_logistics_shipped_text:'未发货',intercept_logistics_tip_text:'需商家拦截快递',arbitrate_status_text:'未介入'},
  seller_logs:[{content:'商家备注',op_name:'客服甲',create_time:'2026-12-09'}]};
}
function fxgPage(routes){
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://fxg.jinritemai.com/ffa/mshop/aftersale/list',runScripts:'outside-only'});
 const w=dom.window,calls=[];
 w.fetch=(url,opt={})=>{calls.push({url:String(url),method:opt.method||'GET',body:opt.body});const key=Object.keys(routes).find(k=>String(url).startsWith(k));const body=key?routes[key]:{code:404,st:0,msg:'未定义'};
  return Promise.resolve({status:200,json:()=>Promise.resolve(typeof body==='function'?body(url,opt):body)});};
 assert.match(w.eval(CODE),/^fxg:dy-/);
 return {w,calls,run:e=>w.eval(e)};
}
const LIST='/after_sale/pc/list',DETAIL='/v1/aftersale/pc/detail',LOGI='/api/order/getOrderLogistics';

// ---- 主进程侧：真实 workspace + 假页面 ----
function rig({items=[()=>({ok:true,data:{total:1,hasMore:false,items:[]}})]}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-as-'));TMP.push(dir);const workspace=createWorkspace(dir),log={notes:[],ui:[],fxg:[],feige:[]};
 const env={now:T0,list:{ok:true,data:{total:0,hasMore:false,items:[]}},detail:{},logistics:{ok:true,data:[{company:'京东物流',state:'待取件',latest:'您的快件已到达【…】',latestAt:T0-H,trackingTail:'7992'}]},frame:{ok:true,loaded:true},convs:{},workOrders:{ok:true,data:{pending:2}},failOn:null};
 const fxg=async(shopId,expr)=>{log.fxg.push(expr);
  if(env.failOn&&expr.includes(env.failOn.method))return env.failOn.result;
  if(expr.includes('aftersaleList'))return env.list;
  if(expr.includes('aftersaleDetail')){const id=JSON.parse(expr.match(/\((.*)\)/)[1]);return env.detail[id]||{ok:false,error:'x'};}
  if(expr.includes('logistics'))return env.logistics;return null;};
 const feige=async(shopId,expr)=>{log.feige.push(expr);if(expr.includes('fxgFrame'))return env.frame;if(expr.includes('findConversations'))return {ok:true,data:env.convs};if(expr.includes('workOrders'))return env.workOrders;
  if(expr.includes('findBuyerByOrder')){const a=JSON.parse(expr.match(/\((.*)\)/)[1]),uid=env.lookup&&env.lookup[a.orderId];if(!uid)return {ok:false,error:'查不到'};if(env.afterLookup)env.convs[uid]=CONV;return {ok:true,data:{securityUid:uid}};}return null;};
 const opened=[];
 const m=AS.createAftersaleMonitor({dir,workspace,shops:()=>[SHOP],feige,fxg,now:()=>env.now,notifyUi:p=>log.ui.push(p),systemNotify:n=>log.notes.push(n),openWindow:async(s,u)=>opened.push([s,u])});
 return {dir,workspace,m,env,log,opened,tickets:()=>workspace.view(SHOP.id).ticket,file:()=>fs.readFileSync(path.join(dir,'aftersale.json'),'utf8')};
}
const adapterItem=(o={})=>({id:'100000000000001347',orderId:'6950000000000000001',type:1,typeText:'已发货退款',refundOnly:true,status:6,statusText:'待商家处理',reason:'不想要了',amount:260000,payAmount:260000,quantity:1,
 applyAt:T0-H,deadline:T0+15*H,deadlineAction:'后自动同意',product:'隐形车衣 9mil',logisticsText:'1/1待取件',interceptTip:'需商家拦截快递',buyerId:BUYER,detailUrl:'x',...o});
const listOf=(...items)=>({ok:true,data:{total:items.length,hasMore:false,items}});

const TMP=[];process.on('exit',()=>{for(const d of TMP)fs.rmSync(d,{recursive:true,force:true});});
const tests=[];const test=(n,f)=>tests.push([n,f]);

// ---------- 适配器（fxg 模式） ----------
test('适配器：待审核列表只回传白名单字段（无收件人/电话/地址/昵称/备注），仅退款标记',async()=>{
 const p=fxgPage({[LIST]:{code:0,st:0,msg:'',total:1,data:{items:[rawItem()],has_more:false}}});
 const r=await p.run('__sp.aftersaleList({status:"audit"})');
 assert.equal(r.ok,true);const it=r.data.items[0];
 assert.equal(it.id,'100000000000001347');assert.equal(it.orderId,'6950000000000000001');assert.equal(it.refundOnly,true);assert.equal(it.amount,260000);
 assert.equal(it.deadline,(Math.floor(T0/1000)+15*3600)*1000);assert.equal(it.deadlineAction,'后自动同意');assert.equal(it.buyerId,BUYER);assert.equal(it.reason,'不想要了');
 const text=JSON.stringify(r);for(const bad of ['王小明','13800001111','138****1111','某路','买家昵称','douyinpic','客服甲','商家备注','receiver','address'])assert.ok(!text.includes(bad),'泄露：'+bad);
 const body=JSON.parse(p.calls[0].body);assert.equal(body.after_sale_status,'after_sale_audit');assert.deepEqual(body.order_by,['status_deadline asc']);assert.equal(p.calls[0].method,'POST');
});
test('适配器：风控判定非 PASS / 要求验证 / 登录失效 → 不返回数据',async()=>{
 const spam=fxgPage({[LIST]:{code:0,st:0,check_spam_resp:{decision:'VERIFY'},data:{items:[rawItem()]}}});
 let r=await spam.run('__sp.aftersaleList({})');assert.equal(r.ok,false);assert.equal(r.code,'risk');assert.equal(r.data,undefined);
 const verify=fxgPage({[LIST]:{code:0,st:0,data:{verify_type:'slide',items:[rawItem()]}}});
 r=await verify.run('__sp.aftersaleList({})');assert.equal(r.ok,false);assert.equal(r.code,'risk');
 const login=fxgPage({[LIST]:{code:10005,st:10005,msg:'登录过期'}});
 r=await login.run('__sp.aftersaleList({})');assert.equal(r.ok,false);assert.equal(r.code,'login');
 const other=fxgPage({[LIST]:{code:5199999,st:0,msg:'参数错误'}});
 r=await other.run('__sp.aftersaleList({})');assert.equal(r.ok,false);assert.match(r.error,/参数错误/);
});
test('适配器：物流只留公司/状态/单号后 4 位，轨迹去掉网点地址与快递员电话',async()=>{
 const p=fxgPage({[LOGI]:{code:0,st:0,data:{logistics:[{logistics_name:'京东物流',logistics_code:'JDX000123457992',deliver_name:'快递员乙',deliver_mobile:'13900002222',
  trace:[{time:100,state:'13',state_desc:'已发货',desc:'商家已发货'},{time:200,state:'12',state_desc:'待取件',desc:'您的快件已到达【便民驿站-某某路店】，请凭取件码及时取件。如有问题请联系快递员：张三，联系电话：13900002222'}]}]}}});
 const r=await p.run('__sp.logistics("6950000000000000001")');
 assert.equal(r.ok,true);const l=r.data[0];
 assert.equal(l.company,'京东物流');assert.equal(l.state,'待取件');assert.equal(l.trackingTail,'7992');assert.equal(l.latest,'您的快件已到达【…】');assert.equal(l.latestAt,200000);
 const text=JSON.stringify(r);for(const bad of ['13900002222','张三','快递员乙','便民驿站','JDX000123'])assert.ok(!text.includes(bad),'泄露：'+bad);
 assert.equal((await p.run('__sp.logistics("abc")')).ok,false);
});
test('适配器：售后详情取平台状态文案；飞鸽侧 workOrders 风控非 PASS 不返回',async()=>{
 const p=fxgPage({[DETAIL]:{code:0,st:0,data:{after_sale_info:{after_sale_status:12,update_time:300},title_info:{text:'退款成功',count_down:{status_deadline:0}}}}});
 const r=await p.run('__sp.aftersaleDetail("100000000000001347")');
 assert.deepEqual(JSON.parse(JSON.stringify(r.data)),{id:'100000000000001347',status:12,statusText:'退款成功',deadline:0,updateAt:300000});
 assert.match(p.calls[0].url,/after_sale_id=100000000000001347$/);
 // 飞鸽侧
 const dom=new JSDOM('<!doctype html><body></body>',{url:'https://im.jinritemai.com/pc_seller_v2/main/workspace',runScripts:'outside-only'}),w=dom.window;
 let cnt={code:0,st:0,check_spam_resp:{decision:'PASS'},data:{total:3}};
 const http={instance:{},get:(u)=>Promise.resolve(u==='/backstage/task_order/cnt'?cnt:{code:0}),post:()=>Promise.resolve({})};
 const instance={shopInfo:{id:'900000001',name:'测试店'},selfInfo:{},uiState:{workstation:{plugin:{}}},buyerMap:{},conversationsInfo:{conversationMap:new Map([[CONV,{buyerId:BUYER,closed:false}]]),messagesByConversationId:new Map()}};
 const req={c:{'435149':{exports:{im:{sendText(){},chatWithUid(){}}}},'653005':{exports:{yh:{instance}}},'272545':{exports:http}}};
 w['@ecom-vmok/pigeon-im-pc:1.0.1.7447']=Object.assign([],{push(chunk){chunk[2]&&chunk[2](req);}});
 assert.match(w.eval(CODE),/^ok:dy-/);
 assert.deepEqual(JSON.parse(JSON.stringify((await w.eval('__sp.workOrders()')).data)),{pending:3,list:null,listSupported:false});
 cnt={...cnt,check_spam_resp:{decision:'VERIFY'}};assert.equal((await w.eval('__sp.workOrders()')).ok,false);
 assert.deepEqual(JSON.parse(JSON.stringify(w.eval('__sp.findConversations('+JSON.stringify([BUYER,'nope'])+')').data)),{[BUYER]:CONV});
 const f=w.eval('__sp.fxgFrame()');assert.equal(f.ok,true);assert.equal(f.created,true);
 const frame=w.document.getElementById('yike-fxg-frame');assert.equal(frame.src,'https://fxg.jinritemai.com/ffa/mshop/aftersale/list');assert.equal(frame.style.visibility,'hidden');
 assert.equal(w.eval('__sp.fxgFrame()').created,false);assert.equal(w.document.querySelectorAll('#yike-fxg-frame').length,1);
});

// ---------- 监控（主进程） ----------
test('去重：同一售后单多轮同步只建一张工单；本地记录丢失时仍按 requestId 去重',async()=>{
 const r=rig();r.env.list=listOf(adapterItem());
 assert.equal((await r.m.syncShop(SHOP)).fresh,1);r.env.now+=AS.DEFAULT_MS;assert.equal((await r.m.syncShop(SHOP)).fresh,0);
 assert.equal(r.tickets().length,1);const t=r.tickets()[0];
 assert.equal(t.requestId,'dyas-100000000000001347');assert.equal(t.category,'refund');assert.equal(t.status,'pending');
 assert.match(t.title,/^【仅退款】已发货退款 · ¥2600 · 隐形车衣/);assert.match(t.body,/售后单号：100000000000001347/);assert.match(t.body,/订单号：6950000000000000001/);assert.match(t.body,/到期后自动同意/);assert.match(t.body,/不会同意或拒绝退款/);
 fs.rmSync(path.join(r.dir,'aftersale.json'));r.env.now+=AS.DEFAULT_MS;await r.m.syncShop(SHOP);assert.equal(r.tickets().length,1);
 assert.equal(r.log.ui.filter(x=>x.kind==='new').length,2,'本地记录丢失后再提醒一次，但不重复建单');
});
test('写入字段：截止、金额、原因、订单号、物流状态、买家会话关联；界面数据不含买家 ID',async()=>{
 const r=rig();r.env.list=listOf(adapterItem({receiver:'王小明',post_tel:'13800001111',address:'某路 1 号'}));r.env.convs={[BUYER]:CONV};
 await r.m.syncShop(SHOP);
 const v=r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)),a=v.ticket[0].aftersale;
 assert.equal(a.source,'platform');assert.equal(a.deadline,T0+15*H);assert.equal(a.amount,260000);assert.equal(a.reason,'不想要了');assert.equal(a.orderId,'6950000000000000001');
 assert.equal(a.refundOnly,true);assert.equal(a.state,'audit');assert.equal(a.chatId,'live:'+CONV);assert.equal(a.logistics[0].state,'待取件');
 assert.equal(a.openUrl,'https://fxg.jinritemai.com/ffa/maftersale/aftersale/detail-v3?aftersale_id=100000000000001347#yike-shop=shop-dy-1');
 assert.deepEqual(v.aftersaleMonitor,{ok:true,at:T0,code:'',error:'',pending:1,workOrders:{pending:2,at:T0}});
 // 会话 ID 本身含买家安全 ID（飞鸽会话键格式，现有 live 会话同样如此）；除此之外不单独下发 buyerId。
 const ui=(JSON.stringify(v)+JSON.stringify(r.log.ui)).split('live:'+CONV).join('');assert.ok(!ui.includes(BUYER.slice(0,30))&&!ui.includes('buyerId'),'界面不应拿到买家 ID 字段');
 const disk=r.file()+fs.readFileSync(path.join(r.dir,'workspace.json'),'utf8');for(const bad of ['王小明','13800001111','某路'])assert.ok(!disk.includes(bad),'落盘泄露：'+bad);
 // 手工工单不受影响
 r.workspace.add(SHOP.id,'ticket',{title:'手工',body:'x'});const v2=r.m.decorate(SHOP.id,r.workspace.view(SHOP.id));assert.equal(v2.ticket.find(t=>t.title==='手工').aftersale,undefined);
});
test('状态更新：离开待审核 → 查详情；退款成功自动结单（附平台状态），处理中保持待处理',async()=>{
 const r=rig();r.env.list=listOf(adapterItem(),adapterItem({id:'100000000000001348',orderId:'6950000000000000002',refundOnly:false,type:0,typeText:'退货退款'}));
 await r.m.syncShop(SHOP);assert.equal(r.tickets().length,2);
 r.env.list=listOf();r.env.now+=AS.DEFAULT_MS;
 r.env.detail={'100000000000001347':{ok:true,data:{status:12,statusText:'退款成功'}},'100000000000001348':{ok:true,data:{status:7,statusText:'待买家退货'}}};
 const out=await r.m.syncShop(SHOP);assert.equal(out.closed,1);
 const byReq=id=>r.tickets().find(t=>t.requestId==='dyas-'+id);
 assert.equal(byReq('100000000000001347').status,'done');assert.match(byReq('100000000000001347').activity.at(-1).note,/平台状态：退款成功/);
 assert.equal(byReq('100000000000001348').status,'pending');
 const v=r.m.decorate(SHOP.id,r.workspace.view(SHOP.id));assert.equal(v.ticket.find(t=>t.requestId==='dyas-100000000000001348').aftersale.state,'processing');
 // 人工重新打开后，不再被自动结单
 const t=byReq('100000000000001347');r.workspace.ticket(SHOP.id,t.id,'pending','人工复核',t.version);r.env.now+=AS.DEFAULT_MS;await r.m.syncShop(SHOP);assert.equal(byReq('100000000000001347').status,'pending');
 // 详情仍是待审核（例如在第 5 页之后）→ 不动
 const r2=rig();r2.env.list=listOf(adapterItem());await r2.m.syncShop(SHOP);r2.env.list=listOf();r2.env.detail={'100000000000001347':{ok:true,data:{status:6,statusText:'待商家审核'}}};r2.env.now+=AS.DEFAULT_MS;await r2.m.syncShop(SHOP);
 assert.equal(r2.tickets()[0].status,'pending');assert.equal(r2.m.decorate(SHOP.id,r2.workspace.view(SHOP.id)).ticket[0].aftersale.state,'audit');
});
test('截止提醒：<2 小时系统通知一次，超时再通知一次，不重复',async()=>{
 const r=rig();r.env.list=listOf(adapterItem({deadline:T0+3*H}));
 await r.m.syncShop(SHOP);assert.equal(r.log.notes.length,0);
 r.env.now=T0+1.5*H;await r.m.syncShop(SHOP);assert.equal(r.log.notes.length,1);assert.equal(r.log.notes[0].title,'易客：售后即将超时');assert.match(r.log.notes[0].body,/【仅退款】.*剩余 1 小时 30 分.*到期后自动同意/);
 assert.equal(r.log.ui.at(-1).kind,'soon');
 r.env.now=T0+1.6*H+AS.DEFAULT_MS;await r.m.syncShop(SHOP);assert.equal(r.log.notes.length,1);
 r.env.now=T0+3.1*H;await r.m.syncShop(SHOP);assert.equal(r.log.notes.length,2);assert.equal(r.log.notes[1].title,'易客：售后已超时');
 assert.equal(r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)).ticket[0].aftersale.overdue,true);
 r.env.now+=AS.DEFAULT_MS;await r.m.syncShop(SHOP);assert.equal(r.log.notes.length,2);
 // 新单已在 2 小时内：一张卡片 + 一条系统通知
 const r2=rig();r2.env.list=listOf(adapterItem({deadline:T0+H}));await r2.m.syncShop(SHOP);assert.equal(r2.log.notes.length,1);assert.equal(r2.log.ui.length,1);assert.equal(r2.log.ui[0].kind,'new');
});
test('风控失败不写入：列表、详情、物流任一步风控/掉线 → 整轮不写工单',async()=>{
 const r=rig();r.env.list={ok:false,code:'risk',error:'平台风控未通过，本轮不读取'};
 await r.m.syncShop(SHOP);assert.equal(r.tickets().length,0);
 assert.equal(r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)).aftersaleMonitor.code,'risk');
 r.env.list=listOf(adapterItem());r.env.failOn={method:'logistics',result:{ok:false,code:'risk',error:'x'}};r.env.now+=AS.DEFAULT_MS;
 await r.m.syncShop(SHOP);assert.equal(r.tickets().length,0,'物流风控 → 列表结果也不落盘');
 r.env.failOn=null;r.env.now+=AS.DEFAULT_MS;await r.m.syncShop(SHOP);assert.equal(r.tickets().length,1);
 // 详情掉线 → 不结单
 r.env.list=listOf();r.env.failOn={method:'aftersaleDetail',result:{ok:false,code:'login',error:'抖店后台登录已失效'}};r.env.now+=AS.DEFAULT_MS;
 await r.m.syncShop(SHOP);assert.equal(r.tickets()[0].status,'pending');
 // 普通失败的物流（非风控）不影响写入
 const r2=rig();r2.env.list=listOf(adapterItem());r2.env.logistics={ok:false,error:'超时'};await r2.m.syncShop(SHOP);assert.equal(r2.tickets().length,1);
});
test('掉线：通知一次并在下一轮重建 fxg 框架；框架未加载时不拉单',async()=>{
 const r=rig();r.env.list={ok:false,code:'login',error:'抖店后台登录已失效'};
 await r.m.syncShop(SHOP);r.env.now+=AS.DEFAULT_MS;await r.m.syncShop(SHOP);
 assert.equal(r.log.notes.filter(n=>n.title==='易客：售后监控掉线').length,1);assert.equal(r.log.ui.filter(x=>x.type==='aftersale-drop').length,1);
 assert.match(r.log.feige.filter(x=>x.includes('fxgFrame')).at(-1),/reload:true/);
 assert.match(r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)).aftersaleMonitor.error,/售后监控掉线/);
 const r2=rig();r2.env.frame={ok:true,loaded:false};await r2.m.syncShop(SHOP);assert.equal(r2.log.fxg.length,0);
});
test('只调查询：监控发出的页面调用全部在只读白名单内',async()=>{
 const r=rig();r.env.list=listOf(adapterItem());r.env.convs={[BUYER]:CONV};await r.m.syncShop(SHOP);r.env.list=listOf();r.env.detail={'100000000000001347':{ok:true,data:{status:12,statusText:'退款成功'}}};r.env.now+=AS.DEFAULT_MS;await r.m.syncShop(SHOP);
 for(const e of [...r.log.fxg,...r.log.feige])assert.match(e,/__sp\.(aftersaleList|aftersaleDetail|logistics|fxgFrame|findConversations|findBuyerByOrder|workOrders)\b/,e);
 assert.ok(!/agree|reject|confirm|refund_audit|remark|send|transfer/i.test([...r.log.fxg,...r.log.feige].join('\n')));
});
test('售后单没有现成会话：用订单号反查买家安全 ID 再关联，仍只查不建',async()=>{
 const r=rig();r.env.list=listOf(adapterItem());r.env.convs={};const UID='AQB'+'y'.repeat(84);
 r.env.lookup={'6950000000000000001':UID};r.env.afterLookup=true;
 await r.m.syncShop(SHOP);
 assert.equal(r.tickets().length,1);assert.equal(r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)).ticket[0].aftersale.chatId,'live:'+CONV);
 assert.ok(r.log.feige.some(e=>e.includes('findBuyerByOrder')),'应调用反查');
 assert.ok(r.log.feige.filter(e=>e.includes('findConversations')).length>=2,'反查后应再匹配一次');
});
test('反查失败不影响工单落盘（只是没有会话入口）',async()=>{
 const r=rig();r.env.list=listOf(adapterItem());r.env.convs={};r.env.lookup={};
 await r.m.syncShop(SHOP);
 assert.equal(r.tickets().length,1);assert.equal(r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)).ticket[0].aftersale.chatId,null);
});
test('去抖店后台处理：只放行本模块生成、且已跟踪的售后单链接',async()=>{
 const r=rig();r.env.list=listOf(adapterItem());await r.m.syncShop(SHOP);
 const url=r.m.decorate(SHOP.id,r.workspace.view(SHOP.id)).ticket[0].aftersale.openUrl;
 assert.equal(await r.m.openOfficial(url),true);assert.deepEqual(r.opened,[[SHOP.id,'https://fxg.jinritemai.com/ffa/maftersale/aftersale/detail-v3?aftersale_id=100000000000001347']]);
 for(const bad of [url.replace('100000000000001347','100000000000001999'),url.replace('fxg.jinritemai.com','evil.example.com'),url.replace('#yike-shop=shop-dy-1','#yike-shop=other'),url.replace('detail-v3','list'),url.replace('?','?x=1&'),'javascript:alert(1)','https://fxg.jinritemai.com/ffa/maftersale/aftersale/detail-v3?aftersale_id=100000000000001347'])
  assert.equal(await r.m.openOfficial(bad),false,bad);
 assert.equal(r.opened.length,1);
});
test('定时：按店铺间隔拉取（默认 3 分钟），非抖店不拉',async()=>{
 const r=rig();r.env.list=listOf();await r.m.tick();await r.m.tick();assert.equal(r.log.fxg.filter(x=>x.includes('aftersaleList')).length,1);
 r.env.now+=AS.DEFAULT_MS;await r.m.tick();assert.equal(r.log.fxg.filter(x=>x.includes('aftersaleList')).length,2);
 assert.equal(AS.createAftersaleMonitor({dir:os.tmpdir(),workspace:{},shops:()=>[],feige:()=>{},fxg:()=>{},intervalMs:1000}).intervalMs,60000,'最短 1 分钟');
});

(async()=>{let failed=0;for(const [name,fn] of tests){try{await fn();console.log('  ✓',name);}catch(e){failed++;console.log('  ✗',name,'\n   ',e.message);}}
 console.log(failed?`售后监控测试：${failed} 项失败`:`售后监控测试：全部 ${tests.length} 项通过`);process.exitCode=failed?1:0;})();
