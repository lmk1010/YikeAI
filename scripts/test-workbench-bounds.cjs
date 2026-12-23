'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {planWork,intent,observation,createGeometryMemory}=require('../src/main/workbench-bounds');
const d=(x,y,width,height,id=1)=>({id,workArea:{x,y,width,height}}),desktop=d(0,40,1440,920),laptop=d(0,28,1000,655),second=d(-1920,22,1920,1040,4);
test('unmodified and stale large defaults recenter and shrink; preserve explicit sizes including 1320×845',()=>{
 a.deepEqual(planWork(desktop),{x:160,y:140,width:1120,height:720});
 a.deepEqual(planWork(desktop,{displayId:1,bounds:{x:60,y:78,width:1320,height:845}}),planWork(desktop));
 a.deepEqual(planWork(laptop,{displayId:1,bounds:{...laptop.workArea}}),laptop.workArea);
 const manual={version:2,sizeCustom:true,positionCustom:true,displayId:1,bounds:{x:12,y:51,width:1320,height:845}};a.deepEqual(planWork(desktop,manual),manual.bounds);
 a.deepEqual(planWork(second,manual),{x:-1620,y:120,width:1320,height:845});a.deepEqual(planWork(laptop,manual),laptop.workArea);
 const moved={displayId:1,bounds:{x:11,y:51,width:1320,height:845}};a.deepEqual(planWork(desktop,moved),{x:11,y:51,width:1120,height:720});
});
test('no record for untouched default; per-account saved overrides survive fresh memory',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yike-size-')),key='a'.repeat(64);try{
 const m=createGeometryMemory(dir),typical=planWork(desktop),applied={bounds:typical,...intent(desktop,null)};
 m.set(key,observation(desktop,typical,applied));a.deepEqual(fs.readdirSync(dir),[]);
 const changed={...typical,width:1016,height:656};m.set(key,observation(desktop,changed,applied));
 const fresh=createGeometryMemory(dir);a.equal(fresh.get(key).sizeCustom,true);a.equal(fresh.get(key).positionCustom,false);a.equal(fresh.get('b'.repeat(64)),undefined);a.deepEqual(planWork(desktop,fresh.get(key)),{x:212,y:172,width:1016,height:656});
 const r={...changed,x:389,y:254};m.set(key,observation(desktop,r,applied));a.deepEqual(planWork(desktop,createGeometryMemory(dir).get(key)),r);m.set(key,null);a.equal(createGeometryMemory(dir).get(key),undefined);
 }finally{fs.rmSync(dir,{force:true,recursive:true});}});
