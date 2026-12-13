@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Установите Node.js: https://nodejs.org & pause & exit /b 1)
set CSC_IDENTITY_AUTO_DISCOVERY=false
echo [1/2] Установка зависимостей...
call npm install || (echo Ошибка npm install & pause & exit /b 1)
echo [2/2] Сборка установщика...
if exist dist rmdir /s /q dist
call npm run dist || (echo Ошибка сборки & pause & exit /b 1)
echo.
for /f "delims=" %%V in ('node -p "require('./package.json').version"') do set APP_VERSION=%%V
echo Готово! Установщик: dist\OsyLauncher-Setup-%APP_VERSION%.exe
echo Если иконка в проводнике старая - перезапустите проводник или очистите кэш иконок.
start "" dist
pause
