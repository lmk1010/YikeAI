'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {createRecentHistory}=require('../src/main/recent-history');
test('reference-only 12-row MRU, duplicate IDs are scoped to shop; stale refs/deleted shops and corruption',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'yike-recent-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const ids=Array.from({length:14},()=>randomUUID()),valid=new Set(ids),same='manual:'+randomUUID();let now=1810000000000;
 const lookup=()=>r=>valid.has(r.shopId)&&(r.kind==='channel'||(r.chatId===same&&ids.indexOf(r.shopId)<2))?{title:'mutable-'+r.shopId,shopName:'sensitive title',platform:'qa'}:null;
 const make=(account)=>createRecentHistory(path.join(root,account),{lookup,now:()=>now});
 const a=make('a'),b=make('b');assert.deepEqual(a.list(),[]);
 for(const id of ids)a.visit({kind:'channel',shopId:id});
 assert.equal(a.list().length,12);assert.equal(a.list()[0].shopId,ids.at(-1));assert.deepEqual(b.list(),[]);
 const ref=(idx)=>({kind:'chat',chatId:same,shopId:ids[idx]});
 a.visit(ref(0));a.visit(ref(1));a.visit(ref(0));assert.deepEqual(a.list().slice(0,2).map(r=>r.shopId),ids.slice(0,2));assert.equal(a.list().filter(r=>r.kind==='chat').length,2);
 assert.throws(()=>a.visit(ref(2)));assert.throws(()=>a.visit({...ref(1),chatId:'platform:raw-other'}));
 const file=path.join(root,'a','recent.json'),raw=fs.readFileSync(file,'utf8');assert.ok(!raw.includes('sensitive title')&&!raw.includes('mutable-')&&!raw.includes('qa'));
 assert.deepEqual(make('a').list(),a.list());valid.delete(ids[0]);assert.ok(!a.list().some(r=>r.shopId===ids[0]));a.forgetShop(ids[0]);assert.ok(!fs.readFileSync(file,'utf8').includes(ids[0]));
 fs.writeFileSync(file,'{broken');assert.throws(()=>a.list());assert.equal(fs.readFileSync(file,'utf8'),'{broken');a.clear();assert.deepEqual(a.list(),[]);
});
