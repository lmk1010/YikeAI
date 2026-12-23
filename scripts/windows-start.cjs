'use strict';
// Windows source launcher; no child is run through a shell and no password is accepted as an argument.
const fs = require('node:fs');
const { join, win32 } = require('node:path');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline/promises');
const { createHash } = require('node:crypto');
const { PROD_ORIGIN } = require('../src/main/account-session');

const ROOT = join(__dirname, '..');

function locations(base = process.env.LOCALAPPDATA) {
  if (!base || !/^[a-z]:[\\/]/i.test(base)) throw Error('找不到本机 LOCALAPPDATA，请在当前 Windows 用户的终端运行。');
  return {
    demo: win32.join(base, 'YikeAI', 'OfflineDemo', 'workbench'),
    // 与 deploy/cloud/start-client.cjs 相同的目录规则，两个入口看到的是同一份 prod 工作区。
    prod: win32.join(base, 'YikeAI', 'Cloud', createHash('sha256').update(PROD_ORIGIN).digest('hex').slice(0, 24)),
  };
}
function childEnv(mode, paths, source = process.env) {
  // Windows keys are case-insensitive. Never let an old profile, service URL or auto-open flag cross modes.
  const env = Object.fromEntries(Object.entries(source).filter(([key]) =>
    !/^(YIKE_|SHOP_PILOT_|AUTH_|ELECTRON_RUN_AS_NODE$|ELECTRON_OVERRIDE_DIST_PATH$)/i.test(key)));
  if (mode === 'demo') {
    env.SHOP_PILOT_MOCK = '1';
    env.YIKE_USER_DATA = paths.demo;
  } else if (mode === 'prod') {
    env.YIKE_AUTH_ORIGIN = PROD_ORIGIN;
    env.YIKE_USER_DATA = paths.prod;
  } else throw Error('未知启动模式。');
  return env;
}
function childDone(file, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd: ROOT, env, stdio: 'inherit', shell: false });
    const stop = () => { if (child.exitCode === null && !child.killed) child.kill(); };
    for (const s of ['SIGINT', 'SIGTERM']) process.once(s, stop);
    const clean = () => { for (const s of ['SIGINT', 'SIGTERM']) process.removeListener(s, stop); };
    child.once('error', (error) => { clean(); reject(error); });
    child.once('exit', (code) => { clean(); resolve(code ?? 1); });
  });
}
function electronBinary() {
  // Official Windows distribution path, under this checkout's locked dependency. Do not use a global Electron.
  const binary = join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
  if (!fs.existsSync(binary)) throw Error('缺少 Windows 版 Electron。请在项目目录执行 npm.cmd ci。不要复制 Mac 的 node_modules。');
  return binary;
}
async function prompt(text) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('此操作需要交互式 Windows 终端。');
  const rl = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 });
  try { return (await rl.question(text)).trim(); } finally { rl.close(); }
}
async function main(args) {
  if (process.platform !== 'win32') throw Error('这是 Windows 启动器；macOS 请使用项目根目录的 .command 文件。');
  const paths = locations();
  if (args.length > 1) throw Error('仅支持一个模式参数；不要传入用户名、密码或令牌。');
  let mode = args[0];
  if (!mode) {
    const option = await prompt('易客 AI · Windows\n  1  工作台（连 ' + PROD_ORIGIN + '）【回车默认】\n  2  离线演示（虚构数据）\n  3  检查运行环境\n  0  退出\n请选择：');
    if (option === '0') return 0;
    mode = ({'':'prod',1:'prod',2:'demo',3:'check'})[option];
  }
  if (!['prod','demo','check'].includes(mode)) throw Error('请选择 prod、demo 或 check。');
  const exe = electronBinary();
  if (mode === 'check') {
    console.log('检查通过：Node ' + process.versions.node + ' / ' + process.arch + '，已找到 electron.exe。未启动客户端。');
    return 0;
  }
  const env = childEnv(mode, paths);
  if (mode === 'demo') return childDone(exe, [ROOT], env);
  console.log('易客 prod：' + PROD_ORIGIN); return childDone(exe, [ROOT], env);
}
if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }).catch((error) => {
  console.error('未启动：' + error.message); process.exitCode = 1;
});
module.exports = { locations, childEnv };
