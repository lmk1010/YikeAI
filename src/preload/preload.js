'use strict';
const {contextBridge,ipcRenderer}=require('electron');
const invoke=key=>(...args)=>ipcRenderer.invoke(key,...args);
// 店铺移除 / 恢复时同步易客云登记（恢复前先占名额，超限则不恢复；移除后释放名额）。本地模式下两个 billing 调用直接放行。
async function manageShop(arg){
 if(arg?.op==='restore')await ipcRenderer.invoke('billing:shop-bind',arg.id);
 const r=await ipcRenderer.invoke('shops:manage',arg);
 if(arg?.op==='archive')void ipcRenderer.invoke('billing:shop-release',arg.id).catch(()=>{});
 return r;
}
contextBridge.exposeInMainWorld('yike',{
 setChromeTheme:invoke('window:theme'),authState:invoke('auth:state'),signIn:invoke('auth:login'),offlineDemo:invoke('auth:demo'),signOut:invoke('auth:logout'),
 // 自绘三大金刚（Windows/Linux；mac 用原生红绿灯，渲染层不显示按钮）
 winMinimize:invoke('window:minimize'),winMaximizeToggle:invoke('window:maximize-toggle'),winClose:invoke('window:close'),winState:invoke('window:state'),
 onWinState(cb){const fn=(_e,s)=>cb(s);ipcRenderer.on('window:state',fn);return ()=>ipcRenderer.removeListener('window:state',fn)},
 importLoginName:invoke('auth:history-import'),forgetLoginAccount:invoke('auth:history-forget'),forgetLoginPassword:invoke('auth:history-forget-password'),
 onAuthLocked(cb){const fn=(_e,reason)=>cb(reason);ipcRenderer.on('auth:locked',fn);return ()=>ipcRenderer.removeListener('auth:locked',fn)},
 recentList:invoke('recent:list'),recentVisit:invoke('recent:visit'),recentClear:invoke('recent:clear'),
 info:invoke('app:info'),about:invoke('app:about'),diagnose:invoke('app:diagnose'),revealData:invoke('app:reveal-data'),setBadge:invoke('window:badge'),listShops:invoke('shops:list'),archivedShops:invoke('shops:archived'),manageShop,purgeShop:invoke('shops:purge'),purgeArchivedShops:invoke('shops:purge-archived'),shopBackupInfo:invoke('shops:backup-info'),cleanShopBackups:invoke('shops:clean-backup'),addShop:invoke('billing:shops-add'),removeShop:invoke('shops:remove'),login:invoke('shops:login'),
 openChat:invoke('chat:open'),previewOfficialChat:invoke('chat:official-preview'),copyPddDiagnostic:invoke('chat:copy-pdd-diagnostic'),saveDraft:invoke('chat:save-draft'),setChatRead:invoke('chat:read-state'),linkTicket:invoke('workspace:link-ticket'),send:invoke('chat:send'),sendImage:invoke('chat:send-image'),sendVideo:invoke('chat:send-video'),exportChatHistory:invoke('chat:export-history'),draft:invoke('ai:draft'),collect:invoke('state:collect'),
  remarkOrder:invoke('chat:remark'),listStaff:invoke('chat:staff'),chatOrders:invoke('chat:orders'),shopStatus:invoke('shop:status'),transferChat:invoke('chat:transfer'),transferRotate:invoke('chat:transfer-rotate'),closePlatformRobot:invoke('chat:robot-close'),setOnlineStatus:invoke('shop:online-status'),syncProducts:invoke('shop:sync-products'),syncProductStatus:invoke('shop:sync-status'),productPullLog:invoke('shop:product-pull-log'),clearProductPullLog:invoke('shop:clear-product-pull-log'),finishShopOnboarding:invoke('shop:onboarding-done'),
  pddDismissPopups:invoke('pdd:dismiss-popups'),pddUpdateAddress:invoke('pdd:update-address'),pddAgreeAddress:invoke('pdd:agree-address'),pddLittlePay:invoke('pdd:little-pay'),
 learnRecord:invoke('learn:record'),learnList:invoke('learn:list'),learnToggle:invoke('learn:toggle'),learnRemove:invoke('learn:remove'),learnMatch:invoke('learn:match'),
 notifyGet:invoke('notify:get'),notifySet:invoke('notify:set'),notifyTest:invoke('notify:test'),
  payPlan:invoke('pay:plan'),payMark:invoke('pay:mark'),payList:invoke('pay:list'),payScanStore:invoke('pay:scan-store'),
 fundCandidates:invoke('fund:candidates'),fundSubmit:invoke('fund:submit'),
 onlineStatusGet:invoke('shop:online-status-get'),
 shopProxyGet:invoke('shop:proxy-get'),shopProxySet:invoke('shop:proxy-set'),shopProxyTest:invoke('shop:proxy-test'),shopClearCache:invoke('shop:clear-cache'),
 updateCheck:invoke('update:check'),updateStatus:invoke('update:status'),
 editRecord:invoke('workspace:edit'),
 workspace:invoke('workspace:view'),addRecord:invoke('workspace:add'),removeRecord:invoke('workspace:remove'),ticketStatus:invoke('workspace:ticket'),settings:invoke('workspace:settings'),channelRules:invoke('workspace:rules'),report:invoke('workspace:report'),
 layoutChannel:invoke('channel:layout'),hideChannel:invoke('channel:hide'),channelCommand:invoke('channel:command'),
 onChannelState(cb){const fn=(_e,s)=>cb(s);ipcRenderer.on('channel:state',fn);return ()=>ipcRenderer.removeListener('channel:state',fn)},
 onOpenOfficial(cb){const fn=(_e,id)=>cb(id);ipcRenderer.on('channel:open-official',fn);return ()=>ipcRenderer.removeListener('channel:open-official',fn)},
 onChannelSearch(cb){const fn=()=>cb();ipcRenderer.on('channel:focus-search',fn);return ()=>ipcRenderer.removeListener('channel:focus-search',fn)},
 onNotify(cb){if(typeof ipcRenderer?.on!=='function')return ()=>{};const fn=(_e,x)=>cb(x);ipcRenderer.on('app:notify',fn);return ()=>ipcRenderer.removeListener?.('app:notify',fn)},
 onState(cb){const fn=(_e,s)=>cb(s);ipcRenderer.on('state:update',fn);return ()=>ipcRenderer.removeListener('state:update',fn)},
 // 易客云 AI 算力：剩余百分比与到期、计费提示、去充值（固定打开官网价格页）
 billingStatus:invoke('billing:status'),billingRefresh:invoke('billing:refresh'),openRecharge:invoke('billing:recharge'),dismissBilling:invoke('billing:dismiss'),
 onBillingUpdate(cb){const fn=(_e,s)=>cb(s);ipcRenderer.on('billing:update',fn);return ()=>ipcRenderer.removeListener('billing:update',fn)},
 onBillingAlert(cb){const fn=(_e,s)=>cb(s);ipcRenderer.on('billing:alert',fn);return ()=>ipcRenderer.removeListener('billing:alert',fn)}
});
