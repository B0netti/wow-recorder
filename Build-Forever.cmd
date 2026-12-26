@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title Warcraft Recorder Forever test build
if not exist "forever-smoke.cjs" goto :fail
where node.exe >nul 2>&1 || goto :neednode
node -e "process.exit(process.versions.node.split('.')[0]==='24' && process.arch==='x64' ? 0 : 1)" || goto :neednode
echo Installing dependencies from the project lockfile. This may take several minutes.
call npm ci || goto :fail
node forever-smoke.cjs || goto :fail
call npm run build || goto :fail
call npm pkg delete build.win.signtoolOptions || goto :fail
call npm pkg set build.productName=WarcraftRecorderForeverTest build.appId=org.WarcraftRecorder.ForeverTest || goto :fail
call npm --prefix release/app pkg set productName=WarcraftRecorderForeverTest || goto :fail
call node_modules\.bin\electron-builder.cmd build --win --dir --x64 --publish never || goto :fail
if not exist "release\build\win-unpacked\WarcraftRecorderForeverTest.exe" goto :fail
echo Build complete. Close the normal Recorder from its tray menu before starting this copy.
explorer.exe /select,"%CD%\release\build\win-unpacked\WarcraftRecorderForeverTest.exe"
pause
exit /b 0
:neednode
echo Install Node.js 24 x64 with npm, then reopen this file.
pause
exit /b 1
:fail
echo Build failed. Review the first error above. Native builds can require Visual Studio C++ build tools and Python.
pause
exit /b 1
