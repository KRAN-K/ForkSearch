@echo off
rem Builds the Android project. Needs Node.js 20+, JDK 17 and Android Studio/SDK.
cd /d "%~dp0android"
call npm install || exit /b 1
call npm run prep || exit /b 1
cd android
call gradlew.bat assembleDebug || exit /b 1
echo.
echo APK: %~dp0android\android\app\build\outputs\apk\debug\app-debug.apk
pause
