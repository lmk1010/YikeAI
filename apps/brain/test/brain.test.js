'use strict';
// 用本地假 auth 与假 DeepSeek 驱动大脑服务，覆盖鉴权、校验、额度、上游错误映射、tool_calls 透传与密钥不外泄。
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createApp,dayWindow}=require('../server'),{openMemoryStore}=require('../store');
const {INTERNAL_TEAM_ID}=require('../billing-seed');

const KEY='sk-test-SECRET-do-not-leak-9f3a';
const TOKEN_A='a'.repeat(43),TOKEN_B='b'.repeat(43),TOKEN_BAD='z'.repeat(43);
const USERS={[TOKEN_A]:{id:'00000000-0000-4000-8000-00000000000a',username:'ops.a',role:'operator'},[TOKEN_B]:{id:'00000000-0000-4000-8000-00000000000b',username:'ops.b',role:'operator'}};

function listen(handler){
 const server=http.createServer(handler);
 return new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',()=>yes({server,origin:'http://127.0.0.1:'+server.address().port}));});
}
const close=s=>new Promise(r=>{s.closeAllConnections?.();s.close(r);});
async function readBody(req){const c=[];for await(const x of req)c.push(x);return Buffer.concat(c).toString('utf8');}

async function fixture(t,opts={}){
 const authHits={count:0};
 const auth=await listen((req,res)=>{
  authHits.count++;
  const tok=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];
  const user=req.url==='/v1/me'&&USERS[tok];
  res.writeHead(user?200:401,{'content-type':'application/json'});
  res.end(JSON.stringify(user?{user,expiresAt:Date.now()+3600000}:{error:{code:'invalid_session',message:'请重新登录'}}));
 });
 const upstreamCalls=[];
 // 默认上游：普通文本回复。测试可替换 ds.handler。
 const ds={handler:(body,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:'您好，有货的。'}}],usage:{prompt_tokens:100,completion_tokens:20}}));}};
 const deepseek=await listen(async(req,res)=>{
  const body=JSON.parse(await readBody(req));
  upstreamCalls.push({url:req.url,auth:req.headers.authorization,body});
  ds.handler(body,res,req);
 });
 const store=opts.store||openMemoryStore();
 // 计费：两个测试账号放进默认团队「易客内部」（内部无限套餐），本文件不关心算力
 for(const u of Object.values(USERS))await store.setMember?.(u.id,INTERNAL_TEAM_ID,'agent',Date.now());
 const logs=[];const log={error:(...a)=>logs.push(a.join(' ')),warn:(...a)=>logs.push(a.join(' '))};
 const app=createApp({store,authOrigin:auth.origin,deepseekBase:deepseek.origin+'/v1',deepseekKey:KEY,log,...opts.app});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.address().port;
 const seen=[];
 async function call(path,{json,token,method,headers,raw}={}){
  const res=await fetch(base+path,{method:method||(json!==undefined||raw!==undefined?'POST':'GET'),
   headers:{...(json!==undefined||raw!==undefined?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{}),...headers},
   body:raw!==undefined?raw:json!==undefined?JSON.stringify(json):undefined});
  const text=await res.text();
  seen.push(text+JSON.stringify([...res.headers]));
  return {status:res.status,body:JSON.parse(text),headers:res.headers};
 }
 t.after(async()=>{
  // 任何响应、任何日志都不能出现密钥
  for(const s of seen)assert.ok(!s.includes(KEY),'响应中出现了密钥');
  for(const s of logs)assert.ok(!s.includes(KEY),'日志中出现了密钥');
  await close(app);await close(auth.server);await close(deepseek.server);
 });
 return {call,ds,upstreamCalls,store,authHits,logs};
}
const chatBody=(extra={})=>({purpose:'reply',shopId:'shop-1',messages:[{role:'system',content:'你是客服'},{role:'user',content:'有货吗'}],...extra});

test('健康检查与 404',async t=>{
 const {call}=await fixture(t);
 assert.deepEqual((await call('/healthz')).body,{ok:true,service:'yike-brain'});
 assert.equal((await call('/v1/ai/unknown',{token:TOKEN_A})).status,404);
 assert.equal((await call('/v1/me')).status,404);
});

