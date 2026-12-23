'use strict';
// 浏览器身份一致性：UA 不带 Electron，品牌顺序/GREASE 与真实 Chrome 同规则（飞鸽「版本过低」「环境存在风险」回归）。
const assert=require('node:assert/strict');
const s=require('../src/main/stealth');
const ua=s.browserUserAgent();
assert.ok(!/Electron|yike/i.test(ua),'UA 不能带 Electron/应用名: '+ua);
assert.match(ua,/Chrome\/\d+\.0\.0\.0 Safari\/537\.36$/);
// Chrome 131 真实 sec-ch-ua: "Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"
assert.deepEqual(s.brandList('131.0.6778.86').brands,[{brand:'Google Chrome',version:'131'},{brand:'Chromium',version:'131'},{brand:'Not_A Brand',version:'24'}]);
assert.deepEqual(s.brandList('142.0.7444.265').brands,[{brand:'Chromium',version:'142'},{brand:'Google Chrome',version:'142'},{brand:'Not_A Brand',version:'99'}]);
assert.equal(s.brandList('142.0.7444.265').fullVersionList[2].version,'99.0.0.0');
const m=s.userAgentMetadata();
for(const k of ['brands','fullVersionList','platform','platformVersion','architecture','bitness'])assert.ok(k in m,k);
assert.equal(m.mobile,false);
assert.ok(!/navigator, 'userAgentData'|define\(navigator/.test(s.SOURCE),'不再用 JS getter 改 navigator');
console.log('stealth ok:',ua);
const h=s.clientHintHeaders();
assert.match(h['sec-ch-ua'],/"Google Chrome";v="\d+"/);
assert.equal(h['sec-ch-ua-mobile'],'?0');
