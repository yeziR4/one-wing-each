@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node -e "process.exit(+process.versions.node.split('.')[0] >= 20 ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS for Windows x64 at https://nodejs.org/ and reopen Play.cmd.
  pause
  exit /b 1
)
if not exist node_modules\@smartspectra\node-sdk\package.json (
  echo Installing SmartSpectra for the first launch. This may take a few minutes.
  call npm ci --no-fund --no-audit
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node server.mjs --open
if errorlevel 1 pause