test('鉴权失败：缺令牌、格式错误、auth 判定 401；结果按摘要缓存',async t=>{
 const {call,authHits,upstreamCalls}=await fixture(t);
 assert.equal((await call('/v1/ai/chat',{json:chatBody()})).status,401);
 assert.equal((await call('/v1/ai/chat',{json:chatBody(),token:'short'})).status,401);
 const bad=await call('/v1/ai/chat',{json:chatBody(),token:TOKEN_BAD});
 assert.equal(bad.status,401);assert.equal(bad.body.error.code,'invalid_session');
 assert.equal((await call('/v1/ai/quota',{token:TOKEN_BAD})).status,401);
 assert.equal(authHits.count,1,'无效令牌在 60 秒内不应重复查询 auth');
 assert.equal((await call('/v1/ai/quota',{token:TOKEN_A})).status,200);
 assert.equal((await call('/v1/ai/quota',{token:TOKEN_A})).status,200);
 assert.equal(authHits.count,2,'有效令牌结果应被缓存');
 assert.equal(upstreamCalls.length,0);
});

test('auth 不可达时返回 503 而非放行',async t=>{
 const {createApp:mk}=require('../server');
 const app=mk({store:openMemoryStore(),authOrigin:'http://127.0.0.1:9',deepseekKey:KEY,log:{error(){}}});
 await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(()=>close(app));
 const res=await fetch('http://127.0.0.1:'+app.address().port+'/v1/ai/quota',{headers:{authorization:'Bearer '+TOKEN_A}});
 assert.equal(res.status,503);assert.equal((await res.json()).error.code,'auth_unavailable');
});

test('正常调用：固定模型、参数上限钳制、只转发白名单字段、记录用量不含内容',async t=>{
 const {call,upstreamCalls,store}=await fixture(t);
 const r=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({model:'deepseek-reasoner',temperature:1.5,max_tokens:5000,stream:true,extra:'x'})});
 assert.equal(r.status,200);
 const {billing,...rest}=r.body;
 assert.deepEqual(rest,{message:{role:'assistant',content:'您好，有货的。'},usage:{prompt_tokens:100,completion_tokens:20},model:'deepseek-chat'});
 // 内部无限套餐：不扣次数，余额为 null；每次成功调用带一个调用 id（对应算力流水的 ref）
 assert.match(billing.callId,/^[0-9a-f-]{36}$/);assert.equal(billing.points,0);assert.equal(billing.balance,null);
 const up=upstreamCalls[0];
 assert.equal(up.url,'/v1/chat/completions');assert.equal(up.auth,'Bearer '+KEY);
 assert.equal(up.body.model,'deepseek-chat');assert.equal(up.body.temperature,0.7);assert.equal(up.body.max_tokens,600);assert.equal(up.body.stream,false);
 assert.equal(up.body.extra,undefined);assert.equal(up.body.tools,undefined);
 const rows=store.rows();assert.equal(rows.length,1);
 assert.deepEqual(Object.keys(rows[0]).sort(),['at','completion_tokens','error_code','id','images','latency_ms','ok','prompt_tokens','purpose','shop_id','user_id']);
 assert.equal(rows[0].user_id,USERS[TOKEN_A].id);assert.equal(rows[0].shop_id,'shop-1');assert.equal(rows[0].images,0);assert.equal(rows[0].ok,true);
 assert.ok(!JSON.stringify(rows).includes('有货'),'不得存储对话内容');
 const q=await call('/v1/ai/quota',{token:TOKEN_A});
 assert.equal(q.body.usedTokens,120);assert.equal(q.body.limitTokens,200000);assert.equal(q.body.resetAt,dayWindow(Date.now()).resetAt);
});

