'use strict';
// 真实 MySQL 上的计费存储：只在 YIKE_MYSQL_TEST=1 时运行，且库名必须以 yike_test_ 开头（一次性测试库）。
// 前置：在该库执行 apps/auth/sql/001-init.sql、002-user-meta.sql 与本目录 sql/001~005（004 建默认团队与旧种子，005 下架旧种子并新增智客档位）。
// 覆盖：健康检查认得 004/005 的表与列；并发 50 次扣费在行锁下不超扣、不为负；加购批次先到期先扣；店铺 / 电脑 / 商品学习上限在并发登记下不被突破。
const {test}=require('node:test'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const core=require('../billing-core');

test('真实 MySQL：计费表、并发扣费不超扣、并发登记店铺 / 电脑 / 学习不超上限',{skip:process.env.YIKE_MYSQL_TEST!=='1'},async t=>{
 assert.match(process.env.MYSQL_DATABASE||'',/^yike_test_[a-z0-9_]+$/,'只能在一次性 yike_test_* 库上运行');
 const {connectionConfig,openMySQLStore}=require('../mysql-store');
 const store=openMySQLStore(connectionConfig(process.env));t.after(()=>store.close());
 assert.equal(await store.ready(),true);
 const plans=await store.listPlans();
 assert.deepEqual(plans.filter(p=>p.listed).map(p=>p.id),['free','lite','pro-y','ent-y','vip-y','custom-y']);
 assert.ok(plans.filter(p=>['trial','std','pro','ent'].includes(p.id)).every(p=>!p.listed&&p.name.startsWith('旧·')),'旧种子下架并改名');
 const ent=plans.find(p=>p.id==='ent-y');
 assert.equal(ent.name,'企业版');assert.equal(ent.cycle,'year');assert.equal(ent.monthly_points,600000);assert.equal(ent.max_seats,31);assert.equal(ent.max_devices,null);
 assert.deepEqual(ent.services,['fingerprint','proxyIp','specialist','seniorConfig']);
 assert.equal(plans.find(p=>p.id==='internal').monthly_points,null,'内部无限');
 const rules=await store.getRules();if(rules)assert.equal(rules.welcomeBilling,true);
 const t0=Date.now(),id=randomUUID();
 await store.createTeam({id,name:'并发测试 '+id.slice(0,8),plan_id:'std',status:'active',cycle:'month',anchor_at:t0,period_start:t0,period_end:null,expires_at:null,
  monthly_balance:0,addon_balance:0,period_used:0,extra_seats:0,extra_shops:0,note:null,created_at:t0,updated_at:t0});
 const std=await store.getPlan('std');
 await store.withTeam(id,st=>core.subscribe(st,std,{months:1},t0,{}));
 // 只留 20 月度 + 10 加购
 await store.withTeam(id,st=>core.adjust(st,-5980,t0,{note:'test'}));
 await store.withTeam(id,st=>core.topup(st,10,30,t0,{}));
 const res=await Promise.all(Array.from({length:50},()=>store.withTeam(id,st=>{core.settle(st,Date.now());return core.charge(st,1,Date.now(),{});})));
 assert.equal(res.reduce((s,r)=>s+r.charged,0),30);
 const team=await store.getTeam(id);
 assert.equal(team.monthly_balance,0);assert.equal(team.addon_balance,0);
 const L=await store.listLedger({teamId:id,type:'consume',limit:100});
 assert.equal(L.total,30);assert.ok(L.rows.every(e=>e.balance_after>=0));
 assert.equal((await store.listLots(id))[0].remaining,0);
 // 并发登记店铺：标准版 3 家
 const shops=await Promise.all(Array.from({length:8},(_,i)=>store.bindShop(id,{shop_key:'key'+i+'x'.repeat(16),platform:'douyin',name:'店'+i,bound_by:null,bound_at:t0})));
 assert.equal(shops.filter(r=>r.created).length,3);assert.equal(shops.filter(r=>r.error==='shop_limit').length,5);
 assert.equal((await store.listShops(id)).length,3);
 const agg=await store.ledgerAgg(t0-1000,id);
 assert.equal(agg.filter(a=>a.type==='consume').reduce((s,a)=>s+a.outflow,0),30);
 assert.equal(await store.deletePlan('std'),'in_use');
 // 电脑：标准版（旧）不限；设为 2 台后并发登记 6 台只成功 2 台；30 天前的设备在登记时被清理
 await store.withTeam(id,st=>{st.team.custom_devices=2;st.team.custom_products=3;});
 const devs=await Promise.all(Array.from({length:6},(_,i)=>store.registerDevice(id,{device_key:'dev'+i+'x'.repeat(20),name:'电脑'+i,user_id:null,at:t0},{staleBefore:t0-30*86400000})));
 assert.equal(devs.filter(r=>r.created).length,2);assert.equal(devs.filter(r=>r.error==='device_limit').length,4);
 const hit=devs.find(r=>r.created).device;
 assert.ok(await store.touchDevice(id,hit.device_key,t0+1000,{staleBefore:t0-1,minGap:0}));
 const later=t0+31*86400000;
 assert.equal(await store.touchDevice(id,hit.device_key,later,{staleBefore:later-30*86400000}),null,'超过 30 天视为释放');
 const again=await store.registerDevice(id,{device_key:'new'+'y'.repeat(20),name:'新电脑',user_id:null,at:later},{staleBefore:later-30*86400000});
 assert.equal(again.created,true);assert.equal((await store.listDevices(id)).length,1);
 assert.ok(await store.removeDevice(id,again.device.id));
 // 学习数：上限 3，并发上报不同摘要只能进 3 个
 const learn=await Promise.all(Array.from({length:6},(_,i)=>store.learnItems(id,'product',['item'+i+'z'.repeat(20)],t0)));
 assert.equal(learn.filter(r=>!r.error).length,3);assert.deepEqual(await store.learnedCounts(id),{product:3,detail:0});
 assert.equal(await store.forgetItems(id,'product',['item0'+'z'.repeat(20),'item1'+'z'.repeat(20),'item2'+'z'.repeat(20),'item3'+'z'.repeat(20)]),3);
});
