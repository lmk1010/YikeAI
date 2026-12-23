'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{template}=require('../src/main/workbench-context-menu');
test('native context commands use capabilities, not clipboard or merchant content; stale target does nothing',()=>{
 let alive=true,enabled=false;const hits=[],wc={isDestroyed:()=>false,...Object.fromEntries(['cut','copy','paste','selectAll','undo','redo'].map(s=>[s,()=>hits.push(s)]))};
 const params={get selectionText(){throw Error('no page contents');},get linkURL(){throw Error('no page urls');},isEditable:true,formControlType:'input-password',editFlags:{canPaste:true,canCopy:true,canCut:true}};
 const rows=template({wc,params,alive:()=>alive});a.ok(!rows.some(x=>x.label==='剪切'||x.label==='复制'));rows.find(x=>x.label==='粘贴').click();a.deepEqual(hits,['paste']);
 alive=false;rows.find(x=>x.label==='粘贴').click();a.deepEqual(hits,['paste']);alive=true;
 const browse=template({wc,params:{isEditable:false,editFlags:{}},alive:()=>alive,browser:{allowed:x=>x==='home'||x==='reload'||enabled,run:s=>hits.push(s)}});
 a.deepEqual(browse.map(x=>x.enabled),[false,false,true,true]);browse[0].click();a.equal(hits.length,1);enabled=true;browse[0].click();a.equal(hits[1],'back');alive=false;browse[3].click();a.equal(hits.length,2);
});