test('参数校验与超限',async t=>{
 const {call,upstreamCalls}=await fixture(t,{app:{perMinuteCap:1000}});
 const expect=async(json,status,code)=>{const r=await call('/v1/ai/chat',{token:TOKEN_A,json});assert.equal(r.status,status,JSON.stringify(json).slice(0,80));if(code)assert.equal(r.body.error.code,code);};
 await expect(chatBody({purpose:'other'}),400,'invalid_request');
 await expect(chatBody({messages:[]}),400,'invalid_request');
 await expect(chatBody({messages:[{role:'hacker',content:'x'}]}),400,'invalid_request');
 await expect(chatBody({messages:Array.from({length:41},()=>({role:'user',content:'x'}))}),400,'limit_exceeded');
 await expect(chatBody({messages:[{role:'user',content:'x'.repeat(24001)}]}),400,'limit_exceeded');
 await expect(chatBody({messages:[{role:'user',content:'x'.repeat(12000)},{role:'user',content:'x'.repeat(12001)}]}),400,'limit_exceeded');
 const tool=i=>({type:'function',function:{name:'t'+i,description:'d',parameters:{type:'object',properties:{}}}});
 await expect(chatBody({tools:Array.from({length:13},(_,i)=>tool(i))}),400,'limit_exceeded');
 await expect(chatBody({tools:[{type:'function',function:{name:'bad name!'}}]}),400,'invalid_request');
 await expect(chatBody({messages:[{role:'tool',content:'x'}]}),400,'invalid_request');
 await expect(chatBody({shopId:'x'.repeat(65)}),400,'invalid_request');
 const big=await call('/v1/ai/chat',{token:TOKEN_A,raw:JSON.stringify(chatBody({pad:'x'.repeat(300*1024)}))});
 assert.equal(big.status,413);
 const notJson=await call('/v1/ai/chat',{token:TOKEN_A,raw:'{oops'});assert.equal(notJson.status,400);
 // 边界内（恰好 40 条、24000 字符、12 个工具）应放行
 await expect(chatBody({messages:Array.from({length:40},(_,i)=>({role:'user',content:i?'':'x'.repeat(24000)})),tools:Array.from({length:12},(_,i)=>tool(i))}),200);
 assert.equal(upstreamCalls.length,1);
});

test('每分钟限流与每日 token 额度，返回 429 + Retry-After',async t=>{
 let now=Date.UTC(2026,11,9,3,0,0);
 const {call,upstreamCalls}=await fixture(t,{app:{perMinuteCap:2,dailyTokens:150,now:()=>now}});
 assert.equal((await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()})).status,200);
 assert.equal((await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()})).status,200);
 const limited=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()});
 assert.equal(limited.status,429);assert.equal(limited.body.error.code,'rate_limited');
 const ra=Number(limited.headers.get('retry-after'));assert.ok(ra>=1&&ra<=60);
 // 用户 B 不受 A 影响
 assert.equal((await call('/v1/ai/chat',{token:TOKEN_B,json:chatBody()})).status,200);
 now+=61000;
 // A 已用 240 token ≥ 150：额度用尽
 const over=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()});
 assert.equal(over.status,429);assert.equal(over.body.error.code,'quota_exceeded');
 const {resetAt}=dayWindow(now);
 assert.equal(Number(over.headers.get('retry-after')),Math.ceil((resetAt-now)/1000));
 const q=await call('/v1/ai/quota',{token:TOKEN_A});assert.deepEqual(q.body,{usedTokens:240,limitTokens:150,resetAt});
 assert.equal(upstreamCalls.length,3);
 // 北京时间次日 0 点后重置
 now=resetAt+1;
 assert.equal((await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()})).status,200);
});

test('额度按北京时间自然日计算',()=>{
 const t=Date.UTC(2026,11,9,15,59,59);// 北京时间 23:59:59
 assert.equal(dayWindow(t).resetAt,Date.UTC(2026,11,9,16,0,0));
 assert.equal(dayWindow(t+1000).start,Date.UTC(2026,11,9,16,0,0));
});

test('上游错误映射：429→503、5xx/401/坏数据→502、超时→504，不泄露上游细节',async t=>{
 const {call,ds,store,logs}=await fixture(t,{app:{upstreamMs:300,perMinuteCap:100}});
 const leak='upstream-internal-detail '+KEY;
 const cases=[
  [(b,res)=>{res.writeHead(429,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:leak}}));},503,'upstream_busy'],
  [(b,res)=>{res.writeHead(500);res.end(leak);},502,'upstream_error'],
  [(b,res)=>{res.writeHead(401,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'Authentication Fails, your api key: '+KEY}}));},502,'upstream_error'],
  [(b,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end('not json '+leak);},502,'upstream_error'],
  [(b,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[]}));},502,'upstream_invalid'],
  [()=>{/* 永不响应 */},504,'upstream_timeout'],
 ];
 for(const [handler,status,code] of cases){
  ds.handler=handler;
  const r=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()});
  assert.equal(r.status,status,code);assert.equal(r.body.error.code,code);
  assert.match(r.body.error.message,/[一-鿿]/);
  assert.ok(!JSON.stringify(r.body).includes('upstream-internal-detail'));
  if(code==='upstream_busy')assert.ok(r.headers.get('retry-after'));
 }
 const rows=store.rows();assert.equal(rows.length,cases.length);
 assert.ok(rows.every(r=>r.ok===false&&r.prompt_tokens===0&&r.error_code));
 assert.ok(logs.every(l=>!l.includes('upstream-internal-detail')));
});

