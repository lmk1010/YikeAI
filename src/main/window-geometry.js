'use strict';
// Sizes are native window bounds in Electron's display-independent pixels, not DOM/form sizes.
const LOGIN={width:440,height:510},DEMO={width:440,height:310},WORK={width:1320,height:845},WORK_MIN={width:830,height:590};
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
function fit(area,size,prior){
 const width=Math.min(area.width,Math.max(1,Math.round(size.width))),height=Math.min(area.height,Math.max(1,Math.round(size.height)));
 const x=prior?.x??(area.x+(area.width-width)/2),y=prior?.y??(area.y+(area.height-height)/2);
 return {x:Math.round(clamp(x,area.x,area.x+area.width-width)),y:Math.round(clamp(y,area.y,area.y+area.height-height)),width,height};
}
function plan(display,mode,saved){
 const area=display.workArea,work=mode==='work',same=work&&saved?.displayId===display.id;
 if(!work)return fit(area,mode==='demo'?DEMO:LOGIN);
 return fit(area,same?{width:Math.max(saved.bounds.width,WORK_MIN.width),height:Math.max(saved.bounds.height,WORK_MIN.height)}:WORK,same?saved.bounds:null);
}
function nativeWindowSizer({win,screen,offline,remember,workspacePolicy=null,onState=null}){
 let session=null,dead=false,applied=false,lastWork=null;
 const lockedMode=offline?'demo':'login';
 const normal=()=>win.getNormalBounds();
 const initialDisplay=()=>screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
 const near=()=>applied?screen.getDisplayMatching(normal()):initialDisplay();
 function rememberWork(){if(!session||!applied||win.isDestroyed())return;const b=normal(),d=screen.getDisplayMatching(b);
  if(workspacePolicy){
   if(lastWork?.session===session)remember.set(session,workspacePolicy.observation(d,b,lastWork));
  }else remember.set(session,{displayId:d.id,bounds:{...b}});
 }
 function apply({keep=false}={}){
  if(dead||win.isDestroyed()||win.isMinimized())return;
  const work=!!session,display=near(),area=display.workArea;
  if(!work&&win.isFullScreen()){win.setFullScreen(false);return;} // asynchronous on macOS; finish on leave-full-screen
  if(!work&&process.platform==='darwin'&&win.isSimpleFullScreen())win.setSimpleFullScreen(false);
  if(!work&&win.isMaximized())win.unmaximize();
  if(work&&(win.isFullScreen()||win.isMaximized()))return;
  if(workspacePolicy&&work&&keep&&applied)rememberWork();
  const saved=work&&(workspacePolicy?remember.get(session):(keep&&applied?{displayId:display.id,bounds:normal()}:remember.get(session)));
  const b=work&&workspacePolicy?workspacePolicy.planWork(display,saved):plan(display,work?'work':lockedMode,saved);
  lastWork=work&&workspacePolicy?{session,bounds:{...b},...workspacePolicy.intent(display,saved)}:null;
  win.setResizable(true);win.setMinimumSize(1,1); // remove workspace minimum before shrinking; don't use setContentSize
  win.setMaximizable(work);win.setFullScreenable(work);
  win.setBounds(b,false);
  if(work){win.setMinimumSize(Math.min(area.width,WORK_MIN.width),Math.min(area.height,WORK_MIN.height));}
  else{win.setResizable(false);}
  applied=true;onState?.(); // setMaximizable/setResizable 不发事件，自绘三大金刚需要显式同步
 }
 function setAccount(value){
  if(value===session&&applied)return;
  if(session)rememberWork();session=value;apply();
 }
 // Never restore/unminimize by surprise on sign-out/expiry. Resize when the user restores the window.
 const restored=()=>{if(!session)apply();};
 const leftFull=()=>{if(!session)apply();};
 const enteredFull=()=>{if(!session)win.setFullScreen(false);};
 const displayChanged=()=>{setImmediate(()=>{if(!dead)apply({keep:true});});};
 win.on('restore',restored);win.on('leave-full-screen',leftFull);win.on('enter-full-screen',enteredFull);
 win.on('close',rememberWork);screen.on('display-removed',displayChanged);screen.on('display-metrics-changed',displayChanged);
 win.once('closed',()=>{dead=true;screen.removeListener('display-removed',displayChanged);screen.removeListener('display-metrics-changed',displayChanged);});
 apply();return {setAccount};
}
module.exports={plan,fit,LOGIN,DEMO,WORK,WORK_MIN,nativeWindowSizer};
