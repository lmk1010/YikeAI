'use strict';
// Passive workbench only. Save intentional window geometry, not the default nor account/merchant content.
const {fit,WORK_MIN}=require('./window-geometry'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const DEFAULT=Object.freeze({width:1120,height:720}),OLD=Object.freeze({width:1320,height:845});
const sameSize=(a,b)=>a.width===b.width&&a.height===b.height,samePosition=(a,b)=>a.x===b.x&&a.y===b.y;
function valid(r){return !!r&&Number.isSafeInteger(r.displayId)&&r.bounds&&['x','y','width','height'].every(k=>Number.isSafeInteger(r.bounds[k])&&Math.abs(r.bounds[k])<1000000)&&r.bounds.width>0&&r.bounds.height>0;}
function intent(display,r){
 if(!valid(r))return {sizeCustom:false,positionCustom:false};
 if(r.version===2)return {sizeCustom:r.sizeCustom===true,positionCustom:r.positionCustom===true};
 // Older in-memory observations tagged even untouched default windows as "saved".
 const oldFit=fit(display.workArea,OLD),unchanged=sameSize(OLD,r.bounds)||(r.displayId===display.id&&sameSize(oldFit,r.bounds));
 return {sizeCustom:!unchanged,positionCustom:r.displayId===display.id&&!samePosition(fit(display.workArea,r.bounds),r.bounds)};
}
function planWork(display,r){
 const flags=intent(display,r),size=flags.sizeCustom?{width:Math.max(WORK_MIN.width,r.bounds.width),height:Math.max(WORK_MIN.height,r.bounds.height)}:DEFAULT;
 return fit(display.workArea,size,flags.positionCustom&&r.displayId===display.id?r.bounds:null);
}
function observation(display,actual,applied){
 if(!applied)return null;
 const sizeCustom=applied.sizeCustom||!sameSize(actual,applied.bounds),positionCustom=applied.positionCustom||!samePosition(actual,applied.bounds);
 return sizeCustom||positionCustom?{version:2,displayId:display.id,bounds:{...actual},sizeCustom,positionCustom}:null;
}
function createGeometryMemory(base){
 const memory=new Map(),loaded=new Set();const file=k=>path.join(base,'window-layout',k+'.json');
 const scoped=k=>typeof k==='string'&&/^[0-9a-f]{64}$/.test(k);
 return {
  get(k){if(!scoped(k))return;if(!loaded.has(k)){loaded.add(k);try{const f=file(k),s=fs.lstatSync(f);if(s.isFile()&&s.size<1500){const r=JSON.parse(fs.readFileSync(f,'utf8'));if(valid(r))memory.set(k,r);}}catch{}}return memory.get(k);},
  set(k,r){if(!scoped(k))return;this.get(k);const prior=memory.get(k);if(JSON.stringify(prior??null)===JSON.stringify(r??null))return;
   if(!r){memory.delete(k);try{fs.unlinkSync(file(k));}catch{}return;}
   if(!valid(r))return;memory.set(k,r);const f=file(k),d=path.dirname(f),tmp=f+'.'+randomUUID();
   try{fs.mkdirSync(d,{recursive:true,mode:0o700});if(!fs.lstatSync(d).isDirectory())return;fs.writeFileSync(tmp,JSON.stringify(r),{mode:0o600,flag:'wx'});fs.renameSync(tmp,f);}catch{}finally{try{fs.unlinkSync(tmp);}catch{}}
  }
 };
}
module.exports={DEFAULT,planWork,intent,observation,createGeometryMemory};
