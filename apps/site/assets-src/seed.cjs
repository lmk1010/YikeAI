'use strict';
// 官网截图用的虚构演示数据（店铺、买家、商品均为虚构）。写入离线演示账号的本机工作区。
const fs=require('node:fs'),path=require('node:path'),{createHash,randomUUID}=require('node:crypto');
module.exports=function seed(userData){
 const ns=createHash('sha256').update(JSON.stringify(['offline-demo','demo'])).digest('hex'),dir=path.join(userData,'accounts',ns);
 fs.mkdirSync(dir,{recursive:true});
 const now=Date.now(),min=60e3,day=864e5;
 const shops=[{id:randomUUID(),platform:'douyin',name:'青禾家居旗舰店',createdAt:now-40*day,pinned:true},
  {id:randomUUID(),platform:'pdd',name:'青禾家居拼多多店',createdAt:now-30*day},
  {id:randomUUID(),platform:'douyin',name:'青禾收纳专营店',createdAt:now-20*day}];
 fs.writeFileSync(path.join(dir,'shops.json'),JSON.stringify({shops},null,2));
 const chat=(title,ago,msgs,unread=1)=>{const at=now-ago*min;return {id:randomUUID(),title,createdAt:at-msgs.length*min,updatedAt:at,unread,
  messages:msgs.map(([r,t],i)=>({role:r==='b'?'buyer':'seller',text:t,at:at-(msgs.length-1-i)*40e3}))}};
 const kn=(title,tags,body)=>({id:randomUUID(),title,tags:tags.split(','),body,createdAt:now-5*day});
 const sn=(title,body)=>({id:randomUUID(),title,body,createdAt:now-5*day});
 const tk=(title,category,body,status='pending')=>({id:randomUUID(),title,category,body,status,chatId:null,createdAt:now-Math.random()*2*day});
 const s0={cloud:false,knowledge:[
   kn('实木置物架尺寸','尺寸,多大,宽度,高度,置物架','三层款 80×30×105 cm，四层款 80×30×138 cm；层板承重 15 kg。'),
   kn('发货与物流','发货,快递,物流,几天','现货 48 小时内从嘉兴仓发出，默认中通；江浙沪次日达，偏远地区 3–5 天。'),
   kn('安装说明','安装,工具,螺丝','免工具卡扣安装，约 10 分钟；包裹内附图示说明和备用卡扣。'),
   kn('材质与气味','材质,甲醛,味道,环保','北美松木 + 水性漆，E0 级；开箱有轻微木香，通风 1–2 天即可。'),
   kn('退换规则','退货,换货,七天','支持 7 天无理由，需保持包装完好；质量问题来回运费由店铺承担。')],
  snippet:[sn('欢迎语','您好，欢迎光临青禾家居～有任何尺寸或安装问题都可以问我。'),sn('催单安抚','已帮您催仓库加急，今天会优先出库，单号出来第一时间同步给您。'),sn('结束语','感谢支持青禾，收到货有任何问题随时找我们～')],
  ticket:[tk('王女士 · 置物架少一块层板','shipping','核对订单后补发层板，已备注仓库。'),tk('李先生 · 申请改地址','address','订单未发货，需在后台修改收货地址。'),tk('陈同学 · 质量问题退款','refund','层板有裂纹，买家已上传照片，待核对后同意退款。'),tk('赵先生 · 物流停滞','shipping','中通 3 天未更新，已联系快递网点。','done')],
  chat:[
   chat('木木子',1,[['s','您好，欢迎光临青禾家居～有任何尺寸或安装问题都可以问我。'],['b','你好，四层的置物架放在 1 米宽的阳台角落可以吗？'],['b','高度大概多少，会不会挡窗户？']]),
   chat('Alan_93',4,[['b','昨天下的单今天能发货吗？'],['s','您好，现货 48 小时内发出，我帮您看下订单～'],['b','好的，麻烦尽快，周末要用']]),
   chat('一颗柚子',9,[['s','您好，欢迎光临青禾家居～有任何尺寸或安装问题都可以问我。'],['b','收到货有一块层板裂了，怎么处理？']]),
   chat('小鹿乱撞',16,[['b','这个有味道吗，家里有宝宝']],0),
   chat('周周',23,[['b','安装需要自己准备工具吗'],['s','不需要的，卡扣式免工具安装，十分钟左右就好～'],['b','👌']],0),
   chat('城南旧事',41,[['b','能便宜点吗，买两个']],0)],
  replyPreferences:{automaticDraft:true,knowledgeRequired:false,ticketCategory:'other',autoReply:true,welcomeEnabled:true,welcome:'您好，欢迎光临青禾家居～有任何尺寸或安装问题都可以问我。',avoidHuman:true,handoffRules:true,handoffWords:'人工,转人工,投诉,差评,12315,举报,律师,赔偿'}};
 const s1={cloud:false,knowledge:[kn('发货时间','发货,几天','48 小时内发出，默认韵达。')],snippet:[],ticket:[tk('刘女士 · 补发螺丝包','shipping','缺一包螺丝，补发。')],
  chat:[chat('拼小圈用户',6,[['b','可以改一下收货地址吗？我填错了小区']]),chat('多多买家',30,[['b','有没有白色的']],0)]};
 const s2={cloud:false,knowledge:[],snippet:[],ticket:[],chat:[chat('晴天',12,[['b','收纳箱可以叠放吗？']])]};
 // 近 7 天的接待事件，供经营大屏使用
 const events=[];let seedN=7;const rnd=()=>((seedN=(seedN*9301+49297)%233280)/233280);
 for(let d=6;d>=0;d--){const base=new Date(now-d*day);base.setHours(0,0,0,0);
  const n=d===0?Math.floor((now-+base)/36e5*4.2):70+Math.floor(rnd()*40);
  for(let i=0;i<n;i++){const hour=d===0?rnd()*((now-+base)/36e5):8+rnd()*15;const at=+base+hour*36e5;if(at>now)continue;
   const id=shops[rnd()<.62?0:rnd()<.7?1:2].id;events.push({id,type:'conv',at});
   if(rnd()<.71)events.push({id,type:'auto',at:at+2e3});else events.push({id,type:'draft',at:at+2e3});events.push({id,type:'sent',at:at+30e3});
   if(rnd()<.08)events.push({id,type:'handoff',at:at+5e3});
   events.push({id,type:'resp',at:at+3e3,v:Math.round(2500+rnd()*9000)});
   if(rnd()<.03)events.push({id,type:'ticket',at:at+6e4});}}
 fs.writeFileSync(path.join(dir,'workspace.json'),JSON.stringify({shops:{[shops[0].id]:s0,[shops[1].id]:s1,[shops[2].id]:s2},events},null,2));
};
