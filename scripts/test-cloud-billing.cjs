'use strict';
// 客户端计费（src/main/cloud-billing.js + ai.js createCloudClient + renderer/billing-meter.js）：
// 本机电脑 ID 持久化、请求头、错误到中文提示、白名单摘要；对真实 apps/brain（内存存储 + 真实 apps/auth + 假模型）端到端：
// 登记电脑 → 超限 403 中文 → AI 调用带 X-Yike-Device → 余额不足弹「余额不足,请及时充值,以免影响您正常使用」；渲染端算力条与弹窗。
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),p=require('node:path'),http=require('node:http');
const {createHash,randomBytes}=require('node:crypto');
const cb=require('../src/main/cloud-billing'),ai=require('../src/main/ai');

test('本机电脑 ID：首次生成并持久化（0600），之后稳定；上报的是摘要，不是原始随机值',t=>{
 const dir=fs.mkdtempSync(p.join(os.tmpdir(),'yike-dev-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const k1=cb.loadDeviceKey(dir),k2=cb.loadDeviceKey(dir),raw=fs.readFileSync(p.join(dir,'yike-device-id'),'utf8').trim();
 a.match(k1,/^[0-9a-f]{64}$/);a.equal(k1,k2);a.match(raw,/^[0-9a-f]{64}$/);a.notEqual(k1,raw);
 if(process.platform!=='win32')a.equal(fs.statSync(p.join(dir,'yike-device-id')).mode&0o777,0o600);
 fs.writeFileSync(p.join(dir,'yike-device-id'),'坏数据');a.notEqual(cb.loadDeviceKey(dir),k1,'损坏后重新生成');
 a.equal(cb.deviceName('前台‮MacBook.local\n'),'前台MacBook');a.equal(cb.deviceName('','darwin'),'Mac 电脑');a.equal(cb.deviceName('x'.repeat(99)).length,64);
 a.equal(cb.shopKey('shop-1'),createHash('sha256').update('shop-1').digest('hex'));
 for(const o of ['http://127.0.0.1:14815','http://localhost:1','http://[::1]:9'])a.equal(cb.isLocalOrigin(o),true,o);
 a.equal(cb.isLocalOrigin('https://203.0.113.10'),false);
});

test('错误到中文提示：余额不足固定文案 + 去充值；电脑超限 / 被下线锁定；未知错误不弹',()=>{
 const x=cb.alertFor('points_insufficient','任意服务端文字');
 a.deepEqual([x.title,x.message,x.action,x.url,!!x.lock],['AI 算力余额不足','余额不足,请及时充值,以免影响您正常使用','去充值',cb.RECHARGE_URL,false]);
 const d=cb.alertFor('device_limit','当前版本最多允许 1 台电脑登录，请升级','https://203.0.113.10/pricing/?from=client');
 a.equal(d.lock,true);a.equal(d.action,'去升级');a.equal(d.message,'当前版本最多允许 1 台电脑登录，请升级');
 a.equal(cb.alertFor('device_not_registered').lock,true);a.equal(cb.alertFor('feature_disabled','当前版本未开通图片识别，请升级').action,'去升级');
 a.equal(cb.alertFor('device_limit','x','javascript:alert(1)').url,cb.RECHARGE_URL,'只接受 https 充值地址');
 a.equal(cb.alertFor('rate_limited'),null);a.equal(cb.alertFor(undefined),null);
 const s=cb.summarize({plan:{name:'企业版',cycle:'year'},subscription:{status:'active',periodEnd:2,expiresAt:3},quota:{percent:25.04,remaining:150000,total:600000,low:false},
  shops:{used:1,limit:null},devices:{used:1,limit:5,current:{registered:true}},features:{vision:true,export:false,'<b>':true},services:[{name:'代理 IP',kind:'soon'},{name:'驻场',kind:'evil'}],pricing:{welcomeBilling:false},extra:'不透传'});
 a.equal(s.plan,'企业版');a.equal(s.percent,25.04);a.deepEqual(s.devices,{used:1,limit:5});a.deepEqual(s.services,[{name:'代理 IP',kind:'soon'},{name:'驻场',kind:'service'}]);
 a.equal(s.welcomeBilling,false);a.equal('extra' in s,false);a.equal(cb.summarize({quota:{percent:180}}).percent,100);
});

test('计费请求：带易客令牌与 X-Yike-Device；店铺用 id 的 SHA-256；服务端错误转为 BillingError；未登录不发请求',async()=>{
 const seen=[];const key='a'.repeat(64);
 const fake=async(url,init)=>{seen.push({url,init});const body=url.endsWith('/v1/billing/devices')&&init.method==='POST'?{error:{code:'device_limit',message:'当前版本最多允许 1 台电脑登录，请升级',rechargeUrl:'https://x.test/p',limit:1}}:{ok:true};
  return {ok:!body.error,status:body.error?403:200,json:async()=>body};};
 const c=cb.createBillingClient({origin:'https://203.0.113.10',getToken:()=>'tok',deviceKey:key,deviceName:'前台',fetch:fake});
 await c.me();await c.bindShop({id:'local-shop-1',platform:'douyin',name:'抖店\u0000一号'});
 a.equal(seen[0].url,'https://203.0.113.10/v1/billing/me');a.equal(seen[0].init.headers.authorization,'Bearer tok');a.equal(seen[0].init.headers['x-yike-device'],key);
 a.deepEqual(JSON.parse(seen[1].init.body),{shopKey:cb.shopKey('local-shop-1'),platform:'douyin',name:'抖店一号'});
 await a.rejects(c.registerDevice(),e=>e.billing&&e.code==='device_limit'&&e.status===403&&e.limit===1&&e.rechargeUrl==='https://x.test/p'&&e.message==='当前版本最多允许 1 台电脑登录，请升级');
 const n=cb.createBillingClient({origin:'https://203.0.113.10',getToken:()=>'',deviceKey:key,fetch:()=>{throw Error('不应请求');}});
 await a.rejects(n.me(),{code:'not_signed_in'});
 a.throws(()=>cb.createBillingClient({origin:'http://203.0.113.10',getToken:()=>'t',deviceKey:key}),/HTTPS/);
 a.throws(()=>cb.createBillingClient({origin:'https://203.0.113.10',getToken:()=>'t',deviceKey:'short'}),/电脑 ID/);
});

test('AI 调用：createCloudClient 带上已登记的 X-Yike-Device；402/403 计费错误回调并给出中文',async()=>{
 const sent=[];const key='b'.repeat(64);
 const fake=async(url,init)=>{sent.push(init.headers);return {ok:false,status:402,headers:{get:()=>null},json:async()=>({error:{code:'points_insufficient',message:'余额不足,请及时充值,以免影响您正常使用',rechargeUrl:cb.RECHARGE_URL}})};};
 const hits=[];
 const cloud=ai.createCloudClient({origin:'https://203.0.113.10',getToken:()=>'tok',getDevice:()=>key,onBillingError:e=>hits.push(e),fetch:fake});
 await a.rejects(cloud.chat({messages:[{role:'user',content:'在吗'}],purpose:'welcome'}),e=>e.code==='points_insufficient'&&e.message==='AI 算力余额不足');
 a.equal(sent[0]['x-yike-device'],key);a.equal(hits.length,1);a.equal(hits[0].serverMessage,'余额不足,请及时充值,以免影响您正常使用');
 // 默认接线：cloud-billing 的共享设备与 alert 事件
 cb.setDevice(key);const alerts=[];const on=x=>alerts.push(x);cb.events.on('alert',on);
 try{
  const d=ai.createCloudClient({origin:'https://203.0.113.10',getToken:()=>'tok',fetch:fake});
  await a.rejects(d.chat({messages:[{role:'user',content:'在吗'}]}));
  a.equal(sent[1]['x-yike-device'],key);a.equal(alerts[0].message,'余额不足,请及时充值,以免影响您正常使用');a.equal(alerts[0].action,'去充值');
  cb.setDevice('不合法');const e=ai.createCloudClient({origin:'https://203.0.113.10',getToken:()=>'tok',fetch:fake});
  await a.rejects(e.chat({messages:[{role:'user',content:'x'}]}));a.equal('x-yike-device' in sent[2],false,'未登记时不带设备头');
 }finally{cb.events.off('alert',on);cb.setDevice('');}
});

// ---- 端到端：真实 apps/brain + apps/auth（本机临时目录），假模型 ----
const listen=s=>new Promise((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});
const close=s=>new Promise(r=>{s.closeAllConnections?.();s.close(r);});
test('端到端：登记电脑、电脑数超限 403、AI 调用校验设备并按次扣费、余额不足弹中文与去充值',async t=>{
 const {createApp}=require('../apps/brain/server'),{openMemoryStore}=require('../apps/brain/store');
 const auth=require('../apps/auth/server'),{openStore}=require('../apps/auth/store');
 const dir=fs.mkdtempSync(p.join(os.tmpdir(),'yike-e2e-billing-')),INTERNAL=randomBytes(32).toString('hex');
 const authStore=openStore({dir});
 const pub=auth.createApp({store:authStore,loginLimits:{cap:500,globalCap:5000}}),internal=auth.createInternalApp({store:authStore,token:INTERNAL});
 const ds=http.createServer(async(req,res)=>{for await(const _ of req);res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:'好的'}}],usage:{prompt_tokens:10,completion_tokens:5}}));});
 const [authOrigin,internalOrigin,dsOrigin]=[await listen(pub),await listen(internal),await listen(ds)];
 const store=openMemoryStore({implicitTeam:false});
 const brain=createApp({store,authOrigin,deepseekBase:dsOrigin+'/v1',deepseekKey:'sk-test',internalAdminOrigin:internalOrigin,internalAdminToken:INTERNAL,log:{error(){},warn(){}}});
 const base=await listen(brain);
 t.after(async()=>{for(const s of [brain,pub,internal,ds])await close(s);authStore.close();fs.rmSync(dir,{recursive:true,force:true});});
 const login=async(u,pw)=>(await (await fetch(authOrigin+'/v1/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u,password:pw})})).json()).token;
 const pw=()=>randomBytes(18).toString('base64url');
 const adminPw=pw();const admin=await authStore.create('boss.admin',adminPw,'admin');
 await store.setMember(admin.id,'00000000-0000-4000-8000-000000000001','admin',Date.now());
 const A=await login('boss.admin',adminPw);
 const adm=async(path,json)=>{const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+A},body:JSON.stringify(json)});return {status:r.status,body:await r.json()};};
 const team=(await adm('/v1/admin/teams',{name:'端到端店',planId:'lite',months:1})).body.team;
 const upw=pw();a.equal((await adm('/v1/admin/users',{username:'e2e.owner',password:upw,role:'operator',teamId:team.id,teamRole:'owner'})).status,201);
 const U=await login('e2e.owner',upw);
 const devDir=fs.mkdtempSync(p.join(os.tmpdir(),'yike-e2e-dev-'));t.after(()=>fs.rmSync(devDir,{recursive:true,force:true}));
 const mine=cb.createBillingClient({origin:base,getToken:()=>U,deviceKey:cb.loadDeviceKey(devDir),deviceName:'前台 MacBook'});
 const other=cb.createBillingClient({origin:base,getToken:()=>U,deviceKey:'c'.repeat(64),deviceName:'仓库电脑'});
 a.equal((await mine.registerDevice()).created,true);
 await a.rejects(other.registerDevice(),e=>e.code==='device_limit'&&e.message==='当前版本最多允许 1 台电脑登录，请升级'&&cb.alertFor(e.code,e.message,e.rechargeUrl).lock===true);
 a.equal((await mine.bindShop({id:'shop-local-1',platform:'douyin',name:'抖店一号'})).created,true);
 let me=cb.summarize(await mine.me());
 a.equal(me.plan,'轻享版');a.equal(me.cycle,'month');a.equal(me.percent,100);a.equal(me.total,6000);a.deepEqual(me.devices,{used:1,limit:1});a.deepEqual(me.shops,{used:1,limit:8});
 // AI：带本机设备头可用并按次扣；其他电脑被拒
 const alerts=[];
 const cloud=ai.createCloudClient({origin:base,getToken:()=>U,getDevice:()=>mine.deviceKey,onBillingError:e=>alerts.push(cb.reportError(e))});
 const r=await cloud.chat({messages:[{role:'user',content:'在吗'}],purpose:'reply'});a.equal(r.billing.cost,1);
 const stranger=ai.createCloudClient({origin:base,getToken:()=>U,getDevice:()=>'c'.repeat(64),onBillingError:e=>alerts.push(cb.reportError(e))});
 await a.rejects(stranger.chat({messages:[{role:'user',content:'x'}]}),{code:'device_not_registered'});
 a.equal(alerts.at(-1).lock,true);
 // 扣到 0 → 402 → 中文提示与去充值
 a.equal((await adm('/v1/admin/teams/'+team.id+'/points',{delta:-5999,reason:'端到端：清空余额'})).status,200);
 await a.rejects(cloud.chat({messages:[{role:'user',content:'在吗'}]}),{code:'points_insufficient'});
 a.deepEqual([alerts.at(-1).message,alerts.at(-1).action],['余额不足,请及时充值,以免影响您正常使用','去充值']);
 me=cb.summarize(await mine.me());a.equal(me.percent,0);a.equal(me.remaining,0);
 // 本机退出释放名额，另一台即可登记
 await mine.releaseDevice();a.equal((await other.registerDevice()).created,true);
});

