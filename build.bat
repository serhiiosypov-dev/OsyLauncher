@echo off
chcp 65001 >nul
cd /d "%~dp0"
where cargo >nul 2>nul || (echo Установите Rust: https://rustup.rs & pause & exit /b 1)
if not exist src-tauri\turn-key.json echo Внимание: нет src-tauri\turn-key.json, связь с друзьями через реле TURN работать не будет.
set VERSION=
for /f "tokens=2 delims== " %%V in ('findstr /b /c:"version = " src-tauri\Cargo.toml') do if not defined VERSION set VERSION=%%~V
echo Собираю OsyLauncher %VERSION%, это займёт несколько минут...
cargo build --release --manifest-path src-tauri\Cargo.toml --config "build.rustflags=['--remap-path-prefix=%USERPROFILE%=user','--remap-path-prefix=%CD%=OsyLauncher']" || (echo Ошибка сборки & pause & exit /b 1)
if not exist dist mkdir dist
copy /y src-tauri\target\release\OsyLauncher.exe "dist\OsyLauncher-Setup-%VERSION%.exe" >nul || (echo Не удалось записать установщик & pause & exit /b 1)
echo Готово: dist\OsyLauncher-Setup-%VERSION%.exe
if "%1"=="" pause