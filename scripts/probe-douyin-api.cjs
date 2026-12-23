'use strict';
// 抖店只读接口标定（开发用）。复用 scripts/probe-douyin.cjs 的持久分区，登录一次即可反复跑。
// 目的：在写正式代码之前，把规格书里标「待标定」的四件事一次问清楚：
//   1) 售后列表 / 物流（fxg 域）在 fxg 页面里能不能直接 fetch；
//   2) 飞鸽页能不能打到 pigeon 域（跨域），以决定备注/状态走哪条通道；
//   3) 飞鸽 IM 模块里 sendVideo 的参数个数与源码签名；
//   4) currentuser 返回的客服 ID（cid），在线状态接口要用。
// 默认零写操作；--write 才会对指定订单写一条备注（用于验证 code 0 与回读）。
// 用法：
//   node_modules/.bin/electron scripts/probe-douyin-api.cjs
//   node_modules/.bin/electron scripts/probe-douyin-api.cjs --write --order=1234567890 --remark=测试备注
const {app,BrowserWindow}=require('electron');
const path=require('node:path');
const readline=require('node:readline');
const {applyStealth}=require('../src/main/stealth');

const PART='persist:probe-douyin';
const FXG_LIST='https://fxg.jinritemai.com/ffa/mshop/aftersale/list';
const FXG_INIT='https://fxg.jinritemai.com/login/common';
const FEIGE='https://im.jinritemai.com/pc_seller_v2/main/workspace';
const PIGEON='https://pigeon.jinritemai.com';

const args=process.argv.slice(2);
const WRITE=args.includes('--write');
const ORDER=(args.find(a=>a.startsWith('--order='))||'').slice(8);
const REMARK=(args.find(a=>a.startsWith('--remark='))||'').slice(9)||'易客标定备注';

app.setPath('userData',path.join(app.getPath('appData'),'YikeAI-Probe-Douyin'));

const LIST_BODY={
  pageSize:10,page:1,order_by:['status_deadline asc'],conf_version:'v13',search_receiver:'',
  after_sale_status:'after_sale_audit',after_sale_type:'',reason:'',negotiate_status:'',
  order_flag:[],order_logistics_state:[],appid:1,__token:'',_bid:'ffa_aftersale',aid:4272,
  aftersale_platform_source:'fxg',_lid:''
};
const LIST_URL='/after_sale/pc/list?appid=1&__token=&_bid=ffa_aftersale&aid=4272&aftersale_platform_source=fxg&_lid=';

const J=v=>JSON.stringify(v);

