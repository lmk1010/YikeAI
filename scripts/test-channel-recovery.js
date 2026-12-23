'use strict';
// Exercise the actual missing-file path without changing the developer checkout or contacting any server.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {_electron}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
(async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'yike-offline-qa-')),appDir=path.join(tmp,'workspace'),src=path.resolve(__dirname,'..');
 const profile=path.join(tmp,'profile');let app;
 try{
  await fs.mkdir(appDir);await fs.mkdir(profile);
  await Promise.all(['src','fixtures','package.json'].map(entry=>fs.cp(path.join(src,entry),path.join(appDir,entry),{recursive:true})));
  const file=path.join(appDir,'src/channel-demo/index.html');await fs.rename(file,file+'.missing');
  app=await _electron.launch({executablePath:require('electron'),args:[appDir,'--disable-background-networking'],env:{...process.env,SHOP_PILOT_MOCK:'1',YIKE_TEST_BACKGROUND:'1',YIKE_USER_DATA:profile,SHOP_PILOT_AI_KEY:''}});
  let p;for(let i=0;i<100;i++){p=app.windows().find(x=>x.url().includes('/renderer/index.html'));if(p)break;await new Promise(r=>setTimeout(r,60));}
  assert.ok(p);p.setDefaultTimeout(8000);
  await p.locator('#auth-demo').click();
  await p.locator('#cb-launch').click();
  await p.waitForFunction(()=>document.getElementById('channel-host')?.dataset.channelState==='error');
  assert.equal(await p.locator('#cb-state').textContent(),'无法打开网页');assert.equal(await p.locator('#channel-retry').isVisible(),true);
  assert.doesNotMatch(await p.locator('#channel-status').textContent(),/file:|\/Users\/|ERR_/);
  await fs.rename(file+'.missing',file);await p.locator('#channel-retry').click();
  await p.waitForFunction(()=>document.getElementById('channel-host')?.dataset.channelState==='ready');
  assert.equal(await p.locator('#cb-reload').isDisabled(),false);
  assert.equal(await p.locator('#channel-retry').isVisible(),false);
  console.log('PASS: 副本缺失页面→明确失败与重试→恢复后成功载入，错误不暴露本机路径');
 }finally{await app?.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
