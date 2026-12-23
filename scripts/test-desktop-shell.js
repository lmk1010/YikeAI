'use strict';
// Real desktop integration, temporary DEMO profile only. No provider keys, shops or customer data.
const assert=require('node:assert/strict'), {spawn}=require('node:child_process');
const {mkdtemp,rm}=require('node:fs/promises'), {tmpdir}=require('node:os'), {join}=require('node:path');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const executablePath=require('electron'),entry=join(__dirname,'..');
(async()=>{
 const dir=await mkdtemp(join(tmpdir(),'yike-shell-')),args=[entry,'--disable-background-networking'];
 const env={...process.env,YIKE_USER_DATA:dir,SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',SHOP_PILOT_AI_KEY:''};
 let app,second;
 try{
  app=await _electron.launch({executablePath,args,env});
  let p;for(let n=0;n<100;n++){p=app.windows().find(page=>page.url().includes('/renderer/index.html'));if(p)break;await new Promise(r=>setTimeout(r,80));}
  assert.ok(p,'找不到工作台窗口: '+app.windows().map(x=>x.url()).join(', '));p.setDefaultTimeout(10000);
  p.on('pageerror',e=>console.error(e.message));
  await p.locator('#auth-demo').click();
  await p.waitForFunction(()=>!!document.querySelector('#mode')&&document.querySelector('#mode').textContent==='本地演示');
  const nativeChildren=()=>app.evaluate(({BrowserWindow})=>{
   const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/renderer/index.html'));
   return w.contentView.children.filter(v=>v.webContents?.getURL().includes('/channel-demo/')).map(v=>({id:v.webContents.id,bounds:v.getBounds(),url:v.webContents.getURL()}));
  });
  await p.locator('#cb-launch').waitFor({state:'visible'});assert.equal((await nativeChildren()).length,0);
  await p.locator('#cb-launch').click();
  await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');
  const [initial]=await nativeChildren();assert.ok(initial?.url.startsWith('file:'));assert.ok(initial.bounds.width>800&&initial.bounds.height>400);
  await p.locator('#cb-collapse').click();await p.locator('#cb-launch').waitFor({state:'visible'});
  await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='hidden');
  assert.equal((await nativeChildren()).length,0);
  await p.locator('#cb-launch').click();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');
  assert.equal((await nativeChildren())[0].id,initial.id);
  assert.equal(await p.locator('[data-view=channel]').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#cb-back').isDisabled(),true);
  assert.equal(await p.locator('#cb-forward').isDisabled(),true);
  assert.equal(await p.locator('#cb-origin').textContent(),'本地演示');
  async function chooseSyntheticRow(id,prefix){
   await app.evaluate(async({webContents},{id,prefix})=>{
    const wc=webContents.fromId(id);
    if(!wc?.getURL().startsWith('file:')||!wc.getURL().includes('/channel-demo/index.html'))throw Error('仅测试本地演示');
    // DOM inspection here is confined to this synthetic QA fixture, never live content.
    const pt=await wc.executeJavaScript('(()=>{const b=[...document.querySelectorAll(".row")].find(x=>x.getAttribute("aria-label")?.startsWith('+JSON.stringify(prefix)+'));if(!b)throw Error("缺少演示会话");const r=b.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()');
    wc.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...pt});wc.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...pt});
   },{id,prefix});
  }
  async function locationEnds(end){
   for(let i=0;i<120;i++){if((await nativeChildren())[0]?.url.endsWith(end))return;await new Promise(r=>setTimeout(r,40));}
   assert.fail('本地浏览器导航未到达 '+end);
  }
  await chooseSyntheticRow(initial.id,'方屿');await locationEnds('#thread/b');await p.waitForFunction(()=>!document.getElementById('cb-back').disabled);
  await p.locator('#cb-back').click();await locationEnds('index.html');await p.waitForFunction(()=>!document.getElementById('cb-forward').disabled);
  await p.locator('#cb-forward').click();await locationEnds('#thread/b');await p.waitForFunction(()=>!document.getElementById('cb-reload').disabled);
  const reloaded=app.evaluate(({webContents},id)=>new Promise(resolve=>webContents.fromId(id).once('did-finish-load',()=>resolve(true))),initial.id);
  await p.locator('#cb-reload').click();await reloaded;await locationEnds('#thread/b');
  await p.locator('#cb-home').click();await locationEnds('index.html');await p.waitForFunction(()=>document.getElementById('cb-home').disabled);

  await p.locator('#add-shop').click();await p.locator('dialog[open]').waitFor();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='hidden');
  assert.equal((await nativeChildren()).length,0,'渠道视图不应遮住模态窗口');
  await p.locator('#editor-cancel-top').click();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');
  await p.locator('#add-shop').click();await p.getByLabel('店铺名称').fill('窗口测试二店');
  await p.getByRole('button',{name:'保存',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('#channel-name').textContent==='窗口测试二店'&&document.getElementById('channel-host').dataset.channelState==='ready');
  const [other]=await nativeChildren();assert.notEqual(other.id,initial.id);assert.equal(await p.locator('#cb-back').isDisabled(),true);
  await p.locator('#shops').getByRole('button',{name:/演示店 · 拼多多/}).click();
  await p.waitForFunction(()=>document.querySelector('#channel-name').textContent==='演示店 · 拼多多'&&document.getElementById('channel-host').dataset.channelState==='ready');
  assert.equal((await nativeChildren())[0].id,initial.id,'回到原店应保留同一个网页实例和未提交内容');
  assert.equal(await p.locator('#cb-back').isDisabled(),false,'第一家店的历史仍保留');
  await p.locator('[data-view=inbox]').click();
  await p.locator('#conversations .conv').first().waitFor();
  assert.equal((await nativeChildren()).length,0,'切 AI 工作区后应移走嵌入视图');
  const titleCount=await p.locator('#inbox-search').count();assert.equal(titleCount,1);
  const counts=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().filter(w=>w.isVisible()).length);
  assert.equal(await counts(),1);assert.equal(await p.locator('iframe,webview').count(),0);
  const native=await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.isVisible());return process.platform==='darwin'?w.getWindowButtonPosition():null;});
  if(process.platform==='darwin'){assert.deepEqual(native,{x:13,y:14});}
  await p.locator('[data-view=knowledge]').click();
  await p.keyboard.press(process.platform==='darwin'?'Meta+k':'Control+k');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'inbox-search');
  await p.keyboard.insertText('阿May');
  assert.equal(await p.locator('[data-view=inbox]').getAttribute('aria-pressed'),'true');
  await p.waitForFunction(()=>document.querySelectorAll('#conversations .conv').length===1);
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.querySelectorAll('#conversations .conv').length>1);
  assert.equal(await p.locator('#inbox-search').inputValue(),'');
  second=spawn(executablePath,args,{env,stdio:'ignore'});
  const code=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>{reject(Error('第二次启动没有退出'))},7000);
   second.on('exit',c=>{clearTimeout(timeout);resolve(c)});second.on('error',e=>{clearTimeout(timeout);reject(e)});
  });
  assert.equal(code,0);assert.equal(await counts(),1);
  const blocked=await p.evaluate(async()=>{const [s]=await window.yike.listShops();return window.yike.login(s.id).then(()=>false,e=>e.message.includes('本地演示不需要登录'))});
  assert.equal(blocked,true);assert.equal(await counts(),1);
  await p.locator('#conversations .conv').first().click();
  await p.waitForFunction(()=>document.querySelector('#draft')?.value.length>0);
  if(process.env.YIKE_SHELL_SCREENSHOT||process.env.YIKE_NATIVE_WINDOW_SCREENSHOT){
   await p.evaluate(async()=>{
    const api=window.yike;if(!(await api.info()).mock)throw Error('仅为隔离演示准备示例');
    const [shop]=await api.listShops(),id=shop.id;
    const add=(kind,data)=>api.addRecord({shopId:id,kind,data});
    for(const [title,body] of [['陈先生','请问安装服务可以约周末吗？'],['乔木','浅橡木的颜色有实物图吗？'],['七月','好的，麻烦帮我核对一下。']])await add('chat',{title,body});
    const row=await add('chat',{title:'小林',body:'你好，想问一下客厅的双人沙发，送货上楼要另外收费吗？'});
    const chatId='manual:'+row.id;
    await api.send({shopId:id,chatId,text:'您好，有电梯和需要走楼梯的配送条件不同。方便说一下楼层和电梯情况吗？'});
    await api.appendMessage({shopId:id,chatId,text:'我们住六楼，有电梯，想看看周六能否送到。'});
    await api.send({shopId:id,chatId,text:'收到。具体时间需要仓库确认，我先帮您登记周六的配送意向。'});
    await api.appendMessage({shopId:id,chatId,text:'可以，如果需要提前量尺寸，麻烦告诉我量哪里。'});
    await add('knowledge',{title:'大件家具入户测量',tags:'尺寸,电梯',body:'建议先量入户门的净宽和净高，以及电梯轿厢的宽度和进深，再与商品包装尺寸核对。'});
    await add('ticket',{title:'核对周六配送意向',category:'shipping',body:'与仓库核对可预约时段，再回复买家。',chatId});
    await api.collect();
   });
   await p.locator('#conversations .conv').filter({hasText:'小林'}).first().click();
   await p.waitForFunction(()=>document.querySelector('#draft')?.value.length>0&&document.querySelector('#chat-title')?.textContent==='小林');
   await p.locator('#inbox-search').blur();
  }
  if(process.env.YIKE_SHELL_SCREENSHOT)await p.screenshot({path:process.env.YIKE_SHELL_SCREENSHOT,scale:'css'});
  if(process.platform==='darwin'&&process.env.YIKE_NATIVE_WINDOW_SCREENSHOT){
   await p.locator('[data-view=channel]').click();await p.waitForFunction(()=>document.getElementById('channel-host').dataset.channelState==='ready');
   const nativeId=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.isVisible()&&w.webContents.getURL().includes('/renderer/index.html')).getMediaSourceId());
   const id=/^window:(\d+):/.exec(nativeId)?.[1];assert.ok(id,'未找到易客的窗口标识，不截取整屏');
   await require('node:util').promisify(require('node:child_process').execFile)('/usr/sbin/screencapture',['-x','-o','-l',id,process.env.YIKE_NATIVE_WINDOW_SCREENSHOT]);
  }
  console.log('PASS: 单窗口 + 默认内嵌渠道浏览器、弹窗/切页让位、原生标题栏、跨页快捷搜索、二次启动聚焦');
 }finally{if(second?.exitCode==null&&!second?.killed)second?.kill();await app?.close();await rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
