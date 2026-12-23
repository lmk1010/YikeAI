'use strict';
// capture.cjs 的截图步骤：CAP_SCRIPT=apps/site/assets-src/shots.cjs
module.exports=async({p,shot})=>{
 const nav=async v=>{if(v!=='appearance'&&await p.locator('#settings-back').isVisible())await p.locator('#settings-back').click();
  await p.locator('button[data-view="'+v+'"]:not(.rail-settings):visible').first().click();await p.waitForTimeout(800);};
 await nav('inbox');
 await p.locator('#conversations .conv').filter({hasText:'木木子'}).click();await p.waitForTimeout(1500);await shot('inbox-chat');
 const ev=p.getByRole('tab',{name:'查看依据'}).or(p.getByRole('button',{name:'查看依据'}));
 if(await ev.count()){await ev.first().click();await p.waitForTimeout(600);await shot('inbox-evidence');await p.keyboard.press('Escape');await p.waitForTimeout(300);}
 await p.locator('#conversations .conv').filter({hasText:'一颗柚子'}).click();await p.waitForTimeout(1500);await shot('inbox-aftersale');
 await nav('knowledge');await shot('knowledge');
 await nav('ticket');await shot('ticket');
 await nav('report');await shot('report');
 await p.evaluate(()=>{const m=[...document.querySelectorAll('*')].find(e=>e.scrollHeight>e.clientHeight+50&&getComputedStyle(e).overflowY!=='visible'&&e.closest('.business-page,main,section'));if(m)m.scrollTop=600;});await shot('report-2');
 await nav('appearance');
 for(const id of ['reply','notify','channels','ai'])if(await p.locator('#settings-nav-'+id).count()){await p.click('#settings-nav-'+id);await p.waitForTimeout(500);await shot('settings-'+id);}
};