// ---- 页面内执行的探针（字符串，避免任何 Node 侧依赖）----
const P={
  fxAfterSaleLink:`(function(){
    var a=document.querySelector('a[href*="aftersale"],a[href*="after_sale"]');
    return a?a.getAttribute('href'):null;
  })()`,
  fxList:`(async function(){
    try{
      var r=await fetch(${J(LIST_URL)},{method:'POST',credentials:'include',
        headers:{'Content-Type':'application/json;charset=UTF-8','Accept':'application/json, text/plain, */*'}},
        body:${J(J.stringify(LIST_BODY))}});
      var t=await r.text(),j=null;try{j=JSON.parse(t)}catch(e){}
      var items=j&&j.data&&Array.isArray(j.data.items)?j.data.items:[];
      return {http:r.status,code:j&&j.code,st:j&&j.st,msg:j&&(j.msg||j.message),
        total:j&&j.data&&j.data.total,count:items.length,
        keys:items[0]?Object.keys(items[0]):[],
        sample:items.slice(0,2),
        raw:j?undefined:String(t).slice(0,300)};
    }catch(e){return {error:String(e&&e.message||e)}}
  })()`,
  fxLogistics:order=>`(async function(){
    try{
      var r=await fetch('/api/order/getOrderLogistics?order_id='+encodeURIComponent(${J(order)}),{credentials:'include'});
      var t=await r.text(),j=null;try{j=JSON.parse(t)}catch(e){}
      return {http:r.status,code:j&&j.code,st:j&&j.st,keys:j&&j.data?Object.keys(j.data):[],
        first:j&&j.data&&j.data.logistics&&j.data.logistics[0]?{
          name:j.data.logistics[0].logistics_name,code:j.data.logistics[0].logistics_code,
          trace:j.data.logistics[0].trace&&j.data.logistics[0].trace[0]}:null,
        raw:j?undefined:String(t).slice(0,300)};
    }catch(e){return {error:String(e&&e.message||e)}}
  })()`,
  // 从非 pigeon 域打 pigeon：只读、只为判断是否被 CORS 拦。
  crossToPigeon:origin=>`(async function(){
    try{
      var r=await fetch(${J(PIGEON+'/backstage/currentuser?biz_type=4&PIGEON_BIZ_TYPE=2&_pms=1&FUSION=true')},{credentials:'include'});
      var t=await r.text();var j=null;try{j=JSON.parse(t)}catch(e){}
      return {from:${J(origin)},http:r.status,code:j&&j.code,ok:!!j,keys:j&&j.data?Object.keys(j.data):[],raw:j?undefined:String(t).slice(0,200)};
    }catch(e){return {from:${J(origin)},error:String(e&&e.message||e)}}
  })()`,
  // 飞鸽页面里读自身 IM 模块与状态库。只读 req.c 已执行模块，不调用 req(id)。
  feigeIntrospect:`(function(){
    var key=Object.keys(window).find(function(k){return k.indexOf('@ecom-vmok/pigeon-im-pc')===0});
    if(!key||!Array.isArray(window[key]))return {err:'no-chunk',url:location.href};
    var req=null;
    try{window[key].push([['probe_'+Date.now()],{},function(r){req=r}]);}catch(e){return {err:'push:'+e.message}}
    if(!req||!req.c)return {err:'no-require'};
    var ids=Object.keys(req.c),out={im:null,store:null,scanned:ids.length};
    for(var i=0;i<ids.length;i++){
      var e=null;try{e=req.c[ids[i]].exports}catch(_){continue}
      if(!e)continue;
      var im=e.im&&typeof e.im.sendText==='function'?e.im:(typeof e.sendText==='function'&&typeof e.sendVideo==='function'?e:null);
      if(im&&!out.im){out.im={module:ids[i],methods:{}};
        ['sendText','sendVideo','sendImage','sendGoodsCard','sendTransferService','sendLogisticsCard','sendAfterSalesProgressCard'].forEach(function(m){
          out.im.methods[m]=typeof im[m]==='function'?String(im[m]).slice(0,260):null;});}
      if(!out.store&&typeof e._2==='function'){
        var s=null;try{s=e._2(function(v){return v})}catch(_){}
        if(s&&(s.buyerMap||s.conversationsInfo)){
          var self=(s.selfInfo||{}),ui=s.uiState||{};
          out.store={module:ids[i],selfId:self.id,selfName:self.screenName,shopName:s.shopInfo&&s.shopInfo.name,
            onlineStatus:ui.customerServiceData&&ui.customerServiceData.onlineStatus,
            loginExpired:!!self.loginExpired,robot:!!s.shopRobotSwitch,
            convCount:s.conversationsInfo&&s.conversationsInfo.conversationMap?s.conversationsInfo.conversationMap.size:null};}
      }
      if(out.im&&out.store)break;
    }
    return out;
  })()`,
  // 走飞鸽自己的 http 封装（baseURL 指向 pigeon，自动带签名）。
  feigeHttp:`(async function(){
    try{
      var key=Object.keys(window).find(function(k){return k.indexOf('@ecom-vmok/pigeon-im-pc')===0});
      var req=null;window[key].push([['probe_'+Date.now()],{},function(r){req=r}]);
      var ids=Object.keys(req.c),h=null;
      for(var i=0;i<ids.length;i++){var e=null;try{e=req.c[ids[i]].exports}catch(_){continue}
        if(e&&typeof e.get==='function'&&typeof e.post==='function'&&e.instance){h=e;break}}
      if(!h)return {err:'no-http-module'};
      var r=await h.get('/backstage/currentuser',{});
      return {via:'feige-http',keys:r&&r.data?Object.keys(r.data):[],code:r&&r.code,data:r&&r.data};
    }catch(e){return {error:String(e&&e.message||e)}}
  })()`,
  pigeonCurrentUser:`(async function(){
    try{
      var r=await fetch(${J(PIGEON+'/backstage/currentuser?biz_type=4&PIGEON_BIZ_TYPE=2&_pms=1&FUSION=true')},{credentials:'include'});
      var t=await r.text(),j=null;try{j=JSON.parse(t)}catch(e){}
      return {http:r.status,code:j&&j.code,keys:j&&j.data?Object.keys(j.data):[],raw:j?undefined:String(t).slice(0,200)};
    }catch(e){return {error:String(e&&e.message||e)}}
  })()`,
  // 售后单 → 买家会话反查（只读）：验证智客 queryOriginUid 协议在本店是否返回 security_user_id。
    queryOrigin:(aqb,order)=>`(async function(){
      try{
        var u=${J(PIGEON+'/backstage/queryOriginUid')}+'?user_id='+encodeURIComponent(${J(aqb)})+'&from_order='+encodeURIComponent(${J(order)})+
          '&biz_type=4&PIGEON_BIZ_TYPE=2&_pms=1&device_platform=web&FUSION=true';
        var r=await fetch(u,{credentials:'include',headers:{'Accept':'application/json, text/plain, */*'}});
        var t=await r.text(),j=null;try{j=JSON.parse(t)}catch(e){}
        return {http:r.status,code:j&&j.code,st:j&&j.st,msg:j&&(j.msg||j.message),
          securityUid:j&&j.data&&j.data.security_user_id,ext:j&&j.data&&j.data.ext,
          keys:j&&j.data?Object.keys(j.data):[],raw:j?undefined:String(t).slice(0,300)};
      }catch(e){return {error:String(e&&e.message||e)}}
    })()`,
    // 在线状态结构：打印 status()/uiState 里与接待状态相关的键，用于确定小休取值（不改状态）。
    statusShape:`(function(){
        try{
          var s=null;try{s=window.__sp&&window.__sp.status?window.__sp.status():null}catch(e){s={error:String(e&&e.message||e)}}
          var t=(document.body&&document.body.innerText||'').slice(0,4000);
          var seen=[...new Set((t.match(/在线|小休|离线|忙碌|接待中/g)||[]))].slice(0,10);
          return {status:s,domTexts:seen};
        }catch(e){return {error:String(e&&e.message||e)}}
      })()`,
    writeRemark:order=>`(async function(){
    try{
      var r=await fetch(${J(PIGEON+'/backstage/workshop/addRemark?PIGEON_BIZ_TYPE=2&_pms=1')},{method:'POST',credentials:'include',
        headers:{'Content-Type':'application/json;charset=UTF-8','Accept':'application/json, text/plain, */*','x-secsdk-csrf-token':'DOWNGRADE'},
        body:JSON.stringify({order_id:${J(order)},remark_info:{is_add_remark:true,is_add_star:true,remark:${J(REMARK)},star:4},order_remark_auto_expand:false})});
      var t=await r.text(),j=null;try{j=JSON.parse(t)}catch(e){}
      return {http:r.status,code:j&&j.code,msg:j&&(j.msg||j.message),raw:j?undefined:String(t).slice(0,200)};
    }catch(e){return {error:String(e&&e.message||e)}}
  })()`
};

