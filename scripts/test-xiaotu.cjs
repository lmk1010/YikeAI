'use strict';
// 小途车主渠道客户端：没配密钥不生效；只传不可逆买家标识；转人工结果交回。
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const x=require('../src/main/xiaotu');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-xiaotu-'));
delete process.env.YIKE_XIAOTU_SECRET;delete process.env.YIKE_XIAOTU_ORIGIN;
x._reset();assert.equal(x.enabled(dir,'douyin'),false,'没配置不生效');
fs.writeFileSync(path.join(dir,'xiaotu.json'),JSON.stringify({secret:'s'.repeat(40)}));
x._reset();assert.equal(x.enabled(dir,'douyin'),true);assert.equal(x.enabled(dir,'pdd'),false,'默认只开抖店');
fs.writeFileSync(path.join(dir,'xiaotu.json'),JSON.stringify({secret:'short'}));
x._reset();assert.equal(x.enabled(dir,'douyin'),false,'密钥太短不生效');
fs.writeFileSync(path.join(dir,'xiaotu.json'),JSON.stringify({secret:'s'.repeat(40),origin:'http://insecure.example'}));
x._reset();assert.equal(x.enabled(dir,'douyin'),false,'非 HTTPS 不生效');
fs.writeFileSync(path.join(dir,'xiaotu.json'),JSON.stringify({secret:'s'.repeat(40)}));x._reset();
(async()=>{
 let seen;
 const fetchImpl=async(url,opts)=>{seen={url,opts,body:JSON.parse(opts.body)};return {ok:true,status:200,json:async()=>({ok:true,text:' 亲，在的 ',handoff:{summary:'要退款'}})};};
 const r=await x.reply({dir,shop:{id:'shop1',name:'示例',platform:'douyin'},chatId:'live:AQBbuyer:900000001::2:1:pigeon',buyerName:'测试买家',
  messages:[{role:'buyer',text:'在吗'},{role:'seller',text:'在'},{role:'unknown',text:'?'},{role:'buyer',text:'退款'}],products:[{name:'车衣',price:'2480 元',id:'p1'}],fetchImpl});
 assert.equal(seen.url,'https://oa.liantucn.com/xt/car-owner/reply');
 assert.equal(seen.opts.headers['x-car-owner-secret'],'s'.repeat(40));
 assert.match(seen.body.buyer.id,/^[0-9a-f]{40}$/);assert.doesNotMatch(JSON.stringify(seen.body),/AQBbuyer/,'不传平台买家 ID');
 assert.equal(seen.body.messages.at(-1).role,'buyer');assert.equal(seen.body.platform,'douyin');
 assert.deepEqual(r,{text:'亲，在的',handoff:{summary:'要退款'}});
 await assert.rejects(x.reply({dir,shop:{id:'s',name:'n',platform:'douyin'},chatId:'c',messages:[{role:'buyer',text:'x'}],fetchImpl:async()=>({ok:false,status:403})}),/未授权/);
 console.log('xiaotu ok');
})().catch(e=>{console.error(e);process.exit(1)});
