@echo off
rem Builds ForkSearch-1.0.0.exe (portable) into windows\dist. Needs Node.js 20+.
cd /d "%~dp0windows"
call npm install || exit /b 1
call npm run dist || exit /b 1
echo.
echo Done: %~dp0windows\dist
pause
