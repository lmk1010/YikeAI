'use strict';
// Safe release verification for the manifest workbench only. No discovery/globs invoking legacy probes.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),argv=process.argv.slice(2),mode=argv[0]||'all';
function fail(message){console.error(message);process.exit(2);}
if(argv.length>1||!['all','unit','desktop','list'].includes(mode))fail('Usage: node scripts/qa/run.cjs [all|unit|desktop|list]');
if(require(path.join(root,'package.json')).main!=='src/main/workbench-main.js')fail('Unknown desktop entry: release check refused.');
const groups={
 unit:['test-channel-directory.cjs','test-workbench-context-menu.cjs','test-audit-data-continuity.cjs','test-business-lifecycle.cjs','test-inbox-queue.cjs','test-recent-history.cjs','test-workbench-bounds.cjs','test-persistent-session.cjs','test-product-auth-lifecycle.cjs','test-conversation-actions.cjs','test-settings-center.cjs'],
 desktop:['e2e-login-accounts.cjs','e2e-channel-desk.cjs','e2e-sidebar-splitter.cjs','e2e-workbench-product-audit.cjs','e2e-workbench-bounds.cjs','e2e-business-lifecycle.cjs','e2e-persistent-session.cjs','e2e-conversation-actions.cjs','e2e-settings-center.cjs','e2e-live-channel.cjs']
};
if(mode==='list'){console.log(JSON.stringify(groups,null,2));process.exit(0);}
if(Number(process.versions.node.split('.')[0])<22)fail('需要 Node 22 或更高；本命令不会安装系统工具。');
const folders=mode==='all'?Object.keys(groups):[mode];const env=Object.fromEntries([
 'PATH','HOME','LANG','LC_ALL','TMPDIR','TMP','TEMP','USER','USERNAME','USERPROFILE','APPDATA','LOCALAPPDATA','SystemRoot','SYSTEMROOT',
 'DISPLAY','WAYLAND_DISPLAY','XDG_RUNTIME_DIR','ComSpec','COMSPEC','SHELL'
].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
if(folders.includes('desktop')){
 const depDir=path.join(__dirname,'node_modules','playwright-core');
 if(!fs.existsSync(path.join(depDir,'package.json')))fail('先在项目根目录执行 npm --prefix scripts/qa ci --ignore-scripts --no-audit，安装锁定的 QA 依赖。');
 if(require(path.join(depDir,'package.json')).version!==require('./package.json').devDependencies['playwright-core'])fail('QA 依赖版本不符，请按锁文件重新安装。');
 env.PLAYWRIGHT_CORE_PATH=depDir;
}
let failed=0,total=0;for(const group of folders)for(const file of groups[group]){
 total++;console.log('\n['+group+'] '+file);const entry=path.join(root,'scripts',file);
 const args=group==='unit'?['--test',entry]:[entry];
 const r=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit',timeout:120000});
 if(r.status!==0||r.error){failed++;console.error('FAIL '+file+(r.error?' ('+r.error.code+')':''));}
}
console.log('\n'+(total-failed)+'/'+total+' suites passed'+(failed?'; do not sign off.':'.'));if(failed)process.exitCode=1;