function open(url,title){
  const win=new BrowserWindow({width:1440,height:900,title,show:true,
    webPreferences:{partition:PART,contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.webContents.setWindowOpenHandler(({url:u})=>{
    if(/^https:\/\/([a-z0-9-]+\.)*jinritemai\.com\//i.test(u))setImmediate(()=>{if(!win.isDestroyed())void win.loadURL(u).catch(()=>{})});
    return {action:'deny'};
  });
  win.webContents.on('will-navigate',(e,u)=>{
    if(!/^https:\/\/([a-z0-9-]+\.)*jinritemai\.com\//i.test(u))e.preventDefault();
  });
  void (async()=>{await win.loadURL('about:blank');await applyStealth(win.webContents);await win.loadURL(url).catch(err=>console.log('load error',err.message));})();
  return win;
}

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const run=(wc,code)=>wc.executeJavaScript(code,true).catch(e=>({error:String(e&&e.message||e)}));
function line(){return new Promise(r=>{const rl=readline.createInterface({input:process.stdin,output:process.stdout});rl.question('\n登录并进入目标页面后按回车继续…',()=>{rl.close();r();});});}
const show=(k,v)=>console.log('\n=== '+k+'\n'+JSON.stringify(v,null,2));

app.whenReady().then(async ()=>{
  const fxg=open(FXG_INIT,'易客 · 抖店 API 标定（fxg）');
  const feige=open(FEIGE,'易客 · 抖店 API 标定（飞鸽）');
  await sleep(1500);
  console.log('\n两个窗口共用分区 '+PART+'。');
  console.log('1) 在 fxg 窗口登录并选店，进入「售后 > 售后工作台」列表页；');
  console.log('2) 在飞鸽窗口确认已进入工作台（不是登录页）。');
  await line();

  const fxgWc=fxg.webContents, fgWc=feige.webContents;
  console.log('\nURL: fxg='+fxgWc.getURL()+'\n     feige='+fgWc.getURL());

  // 1. fxg 域：售后列表
  const list=await run(fxgWc,P.fxList);
  show('fxg /after_sale/pc/list',list);
  const orderId=list&&list.sample&&list.sample[0]&&list.sample[0].order_info
    ? (list.sample[0].order_info.related_order_info?.[0]?.order_id||list.sample[0].order_info.order_id||'')
    : '';
  if(orderId)show('fxg /api/order/getOrderLogistics',await run(fxgWc,P.fxLogistics(String(orderId))));
  else console.log('\n未从售后样本里取到 order_id，跳过物流探针。');

  // 2. 跨域：fxg 页 -> pigeon
  show('fxg -> pigeon /backstage/currentuser',await run(fxgWc,P.crossToPigeon('fxg')));

  // 3. 飞鸽页：模块自省
  const intro=await run(fgWc,P.feigeIntrospect);
  show('feige 模块自省（sendVideo 签名 / selfId / onlineStatus）',intro);

  // 4. 飞鸽页：自带 http 封装 & 跨域到 pigeon
  show('feige http() /backstage/currentuser',await run(fgWc,P.feigeHttp));
  show('feige -> pigeon 直连',await run(fgWc,P.pigeonCurrentUser));
  show('feige -> pigeon 售后列表（预期被 CORS 拦，用于确认边界）',await run(fgWc,`(async function(){
    try{var r=await fetch(${J('https://fxg.jinritemai.com'+LIST_URL)},{method:'POST',credentials:'include',
      headers:{'Content-Type':'application/json'},body:${J(J.stringify(LIST_BODY))}});
      return {http:r.status};}catch(e){return {error:String(e&&e.message||e)}}
  })()`));

  // 4.5 售后 → 买家会话反查（只读）：验证 queryOriginUid 的真实返回结构。
    const sample=(list&&Array.isArray(list.sample)&&list.sample[0])||{};
    let aqb='';
    try{const b=(sample.buttons||[]).find(x=>x&&/im_contact|contact/i.test(String(x.button||'')));if(b&&b.server_url)aqb=new URL(b.server_url).searchParams.get('otherSideId')||'';}catch(e){}
    if(!aqb){const m=JSON.stringify(sample).match(/"(?:user_id|buyer_id|other_side_id)"\s*:\s*"([A-Za-z0-9_\-]{40,200})"/);if(m)aqb=m[1];}
    if(orderId&&aqb)show('feige -> pigeon queryOriginUid（只读）',await run(fgWc,P.queryOrigin(aqb,String(orderId))));
    else console.log('\n样本缺 orderId 或 AQB，跳过反查探针。');
    show('接待状态结构（只读，用于确定小休取值）',await run(fgWc,P.statusShape));

    // 5. 写：订单备注（显式开启）
  if(WRITE){
    if(!ORDER){console.log('\n--write 需要 --order=<订单号>');}
    else show('feige -> pigeon addRemark（写）',await run(fgWc,P.writeRemark(ORDER)));
  }else{
    console.log('\n跳过写接口。需要验证备注可加：--write --order=<订单号> --remark=测试');
  }

  console.log('\n标定完成。把以上 JSON 原样贴回，即可确定通道与参数。窗口保持打开，Ctrl+C 退出。');
}).catch(e=>{console.error(e);app.exit(1)});
app.on('window-all-closed',()=>app.quit());