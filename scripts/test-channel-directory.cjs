'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createWorkbenchShops}=require('../src/main/workbench-shops');
test('account directory: legacy, archive, restore, stable order, duplicate validation, atomic and isolated',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-dir-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const A=path.join(dir,'A'),B=path.join(dir,'B');fs.mkdirSync(A);const original=JSON.stringify({shops:[{id:'old',name:'老店',platform:'pdd',createdAt:1}],version:3});
 const file=path.join(A,'shops.json');fs.writeFileSync(file,original);const d=createWorkbenchShops(A),other=createWorkbenchShops(B);a.equal(d.list()[0].id,'old');a.equal(fs.readFileSync(file,'utf8'),original);
 const n=d.add({name:'  A店 ',platform:'douyin'}),b=d.add({name:'A店',platform:'pdd'});a.equal(n.name,'A店');a.throws(()=>d.add({name:'ａ店',platform:'douyin'}),/同名/);a.throws(()=>d.change(n.id,'rename',' '),/1–80/);a.throws(()=>d.change(n.id,'rename','a\nb'),/控制/);a.throws(()=>d.change(n.id,'pin','1'));a.throws(()=>d.change(n.id,'other'));a.throws(()=>other.change(n.id,'restore'));a.ok(!other.get(n.id));
 d.change(n.id,'pin',true);d.change(b.id,'pin',true);a.deepEqual(d.list().map(s=>s.id),[n.id,b.id,'old']);d.change(b.id,'pin',false);a.deepEqual(d.list().map(s=>s.id),[n.id,'old',b.id]);
 d.change(n.id,'rename','旗舰');a.equal(d.get(n.id).id,n.id);d.change(n.id,'archive');a.equal(d.get(n.id),null);a.equal(d.archived()[0].name,'旗舰');a.throws(()=>d.change(n.id,'rename','xx'),/已移除/);a.throws(()=>d.add({name:'旗舰',platform:'douyin'}),/已移除/);
 const reopened=createWorkbenchShops(A);a.equal(reopened.archived()[0].id,n.id);reopened.change(n.id,'restore');a.equal(reopened.list()[0].name,'旗舰');a.equal(reopened.list()[0].pinned,true);a.equal(JSON.parse(fs.readFileSync(file)).version,3);
 fs.writeFileSync(file,'invalid');a.throws(()=>reopened.add({name:'xx',platform:'pdd'}),/无法读取/);a.equal(fs.readFileSync(file,'utf8'),'invalid');
});
