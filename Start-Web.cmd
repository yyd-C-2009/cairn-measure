@echo off
cd /d "%~dp0"
node scripts/build-kernel.mjs
if errorlevel 1 goto fail
node scripts/serve-web.mjs
if not errorlevel 1 exit /b 0
:fail
pause
exit /b 1
