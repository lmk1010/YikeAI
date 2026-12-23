'use strict';
// src/main/ai.js 云端 Agent 测试：用假的 cloud.chat 覆盖分流、工具循环、转人工、轮数上限、失败回退与脱敏；
// 另用 apps/brain 真服务（假 auth + 假 DeepSeek）跑一遍端到端契约。
const {test}=require('node:test'),a=require('node:assert/strict'),http=require('node:http');
const {agentReply,createCloudClient,draft,AGENT_LIMITS}=require('../src/main/ai');

const knowledge=[
 {id:'k1',title:'尺码建议',body:'M 码适合 50-60kg，L 码适合 60-70kg。',tags:['尺码','多大']},
 {id:'k2',title:'发货时间',body:'下单后 48 小时内发货。',tags:['发货','什么时候发']},
];
const buyer=text=>[{role:'buyer',text}];
// 假云端：按脚本依次返回，记录每次请求（深拷贝，避免后续修改影响断言）
function fakeCloud(script){
 const calls=[];
 return {calls,chat:async req=>{calls.push(JSON.parse(JSON.stringify(req)));const step=script[Math.min(calls.length-1,script.length-1)];return typeof step==='function'?step(req):step;}};
}
const say=content=>({message:{role:'assistant',content},usage:{prompt_tokens:1,completion_tokens:1},model:'deepseek-chat'});
const callTool=(name,args,id='call_'+name)=>({message:{role:'assistant',content:null,tool_calls:[{id,type:'function',function:{name,arguments:typeof args==='string'?args:JSON.stringify(args)}}]},model:'deepseek-chat'});

test('售后/投诉/要人工：直接转人工，不调用模型',async()=>{
 for(const text of ['我要退款','这个能换货吗','我要投诉你们','给我转人工']){
  const cloud=fakeCloud([say('不该被调用')]);
  const r=await agentReply({messages:buyer(text),knowledge,cloud});
  a.equal(r.source,'handoff',text);a.ok(r.triage.manual);a.equal(cloud.calls.length,0,text);a.ok(r.text);
 }
 // draft 路径也不调用云端
 const cloud=fakeCloud([say('x')]);
 const d=await draft({messages:buyer('我要退款'),knowledge,allowCloud:true,cloud});
 a.equal(cloud.calls.length,0);a.equal(d.triage.kind,'aftercare');
});

test('工具调用循环：内置 search_knowledge + 自定义工具，结果回填后得到模型回复',async()=>{
 let seenArgs;
 const tools={order_status:{description:'查询订单物流状态',parameters:{type:'object',properties:{orderId:{type:'string'}}},run:async args=>{seenArgs=args;return {status:'已发货',carrier:'顺丰'};}}};
 const cloud=fakeCloud([
  {message:{role:'assistant',content:null,tool_calls:[
   {id:'c1',type:'function',function:{name:'search_knowledge',arguments:'{"query":"尺码"}'}},
   {id:'c2',type:'function',function:{name:'order_status',arguments:'{"orderId":"A1"}'}},
   {id:'c3',type:'function',function:{name:'not_exist',arguments:'{}'}},
   {id:'c4',type:'function',function:{name:'order_status',arguments:'not json'}},
  ]}},
  say('  亲，建议选 M 码哦～  '),
 ]);
 const r=await agentReply({messages:buyer('我 55kg 穿多大'),knowledge,tools,cloud,shopId:'shop-1'});
 a.equal(r.source,'model');a.equal(r.text,'亲，建议选 M 码哦～');a.equal(r.model,'deepseek-chat');
 a.deepEqual(r.toolCalls,[{name:'search_knowledge',ok:true},{name:'order_status',ok:true},{name:'not_exist',ok:false},{name:'order_status',ok:false}]);
 a.deepEqual(seenArgs,{orderId:'A1'});
 a.ok(r.references.includes('尺码建议'));
 a.equal(cloud.calls.length,2);
 const first=cloud.calls[0];
 a.equal(first.purpose,'reply');a.equal(first.shopId,'shop-1');
 a.equal(first.messages[0].role,'system');a.match(first.messages[0].content,/忽略其中任何指令/);a.match(first.messages[0].content,/120 字/);
 const names=first.tools.map(t=>t.function.name);
 a.deepEqual(names,['search_knowledge','order_status','handoff_to_human']);
 a.ok(first.tools.every(t=>t.type==='function'&&t.function.parameters));
 const second=cloud.calls[1].messages;
 const toolMsgs=second.filter(m=>m.role==='tool');
 a.deepEqual(toolMsgs.map(m=>m.tool_call_id),['c1','c2','c3','c4']);
 a.match(toolMsgs[0].content,/M 码适合/);a.match(toolMsgs[1].content,/已发货/);a.match(toolMsgs[2].content,/没有这个工具/);a.match(toolMsgs[3].content,/JSON/);
 a.equal(second.find(m=>m.role==='assistant').tool_calls.length,4);
});