test('tools 与 tool_calls 双向透传',async t=>{
 const {call,ds,upstreamCalls}=await fixture(t);
 ds.handler=(b,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:null,
  tool_calls:[{id:'call_1',type:'function',function:{name:'search_knowledge',arguments:'{"query":"尺码"}'},extra:'drop'}]}}],usage:{prompt_tokens:50,completion_tokens:10}}));};
 const tools=[{type:'function',function:{name:'search_knowledge',description:'搜索店铺知识',parameters:{type:'object',properties:{query:{type:'string'}},required:['query']}}}];
 const r=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({tools})});
 assert.equal(r.status,200);
 assert.deepEqual(r.body.message,{role:'assistant',content:null,tool_calls:[{id:'call_1',type:'function',function:{name:'search_knowledge',arguments:'{"query":"尺码"}'}}]});
 assert.deepEqual(upstreamCalls[0].body.tools,tools);
 // 第二轮：带 assistant.tool_calls 与 tool 结果
 ds.handler=(b,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({choices:[{message:{role:'assistant',content:'建议选 M 码。'}}],usage:{prompt_tokens:80,completion_tokens:8}}));};
 const msgs=[...chatBody().messages,r.body.message,{role:'tool',tool_call_id:'call_1',content:'{"hits":[{"title":"尺码","body":"M 码适合 60kg"}]}'}];
 const r2=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({tools,messages:msgs})});
 assert.equal(r2.status,200);assert.equal(r2.body.message.content,'建议选 M 码。');
 const sent=upstreamCalls[1].body.messages;
 assert.deepEqual(sent[2],{role:'assistant',content:null,tool_calls:r.body.message.tool_calls});
 assert.deepEqual(sent[3],{role:'tool',content:msgs[3].content,tool_call_id:'call_1'});
});

test('未配置密钥时返回 503，不调用上游',async t=>{
 const {call,upstreamCalls}=await fixture(t,{app:{deepseekKey:''}});
 const r=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()});
 assert.equal(r.status,503);assert.equal(r.body.error.code,'ai_unavailable');assert.equal(upstreamCalls.length,0);
});

test('用量存储故障：读失败返回 503，写失败不影响本次回复',async t=>{
 const base=openMemoryStore();
 const store={...base,usedTokens:async()=>{throw Object.assign(Error('db down'),{code:'ECONNREFUSED'});}};
 const a=await fixture(t,{store});
 const r=await a.call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()});
 assert.equal(r.status,503);assert.equal(r.body.error.code,'store_unavailable');
 const b=await fixture(t,{store:{...base,record:async()=>{throw Error('write fail');}}});
 assert.equal((await b.call('/v1/ai/chat',{token:TOKEN_A,json:chatBody()})).status,200);
});

// ---- 图片输入 ----
const PNG_HEAD=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const JPEG_HEAD=Buffer.from([0xff,0xd8,0xff,0xe0]);
const WEBP_HEAD=Buffer.concat([Buffer.from('RIFF'),Buffer.alloc(4),Buffer.from('WEBP')]);
const dataUrl=(type,head,size=200)=>'data:image/'+type+';base64,'+Buffer.concat([head,Buffer.alloc(Math.max(0,size-head.length),7)]).toString('base64');
const imgMsg=(...urls)=>({role:'user',content:[{type:'text',text:'这件衣服有瑕疵吗'},...urls.map(url=>({type:'image_url',image_url:{url,detail:'high'}}))]});

