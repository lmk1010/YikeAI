'use strict';
// Use native edit commands directed to the exact surface the operator clicked.
// No payload is inspected: no selected text, input values, link URLs or clipboard reads.
const editCommands=[['撤销','undo','canUndo'],['重做','redo','canRedo'],['剪切','cut','canCut'],['复制','copy','canCopy'],['粘贴','paste','canPaste'],['全选','selectAll','canSelectAll']];
function template({wc,params,alive,browser}){
 const flags=params.editFlags||{},editable=params.isEditable,secret=params.formControlType==='input-password';
 const rows=[];
 if(editable||flags.canCopy){
  for(const [label,op,flag] of editCommands){
   if((!editable&&!['copy','selectAll'].includes(op))||(secret&&['copy','cut'].includes(op)))continue;
   rows.push({label,enabled:flags[flag]===true,click(){if(alive()&&!wc.isDestroyed())wc[op]();}});
  }
 }
 if(browser){
  if(rows.length)rows.push({type:'separator'});
  for(const [action,label] of [['back','后退'],['forward','前进'],['reload','刷新网页'],['home','返回渠道首页']]){
   rows.push({label,enabled:browser.allowed(action),click(){if(alive()&&!wc.isDestroyed()&&browser.allowed(action))browser.run(action);}});
  }
 }
 return rows;
}
function install({wc,window,alive,browser}){
 let navigation=0;wc.on('did-start-navigation',(_event,_url,inPlace,isMainFrame)=>{if(isMainFrame&&!inPlace)navigation++;});
 wc.on('context-menu',(_event,params)=>{
  if(!alive()||wc.isDestroyed())return;
  const win=window(),when=navigation,rows=template({wc,params,alive:()=>when===navigation&&alive(),browser});
  if(win&&!win.isDestroyed()&&rows.length)require('electron').Menu.buildFromTemplate(rows).popup({window:win});
 });
}
module.exports={install,template};