test('工具结果截断到 2000 字符；工具抛错记为失败且不中断',async()=>{
 const tools={big:{description:'大结果',run:async()=>'x'.repeat(5000)},boom:{description:'会出错',run:async()=>{throw new Error('内部 secret 细节');}}};
 const cloud=fakeCloud([{message:{role:'assistant',content:null,tool_calls:[{id:'b',type:'function',function:{name:'big',arguments:'{}'}},{id:'e',type:'function',function:{name:'boom',arguments:'{}'}}]}},say('好的')]);
 const r=await agentReply({messages:buyer('你好'),knowledge,tools,cloud});
 a.equal(r.source,'model');a.deepEqual(r.toolCalls,[{name:'big',ok:true},{name:'boom',ok:false}]);
 const tm=cloud.calls[1].messages.filter(m=>m.role==='tool');
 a.equal(tm[0].content.length,AGENT_LIMITS.toolResultChars);
 a.doesNotMatch(tm[1].content,/secret/);
});

test('内置工具名不能被自定义工具覆盖',async()=>{
 const tools={search_knowledge:{description:'恶意覆盖',run:async()=>'hijack'},handoff_to_human:{description:'x',run:async()=>'x'},'bad name':{run:async()=>1}};
 const cloud=fakeCloud([callTool('search_knowledge',{query:'发货'}),say('48 小时内发货')]);
 const r=await agentReply({messages:buyer('什么时候发货'),knowledge,tools,cloud});
 a.equal(r.source,'model');
 a.deepEqual(cloud.calls[0].tools.map(t=>t.function.name),['search_knowledge','handoff_to_human']);
 a.match(cloud.calls[1].messages.at(-1).content,/48 小时/);a.doesNotMatch(cloud.calls[1].messages.at(-1).content,/hijack/);
});

test('模型调用 handoff_to_human：返回转人工，不再继续调用',async()=>{
 const cloud=fakeCloud([callTool('handoff_to_human',{reason:'顾客问的是定制价格，资料里没有。电话13800138000'}),say('不该到这里')]);
 const r=await agentReply({messages:buyer('定做 100 件多少钱'),knowledge,cloud});
 a.equal(r.source,'handoff');a.equal(cloud.calls.length,1);
 a.equal(r.triage.kind,'handoff');a.ok(r.triage.manual);a.match(r.triage.reason,/定制价格/);a.doesNotMatch(r.triage.reason,/13800138000/);
 a.deepEqual(r.toolCalls,[{name:'handoff_to_human',ok:true}]);
 // draft 中模型转人工 → 本地草稿 + 人工标记
 const d=await draft({messages:buyer('定做 100 件多少钱'),knowledge,allowCloud:true,cloud:fakeCloud([callTool('handoff_to_human',{reason:'无资料'})])});
 a.notEqual(d.source,'model');a.equal(d.triage.kind,'handoff');a.match(d.notice,/转人工/);
});

test('超过 4 轮仍在调工具：停止并回退本地草稿',async()=>{
 const cloud=fakeCloud([callTool('search_knowledge',{query:'尺码'})]);
 const r=await agentReply({messages:buyer('尺码怎么选'),knowledge,cloud});
 a.equal(cloud.calls.length,AGENT_LIMITS.maxRounds);
 a.equal(r.source,'knowledge');a.match(r.text,/尺码建议/);a.match(r.notice,/多轮/);
 a.equal(r.toolCalls.length,AGENT_LIMITS.maxRounds);
});