test('图片：合法 data URL 原样透传给模型，记录图片张数，文本仍计入字符上限',async t=>{
 const {call,upstreamCalls,store}=await fixture(t,{app:{perMinuteCap:100}});
 const png=dataUrl('png',PNG_HEAD),jpg=dataUrl('jpeg',JPEG_HEAD),webp=dataUrl('webp',WEBP_HEAD);
 const r=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({messages:[{role:'system',content:'你是客服'},imgMsg(png,jpg,webp)]})});
 assert.equal(r.status,200);
 assert.deepEqual(upstreamCalls[0].body.messages[1],{role:'user',content:[{type:'text',text:'这件衣服有瑕疵吗'},
  {type:'image_url',image_url:{url:png}},{type:'image_url',image_url:{url:jpg}},{type:'image_url',image_url:{url:webp}}]});
 assert.equal(store.rows()[0].images,3);
 assert.ok(!JSON.stringify(store.rows()).includes('base64'),'不得存储图片内容');
 // 只有图片、没有文字也可以
 assert.equal((await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({messages:[{role:'user',content:[{type:'image_url',image_url:{url:png}}]}]})})).status,200);
 // 接近 1.5MB 的图片：字节不计入 24000 字符上限，且超过原 256KB 文本请求上限也放行
 const big=dataUrl('jpeg',JPEG_HEAD,1.5*1024*1024);
 assert.equal((await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({messages:[imgMsg(big)]})})).status,200);
 // 文本分段仍计入字符上限
 const longText={role:'user',content:[{type:'text',text:'x'.repeat(24001)},{type:'image_url',image_url:{url:png}}]};
 const over=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({messages:[longText]})});
 assert.equal(over.status,400);assert.equal(over.body.error.code,'limit_exceeded');
 assert.equal(upstreamCalls.length,3);
});

test('图片：外链、非 data URL、格式不符、超大、超张数、非 user 角色一律拒绝且不调用上游',async t=>{
 const {call,upstreamCalls,store}=await fixture(t,{app:{perMinuteCap:100}});
 const png=dataUrl('png',PNG_HEAD);
 const expect=async(messages,status,code,label)=>{
  const r=await call('/v1/ai/chat',{token:TOKEN_A,json:chatBody({messages})});
  assert.equal(r.status,status,label);if(code)assert.equal(r.body.error.code,code,label);
 };
 await expect([imgMsg('https://example.com/a.png')],400,'invalid_image','https 外链');
 await expect([imgMsg('http://169.254.169.254/latest/meta-data')],400,'invalid_image','元数据地址');
 await expect([imgMsg('file:///etc/passwd')],400,'invalid_image','file 协议');
 await expect([imgMsg('data:image/gif;base64,'+Buffer.from('GIF89a').toString('base64'))],400,'invalid_image','gif');
 await expect([imgMsg('data:image/svg+xml;base64,'+Buffer.from('<svg/>').toString('base64'))],400,'invalid_image','svg');
 await expect([imgMsg('data:image/png,'+'rawdata')],400,'invalid_image','非 base64');
 await expect([imgMsg('data:image/png;base64,@@@@')],400,'invalid_image','非法 base64 字符');
 await expect([imgMsg('data:image/png;base64,')],400,'invalid_image','空数据');
 await expect([imgMsg(' '+png)],400,'invalid_image','前导空格');
 await expect([imgMsg(dataUrl('png',JPEG_HEAD))],400,'invalid_image','声明 png 实为 jpeg');
 await expect([{role:'user',content:[{type:'image_url',image_url:'data:...'}]}],400,'invalid_request','image_url 非对象');
 await expect([{role:'user',content:[{type:'image_url',image_url:{url:123}}]}],400,'invalid_image','url 非字符串');
 await expect([{role:'user',content:[{type:'input_audio',input_audio:{}}]}],400,'invalid_request','未知分段类型');
 await expect([{role:'user',content:[]}],400,'invalid_request','空数组');
 await expect([{role:'system',content:[{type:'text',text:'x'}]}],400,'invalid_request','system 不允许数组');
 await expect([{role:'tool',tool_call_id:'c',content:[{type:'image_url',image_url:{url:png}}]}],400,'invalid_request','tool 不允许图片');
 await expect([imgMsg(dataUrl('jpeg',JPEG_HEAD,1.5*1024*1024+1))],400,'limit_exceeded','单张超 1.5MB');
 await expect([imgMsg(png,png),imgMsg(png,png)],400,'limit_exceeded','跨消息累计 4 张');
 await expect([imgMsg(png,png,png,png)],400,'limit_exceeded','单条 4 张');
 // 总请求体超过 6 MiB → 413（在解析前就被截断）
 const huge=await call('/v1/ai/chat',{token:TOKEN_A,raw:JSON.stringify(chatBody({messages:[imgMsg(png)],pad:'x'.repeat(6*1024*1024)}))});
 assert.equal(huge.status,413);
 assert.equal(upstreamCalls.length,0);assert.equal(store.rows().length,0);
});
