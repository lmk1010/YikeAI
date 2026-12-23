'use strict';
// 套餐、附加项、默认团队的种子数据。与 sql/005-billing-zhike.sql 的 INSERT 保持一致；档位与数值对齐竞品智客（https://zhikest.cn/pricing.html）。
// 上线后全部可在后台改，这里只是首次建表时的初始值（内存存储每次启动用它）。
// 单位：monthly_points = 每期发放的 AI 算力次数（月付每月、年付每年一整个次数池）；max_seats = 账号总数（含主账号，员工子账号 = max_seats - 1）；
// NULL 表示不限。services 为服务项（易客暂无对应软件能力，只作套餐属性展示，见 billing-core.js SERVICES）。
const {addMonths,FEATURE_KEYS,SERVICE_KEYS}=require('./billing-core');
const INTERNAL_TEAM_ID='00000000-0000-4000-8000-000000000001';
const LITE=['autoReply','agentTools','offlineAlert','autoRelogin'];
const PRO=[...LITE,'vision','refundIntercept','pddAfterSales','export'];
const ALL=['autoReply','agentTools','vision','offlineAlert','autoRelogin','refundIntercept','pddAfterSales','export'];
// 能力开关与服务项按目录顺序保存（与后台保存后的顺序一致）
const plan=(id,name,description,price_cents,price_text,cycle,monthly_points,max_shops,max_devices,max_seats,max_products,max_detail_pages,features,services,trial_days,listed,sort)=>
 ({id,name,description,price_cents,price_text,cycle,monthly_points,max_shops,max_devices,max_seats,max_products,max_detail_pages,
  features:FEATURE_KEYS.filter(k=>features.includes(k)),services:SERVICE_KEYS.filter(k=>services.includes(k)),trial_days,listed,sort});
const PLANS=[
 // 免费体验：销售开通，天数、算力、各项上限都可按客户在团队上设「自定义额度」覆盖；这里是默认值
 plan('free','免费体验','销售开通，天数与额度可设',0,'免费','month',300,1,1,1,100,100,[...PRO],[],7,true,10),
 plan('lite','轻享版','单店起步，仅主账号',36800,null,'month',6000,8,1,1,1000,1000,LITE,[],null,true,20),
 plan('pro-y','专业版','多店小团队',379000,null,'year',190000,null,5,6,10000,10000,PRO,['specialist'],null,true,30),
 plan('ent-y','企业版','多品牌多团队（推荐）',899000,null,'year',600000,null,null,31,null,null,PRO,['specialist','fingerprint','proxyIp','seniorConfig'],null,true,40),
 plan('vip-y','尊享版','大型团队',1499000,null,'year',1200000,null,null,201,null,null,PRO,['specialist','fingerprint','proxyIp','seniorConfig','hosting'],null,true,50),
 plan('custom-y','定制版','集团与深度定制',3999000,null,'year',4000000,null,null,null,null,null,PRO,['specialist','fingerprint','proxyIp','seniorConfig','hosting','onsite'],null,true,60),
 // 内部套餐：算力、店铺、坐席、电脑、学习数都不限，不上架
 plan('internal','内部无限','易客内部使用',0,'内部','month',null,null,null,null,null,null,ALL,[],null,false,90),
];
const ADDONS=[
 {id:'shop-1',kind:'shops',name:'加店铺',price_cents:2900,unit:'店 / 月',quantity:1,validity_days:null,listed:true,sort:10},
 {id:'seat-1',kind:'seats',name:'加子账号',price_cents:4900,unit:'个 / 月',quantity:1,validity_days:null,listed:true,sort:20},
 {id:'points-5k',kind:'points',name:'算力包 · 5,000 次',price_cents:11900,unit:'包',quantity:5000,validity_days:365,listed:true,sort:30},
 {id:'points-20k',kind:'points',name:'算力包 · 20,000 次',price_cents:42900,unit:'包',quantity:20000,validity_days:365,listed:true,sort:40},
 {id:'points-100k',kind:'points',name:'算力包 · 100,000 次',price_cents:199000,unit:'包',quantity:100000,validity_days:365,listed:true,sort:50},
];
function internalTeam(now){
 return {id:INTERNAL_TEAM_ID,name:'易客内部',plan_id:'internal',status:'active',cycle:'month',anchor_at:now,period_start:now,period_end:addMonths(now,1),expires_at:null,
  monthly_balance:0,addon_balance:0,period_used:0,extra_seats:0,extra_shops:0,custom_points:null,custom_seats:null,custom_shops:null,
  custom_devices:null,custom_products:null,custom_detail_pages:null,note:'系统默认团队',created_at:now,updated_at:now};
}
module.exports={INTERNAL_TEAM_ID,PLANS,ADDONS,internalTeam};
