'use strict';
// 拼多多商品知识同步（src/main/pdd-catalog.js）：内存工作区 + 假页面 + 假云端，不连任何真实接口。
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createPddCatalog,requestIdFor}=require('../src/main/pdd-catalog');
const SHOP={id:'36c782ed-db54-4524-bb99-3a24d8b448be',platform:'pdd',name:'测试店'};

function memoryWorkspace(){
 const rows=[];
 return {rows,
  view:()=>({knowledge:rows}),
  add(id,kind,data){assert.equal(kind,'knowledge');const row={id:'k'+rows.length,...data,tags:String(data.tags||'').split(',').filter(Boolean)};rows.push(row);return row;},
  edit(id,kind,rowId,data){const row=rows.find(x=>x.id===rowId);assert.equal(data.version,row.version||0);Object.assign(row,data,{tags:String(data.tags||'').split(',').filter(Boolean),version:(row.version||0)+1});return row;}};
}
function detail(version,stock=471){
 return {goodsId:'852723248143',version,name:'多功能陶瓷宠物碗',desc:'',cats:['宠物/宠物食品及用品','猫/狗日用品','碗'],marketPrice:47,minGroupPrice:39,maxGroupPrice:41,
  skus:[{spec:'尺寸：纯白猫狗碗_【水粮通用】',groupPrice:39,price:44,stock},{spec:'尺寸：满花柿子碗_【水粮通用】',groupPrice:41,price:46,stock:493}],
  shipHours:48,refundable:true,fakeCompensation:true,preSale:false,twoPiecesDiscount:98,groupSize:2,buyLimit:null,
  detailImages:[{url:'https://img.pddpic.com/a.jpeg',height:1000}],carouselImages:[]};
}
function fakePage(state){
 return async(id,expr)=>{
  state.calls.push(expr);
  if(expr==='window.__sp.collect()')return {ok:true,conversations:state.noBuyer?[]:[{id:'9243628924'}]};
  if(expr.startsWith('window.__sp.catalog('))return {ok:true,data:[{goodsId:'852723248143',name:'多功能陶瓷宠物碗'}]};
  if(expr.startsWith('window.__sp.goodsDetail('))return {ok:true,data:state.detail};
  if(expr.startsWith('window.__sp.detailImages('))return {ok:true,data:['data:image/jpeg;base64,/9j/AAAA','data:image/jpeg;base64,/9j/BBBB']};
  throw Error('unexpected '+expr);
 };
}
function fakeCloud(state){
 return ()=>state.cloudOff?null:{chat:async req=>{
  state.vision.push(req);
  assert.equal(req.purpose,'summary');
  const parts=req.messages[1].content;assert.ok(parts.filter(p=>p.type==='image_url').length<=3);
  if(state.visionFails)throw Error('upstream');
  return {message:{content:'· 碗口直径 13cm，高 7cm\n· 材质：陶瓷，可用洗碗机\n买家常用叫法：宠物碗、猫碗、狗碗'}};
 }};
}
function setup(extra={}){
 const state={calls:[],vision:[],detail:detail('v1'),...extra},workspace=memoryWorkspace();
 const catalog=createPddCatalog({workspace,page:fakePage(state),cloud:fakeCloud(state),wait:async()=>{}});
 return {state,workspace,catalog};
}

test('首次同步：写入规格、价格、发货与售后，以及识图提取的详情页要点和买家叫法',async()=>{
 const {state,workspace,catalog}=setup();
 const r=await catalog.sync(SHOP);
 assert.deepEqual(r,{ok:true,total:1,added:1,updated:0,unchanged:0,failed:0,summarized:1});
 const row=workspace.rows[0];
 assert.equal(row.requestId,requestIdFor(SHOP.id,'852723248143'));
 assert.equal(row.title,'商品：多功能陶瓷宠物碗');
 for(const part of ['拼团价：39-41 元（划线价 47 元）','纯白猫狗碗_【水粮通用】：39 / 44 元，库存 471','承诺 48 小时内发货','支持退款','假一赔十','两件 9.8 折','2 人成团','碗口直径 13cm','详情版本：v1'])
  assert.ok(row.body.includes(part),part);
 assert.deepEqual(row.tags.slice(0,3),['宠物碗','猫碗','狗碗']);
 assert.equal(state.vision.length,1);
 const k=catalog.knowledgeFor(SHOP.id,'852723248143');
 assert.match(k.body,/碗口直径 13cm/);
});

test('商品未改版：复用上次识图结果，不再扣算力；库存变化只更新正文',async()=>{
 const {state,workspace,catalog}=setup();
 await catalog.sync(SHOP);
 assert.equal((await catalog.sync(SHOP)).unchanged,1);
 state.detail=detail('v1',300);
 const r=await catalog.sync(SHOP);
 assert.equal(r.updated,1);assert.equal(r.summarized,0);
 assert.equal(state.vision.length,1,'同一版本不重复识图');
 assert.match(workspace.rows[0].body,/库存 300/);
 assert.match(workspace.rows[0].body,/碗口直径 13cm/);
});

test('商品改版：重新识图并更新条目',async()=>{
 const {state,workspace,catalog}=setup();
 await catalog.sync(SHOP);
 state.detail=detail('v2');
 const r=await catalog.sync(SHOP);
 assert.equal(r.updated,1);assert.equal(r.summarized,1);assert.equal(state.vision.length,2);
 assert.match(workspace.rows[0].body,/详情版本：v2/);
 assert.equal(workspace.rows.length,1);
});

test('识图失败或未连接云端：仍写入规格与价格，下次再补识图',async()=>{
 for(const extra of [{visionFails:true},{cloudOff:true}]){
  const {workspace,catalog,state}=setup(extra);
  const r=await catalog.sync(SHOP);
  assert.equal(r.added,1);assert.equal(r.summarized,0);
  assert.doesNotMatch(workspace.rows[0].body,/详情页要点/);
  assert.match(workspace.rows[0].body,/拼团价：39-41/);
  state.visionFails=false;state.cloudOff=false;
  assert.equal((await catalog.sync(SHOP)).summarized,1);
 }
});

test('没有任何买家会话时给出明确提示，不写入知识',async()=>{
 const {workspace,catalog}=setup({noBuyer:true});
 await assert.rejects(catalog.sync(SHOP),/至少一个买家会话/);
 assert.equal(workspace.rows.length,0);
});

test('同步日志事件：记录拼多多商品来源、数量与单商品失败',async()=>{
 const {state,catalog}=setup();
 const events=[]; const r=await catalog.sync(SHOP,{onEvent:(event,data)=>events.push([event,data])});
 assert.equal(r.total,1);
 const start=events.find(x=>x[0]==='product_sync.pdd_catalog');
 assert.deepEqual(start[1],{source:'session',count:1,limit:30});
 const bad=setup(); bad.state.detail=null; const badEvents=[];
 const br=await bad.catalog.sync(SHOP,{onEvent:(event,data)=>badEvents.push([event,data])});
 assert.equal(br.failed,1);
 const err=badEvents.find(x=>x[0]==='product_sync.pdd_item_error');
 assert.equal(err[1].goodsId,'852723248143'); assert.match(err[1].error,/TypeError|undefined|null|Cannot/i);
});