test('渲染端：侧栏显示「AI 算力 剩余 xx%」与到期，点开明细；余额不足弹窗带去充值；本地模式不显示',async()=>{
 const {JSDOM}=require('jsdom');
 const src=fs.readFileSync(p.join(__dirname,'../src/renderer/billing-meter.js'),'utf8');
 async function boot(status){
  const dom=new JSDOM('<!doctype html><body><div id="hub-context" class="yk-shops"><footer class="hub-account"></footer></div></body>',{runScripts:'outside-only'});
  const w=dom.window,calls=[];const subs={};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.yike={billingStatus:async()=>status,billingRefresh:async()=>status,openRecharge:async()=>{calls.push('recharge');},dismissBilling:async()=>{calls.push('dismiss');},
   onBillingUpdate:fn=>{subs.update=fn;},onBillingAlert:fn=>{subs.alert=fn;}};
  w.eval(src);await new Promise(r=>setTimeout(r,10));
  return {w,doc:w.document,calls,subs};
 }
 const snap={plan:'专业版',cycle:'year',status:'active',unlimited:false,percent:72.4,remaining:137560,total:190000,low:false,periodEnd:Date.UTC(2027,11,10,12),expiresAt:Date.UTC(2027,11,10,12),
  shops:{used:3,limit:null},devices:{used:2,limit:5},subAccounts:{used:1,limit:5},products:{used:40,limit:10000},detailPages:{used:0,limit:10000},features:['vision'],services:[{name:'专员 1V1 配置',kind:'service'}],welcomeBilling:true};
 const {doc,calls,subs}=await boot({enabled:true,snapshot:snap});
 const m=doc.getElementById('billing-meter');
 a.equal(m.hidden,false);a.equal(m.nextElementSibling.className,'hub-account');
 a.equal(m.querySelector('.billing-meter-value').textContent,'剩余 72.4%');a.match(m.querySelector('.billing-meter-sub').textContent,/^专业版 · 到期 2027-12-10$/);
 a.equal(m.querySelector('.billing-meter-fill').style.getPropertyValue('--billing-pct'),'72.4%');
 m.click();const d=doc.querySelector('dialog.billing-sheet');a.ok(d.open);
 a.match(d.textContent,/剩余 137,560 次 \/ 本期 190,000 次/);a.match(d.textContent,/电脑登录2 \/ 5/);a.match(d.textContent,/店铺3 \/ 不限/);a.match(d.textContent,/专员 1V1 配置服务项/);
 [...d.querySelectorAll('button')].find(b=>b.textContent==='去充值').click();a.deepEqual(calls,['recharge']);
 subs.update({enabled:true,snapshot:{...snap,percent:4,low:true}});a.equal(m.dataset.level,'low');
 subs.alert({code:'points_insufficient',kind:'recharge',title:'AI 算力余额不足',message:'余额不足,请及时充值,以免影响您正常使用',action:'去充值'});
 const al=doc.querySelector('dialog.billing-alert');a.ok(al.open);a.match(al.textContent,/余额不足,请及时充值,以免影响您正常使用/);
 [...al.querySelectorAll('button')].find(b=>b.textContent==='去充值').click();a.deepEqual(calls,['recharge','recharge','dismiss']);
 // 本地模式：不显示
 const local=await boot({enabled:false,snapshot:null});a.equal(local.doc.getElementById('billing-meter').hidden,true);
 // 被锁定后的登录页：弹出电脑数已满说明
 const locked=await boot({enabled:false,snapshot:null,blocked:{code:'device_limit',kind:'device',title:'电脑登录数已满',message:'当前版本最多允许 1 台电脑登录，请升级',action:'去升级'}});
 a.match(locked.doc.querySelector('dialog.billing-alert').textContent,/最多允许 1 台电脑登录/);
});
