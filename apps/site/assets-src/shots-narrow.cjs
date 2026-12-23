// 手机版用的窄窗截图（440×860 CSS）：CAP_SCRIPT=apps/site/assets-src/shots-narrow.cjs
module.exports=async({p,app,shot})=>{
 await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];w.setMinimumSize(300,400);w.setContentSize(440,860);});
 await p.waitForTimeout(800);
 console.log(await p.evaluate(()=>innerWidth+'x'+innerHeight));
 await shot('n-home');
 const vis=await p.$$eval('button[data-view="inbox"]',x=>x.map(b=>!!b.offsetParent));console.log(vis);
 try{await p.locator('button[data-view="inbox"]:visible').first().click({timeout:3000});}catch(e){await p.locator('#rail-width').click().catch(()=>{});await p.locator('button[data-view="inbox"]:visible').first().click({timeout:3000});}
 await p.waitForTimeout(800);await shot('n-inbox');
 await p.locator('#conversations .conv').filter({hasText:'木木子'}).click();await p.waitForTimeout(1500);await shot('n-chat');
};
