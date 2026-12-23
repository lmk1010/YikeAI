# Windows：从源码启动易客 AI

这是开发版启动说明，不是安装包。**工作台**（连线上 `https://203.0.113.10`，账号和数据都在生产）和**离线演示**各有入口和数据目录。第一次用建议先跑环境检查；无需管理员权限、Docker 或防火墙放行。

## 首次准备

1. 在 Windows 安装 **Node.js**（含 npm，建议当前 LTS；不锁具体版本），重新打开终端。
2. 把项目源码放在当前用户可读写的目录，不要复制另一台机器的 `node_modules`。在包含 `package-lock.json` 的项目根目录打开 PowerShell：

   ```powershell
   node.exe --version
   npm.cmd ci
   node.exe .\scripts\windows-start.cjs check
   ```

   `npm.cmd ci` 会按锁文件下载依赖及 Windows 版 Electron，需要联网；不会安装到全局。检查只验证 Node、本地 Electron 文件存在，不表示已在该电脑上完成界面测试。

## 使用

双击根目录 **Yike-Windows.cmd**，输入编号。也可在 PowerShell 直接运行下表的命令。

| 目的 | 菜单 | 命令 |
|---|---:|---|
| 打开工作台（prod，默认） | 1 / 回车 | `node.exe .\scripts\windows-start.cjs prod` |
| 不用账号看虚构数据 | 2 | `node.exe .\scripts\windows-start.cjs demo` |
| 检查运行环境 | 3 | `node.exe .\scripts\windows-start.cjs check` |

**prod：**用管理员在服务器上建好的易客账号登录，账号存在服务器 MySQL。工作台数据在 `%LOCALAPPDATA%\YikeAI\Cloud\<服务地址摘要>`。

**离线演示：**选 2，在客户端点击「进入离线演示」。不用输入真实账号。显示的店铺、来信和发送回显用于演示，不代表平台采集或实际投递。

## 数据与退出

- 离线演示：`%LOCALAPPDATA%\YikeAI\OfflineDemo\workbench`。不复用正式工作区或店铺会话。不要将任一目录提交到仓库或放进公共共享盘。
- 提示缺失 `electron.exe` 时，从项目根目录重新执行 `npm.cmd ci`。不要使用 macOS 的 `.command`，也不必修改 PowerShell 执行策略。
- 账号开通、吊销、停用都在线上管理后台处理，见[账号服务说明](../apps/auth/README.md)。
  将示例用户名换成需要吊销会话的实际账号。服务端仅保存密码哈希。本机运行环境不等于企业级多机部署。
