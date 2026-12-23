'use strict';
// 本地预览后台界面：真实 apps/brain + apps/auth（内存存储，重启即清空）+ 假模型，灌入演示数据。只监听 127.0.0.1，不连线上、不写库。
// 用法：node scripts/dev-admin-ui.cjs   →  http://127.0.0.1:14890/admin/
// 账号 admin，密码见启动输出（或用 DEV_ADMIN_PASSWORD 指定）。静态文件启动时读入内存，改了 admin-ui 需重启。
const path=require('node:path'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),{randomBytes}=require('node:crypto');
const root=path.resolve(__dirname,'..'),PORT=Number(process.env.DEV_ADMIN_PORT)||14890,DAY=86400000,HOUR=3600000;
const pick=a=>a[Math.floor(Math.random()*a.length)];

async function main(){
 let clock=Date.now();const now=()=>clock; // 演示数据的「当前时间」可回拨，用来造出历史用量、到期与过期
 const {createApp}=require(path.join(root,'apps/brain/server')),{openMemoryStore}=require(path.join(root,'apps/brain/store'));
 const auth=require(path.join(root,'apps/auth/server')),{openStore}=require(path.join(root,'apps/auth/store'));
 const {INTERNAL_TEAM_ID}=require(path.join(root,'apps/brain/billing-seed'));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-dev-admin-')),INTERNAL=randomBytes(32).toString('hex');
 const authStore=openStore({dir});
 const pub=auth.createApp({store:authStore,limits:{cap:1e6,globalCap:1e6},loginLimits:{cap:5000,globalCap:50000}}),internal=auth.createInternalApp({store:authStore,token:INTERNAL});
 const ds=http.createServer(async(req,res)=>{for await(const _ of req);res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:'好的'}}],usage:{prompt_tokens:10,completion_tokens:5}}));});
 const listen=s=>new Promise((ok,no)=>{s.once('error',no);s.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+s.address().port));});
 const [authOrigin,internalOrigin,dsOrigin]=[await listen(pub),await listen(internal),await listen(ds)];
 const store=openMemoryStore({now,implicitTeam:false});
 const brain=createApp({store,now,authOrigin,deepseekBase:dsOrigin+'/v1',deepseekKey:'sk-dev',internalAdminOrigin:internalOrigin,internalAdminToken:INTERNAL,
  perMinuteCap:1e6,adminPerMinute:1e6,log:{error(){},warn(){}}});
 const brainOrigin=await listen(brain);
 // 线上由网关把账号接口转给账号服务、其余转给 brain；本地用一个小反向代理按路径分发，让后台页面保持同源
 const authPaths=['/v1/login','/v1/me','/v1/logout','/v1/password'];
 const proxy=http.createServer((req,res)=>{
  const u=new URL(authPaths.includes(req.url.split('?')[0])?authOrigin:brainOrigin);
  const preq=http.request({method:req.method,host:u.hostname,port:u.port,path:req.url,headers:req.headers},pres=>{res.writeHead(pres.statusCode,pres.headers);pres.pipe(res);});
  preq.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.pipe(preq);
 });
 try{await new Promise((ok,no)=>{proxy.once('error',no);proxy.listen(PORT,'127.0.0.1',ok);});}
 catch{console.error('端口 '+PORT+' 已被占用。换一个端口：DEV_ADMIN_PORT=14891 node scripts/dev-admin-ui.cjs');process.exit(1);}
 const base='http://127.0.0.1:'+PORT;
 const pw=()=>randomBytes(15).toString('base64url');
 const login=async(u,p)=>(await (await fetch(authOrigin+'/v1/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u,password:p})})).json()).token;
 const adm=async(method,p,json)=>{const r=await fetch(base+p,{method,headers:{'content-type':'application/json',authorization:'Bearer '+A},body:json?JSON.stringify(json):undefined});
  const body=await r.json().catch(()=>null);if(!r.ok)throw Error(method+' '+p+' → '+r.status+' '+JSON.stringify(body));return body;};
 let A;
 const step=async(name,fn)=>{try{await fn();}catch(e){console.error('[演示数据] '+name+' 未完成：'+e.message);}finally{clock=Date.now();}};

 clock=Date.now()-150*DAY;
 const adminPw=process.env.DEV_ADMIN_PASSWORD||pw();
 const admin=await authStore.create('admin',adminPw,'admin');
 await store.setMember(admin.id,INTERNAL_TEAM_ID,'admin',now());
 clock=Date.now();A=await login('admin',adminPw);

 const T={},U={};
 await step('团队',async()=>{
  const plans=(await store.listPlans()).filter(p=>p.listed).sort((a,b)=>a.sort-b.sort),paid=plans.filter(p=>!p.trial_days),monthly=paid.filter(p=>p.cycle==='month'),yearly=paid.filter(p=>p.cycle==='year'),trial=plans.find(p=>p.trial_days),lite=monthly[0],pro=monthly[1]||lite;
  const team=async(key,ago,name,planId,extra={})=>{clock=Date.now()-ago*DAY;T[key]=(await adm('POST','/v1/admin/teams',{name,planId,...extra})).team;};
  await team('mumu',75,'杭州木木母婴',lite.id,{months:3,note:'联系人：木木'});
  await adm('POST','/v1/admin/teams/'+T.mumu.id+'/addons',{addonId:'seat-1',count:2});
  await team('youpin',42,'广州优品数码',pro.id,{months:1});
  await team('chengmei',27,'上海澄美家居',pro.id,{months:1});
  await team('shiguang',13,'成都拾光宠物',lite.id,{months:1});
  await team('yunqi',6,'北京云启文创',(yearly[0]||pro).id,{months:12});
  await adm('POST','/v1/admin/teams/'+T.yunqi.id+'/addons',{addonId:'seat-1',count:1});
  await team('xingye',2,'深圳星野户外',trial.id,{});
  await team('yueji',1,'武汉悦己美妆',lite.id,{months:1});
  await team('qinglan',9,'青岛青澜服饰',lite.id,{months:1});
 });
 await step('账号',async()=>{
  const user=async(name,team,role,ago)=>{clock=Date.now()-ago*DAY;const p=pw();await adm('POST','/v1/admin/users',{username:name,password:p,role:'operator',teamId:team?T[team].id:null,teamRole:role||null});U[name]=p;};
  await user('lin.qing','mumu','owner',74);await user('zhou.nan','mumu','agent',60);await user('chen.jia','mumu','agent',20);
  await user('he.yang','youpin','owner',41);await user('wu.fang','chengmei','owner',26);await user('ye.ming','shiguang','owner',12);
  await user('tang.xin','yunqi','owner',5);await user('xu.lu','yunqi','agent',3);await user('lu.yao','xingye','owner',1);
  await user('song.wei','yueji','owner',0);await user('jia.kang','qinglan','owner',8);await user('shen.mo',null,null,30);
 });
 const byName=new Map();
 await step('用量',async()=>{
  const list=(await adm('GET','/v1/admin/users')).users;for(const u of list)byName.set(u.username,u);
  const active=list.filter(u=>u.team),purposes=['reply','reply','reply','reply','summary','summary','triage','welcome'],errors=['upstream_timeout','upstream_busy','rate_limited','upstream_error'];
  const shops=['shop-tn-01','shop-tn-02','shop-yp-01','shop-cm-01','shop-sg-01','shop-yq-01'];
  for(let d=59;d>=0;d--){
   const day=Date.now()-d*DAY,n=Math.max(6,Math.round(34+26*Math.sin(d/2.9)+14*Math.cos(d/1.7))-(d%7<2?14:0));
   for(let i=0;i<n;i++){
    const u=pick(active),p=pick(purposes),ok=Math.random()>.034,img=Math.random()<.16?1+Math.floor(Math.random()*3):0;
    await store.record({user_id:u.id,at:day+Math.floor(Math.random()*23*HOUR),purpose:p,prompt_tokens:700+Math.floor(Math.random()*2600)+(p==='reply'?900:0),
     completion_tokens:p==='reply'?110+Math.floor(Math.random()*280):40+Math.floor(Math.random()*90),latency_ms:ok?480+Math.floor(Math.random()*2700):12000+Math.floor(Math.random()*9000),
     ok,error_code:ok?null:pick(errors),images:img,shop_id:Math.random()<.72?pick(shops):null});
   }
  }
 });
 await step('流水与占用',async()=>{
  const cb=require(path.join(root,'src/main/cloud-billing')),ai=require(path.join(root,'src/main/ai')),clients=[];
  for(const [teamKey,owner,shops] of [['mumu','lin.qing',['shop-tn-01','shop-tn-02']],['youpin','he.yang',['shop-yp-01']],['chengmei','wu.fang',['shop-cm-01']],['shiguang','ye.ming',['shop-sg-01']],['yunqi','tang.xin',['shop-yq-01']],['yueji','song.wei',[]]]){
   const tok=await login(owner,U[owner]),dev=fs.mkdtempSync(path.join(os.tmpdir(),'yike-dev-dev-')),key=cb.loadDeviceKey(dev);
   const bill=cb.createBillingClient({origin:base,getToken:()=>tok,deviceKey:key,deviceName:'前台 MacBook'});
   try{await bill.registerDevice();for(const s of shops)await bill.bindShop({id:s,platform:'douyin',name:s});}catch{}
   clients.push(ai.createCloudClient({origin:base,getToken:()=>tok,getDevice:()=>key}));
  }
  for(let d=29;d>=0;d--){clock=Date.now()-d*DAY-2*HOUR;for(let i=0;i<6;i++){try{await pick(clients).chat({messages:[{role:'user',content:'在吗'}],purpose:'reply'});}catch{}}}
  clock=Date.now()-3*DAY;await adm('POST','/v1/admin/teams/'+T.mumu.id+'/addons',{addonId:'points-5k',count:1,note:'演示：加购算力包'});
  clock=Date.now()-2*DAY;await adm('POST','/v1/admin/teams/'+T.yunqi.id+'/addons',{addonId:'seat-1',count:2});
  clock=Date.now()-6*HOUR;await adm('POST','/v1/admin/teams/'+T.qinglan.id+'/status',{status:'paused',reason:'演示：客户要求暂停'});
  clock=Date.now();const low=(await adm('GET','/v1/admin/teams/'+T.yueji.id)).team;
  const left=low.quota?.remaining??low.quota?.total??null;
  if(left>20)await adm('POST','/v1/admin/teams/'+T.yueji.id+'/points',{delta:-(left-12),reason:'演示：扣到接近用完'});
 });
 await step('额度与审计',async()=>{
  clock=Date.now()-5*DAY;await adm('POST','/v1/admin/users/lin.qing/quota',{dailyTokens:260000});
  clock=Date.now()-4*DAY;await adm('POST','/v1/admin/users/zhou.nan/quota',{dailyTokens:120000});
  clock=Date.now()-1*DAY;await adm('POST','/v1/admin/users/he.yang/quota',{dailyTokens:0});
  clock=Date.now();
 });
 console.log('易客后台本地预览：'+base+'/admin/');
 console.log('账号 admin　密码 '+adminPw+'　（演示数据只存在内存里，关掉进程即清空）');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