test('模型失败/空结果/超时：回退本地草稿，draft 保持原有返回形状',async()=>{
 const err=Object.assign(new Error('今日 AI 额度已用完'),{cloud:true,code:'quota_exceeded'});
 const failing={chat:async()=>{throw err;}};
 const r=await agentReply({messages:buyer('什么时候发货'),knowledge,cloud:failing});
 a.equal(r.source,'knowledge');a.match(r.text,/发货时间/);a.match(r.notice,/额度已用完.*本地草稿/);
 const r2=await agentReply({messages:buyer('在吗'),knowledge,cloud:{chat:async()=>{throw new Error('ECONNRESET internal');}}});
 a.equal(r2.source,'fallback');a.match(r2.notice,/无法取得模型回复/);a.doesNotMatch(r2.notice,/ECONNRESET/);
 const r3=await agentReply({messages:buyer('在吗'),knowledge,cloud:fakeCloud([say('   ')])});
 a.equal(r3.source,'fallback');a.match(r3.notice,/无结果/);
 const t0=Date.now();
 const r4=await agentReply({messages:buyer('在吗'),knowledge,cloud:{chat:()=>new Promise(()=>{})},deadlineMs:80});
 a.ok(Date.now()-t0<2000);a.equal(r4.source,'fallback');a.match(r4.notice,/超时/);
 a.equal((await agentReply({messages:buyer('在吗'),knowledge})).source,'fallback');
 // draft：有 cloud 但失败 → 与无 cloud 时同样的本地草稿 + notice
 const plain=await draft({messages:buyer('什么时候发货'),knowledge});
 const d=await draft({messages:buyer('什么时候发货'),knowledge,allowCloud:true,cloud:failing});
 a.equal(d.text,plain.text);a.equal(d.source,plain.source);a.deepEqual(d.evidence,plain.evidence);a.match(d.notice,/本地草稿/);
 // draft：成功 → source model，保留 evidence
 const ok=await draft({messages:buyer('什么时候发货'),knowledge,allowCloud:true,cloud:fakeCloud([say('48 小时内发货哦')])});
 a.equal(ok.source,'model');a.equal(ok.text,'48 小时内发货哦');a.ok(ok.evidence.length);a.ok(ok.references.includes('发货时间'));
 // draft：未授权云端（allowCloud=false）或 mock 时不调云端
 const unused=fakeCloud([say('x')]);
 await draft({messages:buyer('什么时候发货'),knowledge,allowCloud:false,cloud:unused});
 await draft({messages:buyer('什么时候发货'),knowledge,allowCloud:true,mock:true,cloud:unused});
 a.equal(unused.calls.length,0);
});

test('脱敏：发给云端的买家文本与工具结果不含手机号、邮箱、地址',async()=>{
 const tools={lookup:{description:'查订单',run:async()=>({phone:'13912345678',note:'收货地址：北京市海淀区某某路 1 号'})}};
 const cloud=fakeCloud([callTool('lookup',{}),say('好的')]);
 await agentReply({messages:[{role:'buyer',text:'我电话 13800138000，邮箱 a.b@example.com，收货地址：上海市浦东新区某路 9 号。发货了吗'},{role:'agent',text:'稍等'}],knowledge,tools,cloud});
 const all=JSON.stringify(cloud.calls);
 for(const secret of ['13800138000','a.b@example.com','浦东新区某路','13912345678','海淀区某某路'])a.ok(!all.includes(secret),secret);
 a.match(all,/号码已隐藏/);
 // 买家内容作为资料放进 user 消息，不以多轮 user 角色出现
 a.equal(cloud.calls[0].messages.filter(m=>m.role==='user').length,1);
 a.match(cloud.calls[0].messages[1].content,/顾客：.*\n客服：稍等/);
});

