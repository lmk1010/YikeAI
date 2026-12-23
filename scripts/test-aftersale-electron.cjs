'use strict';
// 售后监控 Electron 侧验证（不访问真实店铺）：把 im/fxg.jinritemai.com 解析到本机 HTTPS 假服务，
// 验证「飞鸽页建隐藏 fxg 框架 → 主进程按标记找到该店 webContents → webFrameMain 在 fxg 框架内执行只读查询」整条链路。
// 用法：node_modules/.bin/electron scripts/test-aftersale-electron.cjs
const {app,BrowserWindow,session}=require('electron'),https=require('node:https'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const PORT=41000+Math.floor(Math.random()*2000);
app.commandLine.appendSwitch('host-resolver-rules',`MAP im.jinritemai.com 127.0.0.1:${PORT},MAP fxg.jinritemai.com 127.0.0.1:${PORT},EXCLUDE localhost`);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'yike-as-e2e-'));app.setPath('userData',tmp);process.on('exit',()=>fs.rmSync(tmp,{recursive:true,force:true}));
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=jinritemai.test','-days','1','-keyout',path.join(tmp,'k.pem'),'-out',path.join(tmp,'c.pem')],{stdio:'ignore'});
const ITEM={after_sale_info:{after_sale_id:'100000000000001347',after_sale_type:2,after_sale_status:6,status_deadline:Math.floor(Date.now()/1000)+3600,refund_amount:9900,after_sale_status_tag:{text:'待商家处理'}},
 order_info:{shop_order_id:'6950000000000000001',related_order_info:[{product_name:'测试商品',pay_amount:9900}],receiver_info:{receiver:'王小明',tel_sec:'138****1111',address_sec:'某路'}},text_part:{reason_text:'不想要了'},buttons:[]};
const hits=[];
const server=https.createServer({key:fs.readFileSync(path.join(tmp,'k.pem')),cert:fs.readFileSync(path.join(tmp,'c.pem'))},(req,res)=>{
 const host=String(req.headers.host||''),url=req.url;hits.push(req.method+' '+host.split(':')[0]+url.split('?')[0]);
 if(host.startsWith('im.')){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>飞鸽</title><body>feige</body>');}
 if(url.startsWith('/after_sale/pc/list')){let b='';req.on('data',d=>b+=d);return req.on('end',()=>{res.setHeader('content-type','application/json');
  const body=JSON.parse(b||'{}');res.end(JSON.stringify(body.after_sale_status==='after_sale_audit'?{code:0,st:0,total:1,data:{items:[ITEM],has_more:false}}:{code:1,msg:'bad'}));});}
 res.setHeader('content-type','text/html');res.end('<!doctype html><title>抖店</title><body>fxg</body>');
});
app.whenReady().then(async()=>{
 await new Promise(r=>server.listen(PORT,'127.0.0.1',r));
 // 绝不连真实站点：直连（系统代理会绕过 host-resolver-rules），且只信任本测试生成的自签证书，其余一律 TLS 失败。
 const ses=session.fromPartition('yike-as-e2e');await ses.setProxy({mode:'direct'});
 const mine=new (require('node:crypto').X509Certificate)(fs.readFileSync(path.join(tmp,'c.pem'))).fingerprint256.replace(/:/g,'').toLowerCase();
 ses.setCertificateVerifyProc((req,cb)=>{const fp=require('node:crypto').createHash('sha256').update(Buffer.from(req.certificate.data.replace(/-----[^-]+-----|\s/g,''),'base64')).digest('hex');cb(fp===mine?0:-2);});
 const mk=()=>new BrowserWindow({show:false,webPreferences:{session:ses,sandbox:true,contextIsolation:true}});
 const shopA=mk(),shopB=mk();
 await shopA.loadURL('https://im.jinritemai.com/pc_seller_v2/main/workspace');await shopB.loadURL('https://im.jinritemai.com/pc_seller_v2/main/workspace');
 const adapterSource=fs.readFileSync(path.join(__dirname,'../src/injected/douyin.js'),'utf8');
 for(const w of [shopA,shopB])await w.webContents.executeJavaScript(adapterSource,true);
 assert.ok(hits.filter(h=>h.startsWith('GET im.')).length===2,'飞鸽假页必须来自本机假服务：'+JSON.stringify(hits));
 const views={A:shopA,B:shopB},channels={run:(id,expr)=>views[id].webContents.executeJavaScript(expr,true)};
 const {createElectronBridge}=require('../src/main/aftersale-monitor');const bridge=createElectronBridge({channels,adapterSource});
 let ok=0;const check=(name,fn)=>{fn();ok++;console.log('  ✓',name);};
 const before=await bridge.fxg('B','window.__sp.aftersaleList({})');check('框架建立前：返回「框架未就绪」，不报错不写入',()=>assert.equal(before.code,'frame'));
 const f=await channels.run('B','window.__sp.fxgFrame()');assert.equal(f.created,true);
 for(let i=0;i<50&&!(await channels.run('B','window.__sp.fxgFrame()')).loaded;i++)await new Promise(r=>setTimeout(r,100));
 const r=await bridge.fxg('B','window.__sp.aftersaleList({status:"audit"})');
 check('按标记找到 B 店飞鸽页，并在其 fxg 框架内执行（同源调用，无 CORS）',()=>{assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.data.items.length,1);assert.equal(r.data.items[0].refundOnly,true);});
 check('跨框架回传已脱敏',()=>{const t=JSON.stringify(r);assert.ok(!/王小明|138|某路/.test(t));});
 const a=await bridge.fxg('A','window.__sp.aftersaleList({})');check('A 店没有 fxg 框架：不会误用 B 店的框架',()=>assert.equal(a.code,'frame'));
 check('请求到达（本机假）fxg 同源接口，未连真实站点',()=>assert.ok(hits.some(h=>h==='POST fxg.jinritemai.com/after_sale/pc/list')));
 console.log(`售后监控 Electron 链路：全部 ${ok} 项通过`);
 bridge.dispose();server.close();app.exit(0);
}).catch(e=>{console.error('✗',e&&e.stack||e);app.exit(1);});
