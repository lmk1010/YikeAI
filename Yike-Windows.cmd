@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install the current LTS and open a new terminal.
  pause
  popd
  exit /b 1
)
node.exe ".\scripts\windows-start.cjs"
set "YIKE_EXIT=%errorlevel%"
if not "%YIKE_EXIT%"=="0" pause
popd
exit /b %YIKE_EXIT%