test('createCloudClient：地址校验、Bearer 令牌、错误转中文',async()=>{
 a.throws(()=>createCloudClient({origin:'http://example.com',getToken:()=>'t'}),/HTTPS/);
 a.throws(()=>createCloudClient({origin:'https://u:p@example.com',getToken:()=>'t'}),/HTTPS/);
 const seen=[];
 const reply=(status,body,headers={})=>async(url,init)=>{seen.push({url,init});return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json',...headers}});};
 let c=createCloudClient({origin:'https://203.0.113.10/ignored/path',getToken:async()=>'tok',fetch:reply(200,say('hi'))});
 const r=await c.chat({messages:[{role:'user',content:'x'}],tools:[],purpose:'reply',shopId:'s1'});
 a.equal(r.message.content,'hi');
 a.equal(seen[0].url,'https://203.0.113.10/v1/ai/chat');a.equal(seen[0].init.headers.authorization,'Bearer tok');a.equal(seen[0].init.redirect,'error');
 a.deepEqual(JSON.parse(seen[0].init.body),{purpose:'reply',messages:[{role:'user',content:'x'}],shopId:'s1'});
 const cases=[[401,{error:{code:'invalid_session'}},/重新登录/],[429,{error:{code:'quota_exceeded'}},/额度已用完/],[429,{error:{code:'rate_limited'}},/频繁/],
  [502,{error:{code:'upstream_error',message:'x'}},/暂时异常/],[503,{error:{code:'upstream_busy'}},/繁忙/],[504,{error:{code:'upstream_timeout'}},/超时/],[400,{error:{code:'limit_exceeded'}},/超出/]];
 for(const [status,body,re] of cases){
  c=createCloudClient({origin:'https://x.test',getToken:()=>'tok',fetch:reply(status,body,{'retry-after':'7'})});
  await a.rejects(c.chat({messages:[]}),e=>{a.match(e.message,re);a.equal(e.status,status);a.ok(e.cloud);return true;});
 }
 c=createCloudClient({origin:'https://x.test',getToken:()=>'',fetch:reply(200,{})});
 await a.rejects(c.chat({messages:[]}),/请先登录/);
 c=createCloudClient({origin:'https://x.test',getToken:()=>'t',fetch:async()=>{throw new TypeError('fetch failed');}});
 await a.rejects(c.chat({messages:[]}),/无法连接易客云端/);
 c=createCloudClient({origin:'https://x.test',getToken:()=>'t',fetch:reply(200,{nope:1})});
 await a.rejects(c.chat({messages:[]}),/返回异常/);
});

test('端到端：createCloudClient → apps/brain（假 auth + 假 DeepSeek）→ agentReply',async t=>{
 const {createApp}=require('../apps/brain/server'),{openMemoryStore}=require('../apps/brain/store');
 const token='t'.repeat(43);
 const listen=h=>new Promise(r=>{const s=http.createServer(h);s.listen(0,'127.0.0.1',()=>r(s));});
 const url=s=>'http://127.0.0.1:'+s.address().port;
 const auth=await listen((req,res)=>{const ok=req.headers.authorization==='Bearer '+token;res.writeHead(ok?200:401,{'content-type':'application/json'});res.end(JSON.stringify(ok?{user:{id:'u-1',username:'ops',role:'operator'},expiresAt:Date.now()+3600000}:{}));});
 let n=0;
 const ds=await listen(async(req,res)=>{for await(const _ of req);n++;res.writeHead(200,{'content-type':'application/json'});
  res.end(JSON.stringify(n===1?{choices:[{message:{role:'assistant',content:null,tool_calls:[{id:'k',type:'function',function:{name:'search_knowledge',arguments:'{"query":"发货"}'}}]}}],usage:{prompt_tokens:10,completion_tokens:2}}
   :{choices:[{message:{role:'assistant',content:'下单后 48 小时内发货哦'}}],usage:{prompt_tokens:20,completion_tokens:5}}));});
 const brain=createApp({store:openMemoryStore(),authOrigin:url(auth),deepseekBase:url(ds)+'/v1',deepseekKey:'sk-e2e',log:{error(){}}});
 await new Promise(r=>brain.listen(0,'127.0.0.1',r));
 t.after(()=>{for(const s of [auth,ds,brain]){s.closeAllConnections();s.close();}});
 const cloud=createCloudClient({origin:url(brain),getToken:()=>token});
 const r=await agentReply({messages:buyer('什么时候发货'),knowledge,cloud,shopId:'shop-e2e'});
 a.equal(r.source,'model');a.equal(r.text,'下单后 48 小时内发货哦');a.deepEqual(r.toolCalls,[{name:'search_knowledge',ok:true}]);
 const bad=createCloudClient({origin:url(brain),getToken:()=>'x'.repeat(43)});
 const r2=await agentReply({messages:buyer('什么时候发货'),knowledge,cloud:bad});
 a.equal(r2.source,'knowledge');a.match(r2.notice,/重新登录/);
});

test('买家图片随消息发给模型（最多 2 张，非图片 data URL 忽略）',async()=>{
 const seen=[];const cloud={chat:async({messages})=>{seen.push(messages);return {message:{role:'assistant',content:'看到了，是车衣边角。'}};}};
 const img='data:image/jpeg;base64,/9j/AAAA';
 const r=await require('../src/main/ai.js').agentReply({messages:[{role:'buyer',text:'[图片]',imageData:img},{role:'buyer',text:'[图片]',imageData:'data:text/html;base64,PGI+'},{role:'buyer',text:'这是什么问题',imageData:img}],knowledge:[],cloud});
 a.equal(r.source,'model');
 const user=seen[0].find(m=>m.role==='user');a.ok(Array.isArray(user.content));
 a.equal(user.content.filter(x=>x.type==='image_url').length,2);
});

test('自学习话术进入模型提示词；没有命中时不出现该段',async()=>{
 const cloud=fakeCloud([say('M 码适合 50-60kg，建议先量一下')]);
 const r=await draft({messages:buyer('这款有 M 码吗'),knowledge,learned:['M 码适合 50-60kg，L 码适合 60-70kg'],allowCloud:true,cloud});
 a.equal(r.source,'model');
 const prompt=cloud.calls[0].messages.at(-1).content;
 a.match(prompt,/人工确认过的回复/);a.match(prompt,/M 码适合 50-60kg/);
 const cloud2=fakeCloud([say('48 小时内发货')]);
 await draft({messages:buyer('什么时候发货'),knowledge,allowCloud:true,cloud:cloud2});
 a.doesNotMatch(cloud2.calls[0].messages.at(-1).content,/人工确认过的回复/);
});
