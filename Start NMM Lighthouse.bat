@echo off
rem Starts NMM Lighthouse on this computer and opens it in your browser.
title NMM Lighthouse
cd /d "%~dp0"

rem If the app is already running, just open it.
curl.exe -s -m 3 --noproxy "*" http://127.0.0.1:5173/ 2>nul | findstr /c:"<title>NMM Lighthouse</title>" >nul
if not errorlevel 1 (
  echo NMM Lighthouse is already running. Opening it in your browser.
  start "" "http://127.0.0.1:5173/"
  timeout /t 5 >nul
  exit /b 0
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get the LTS version from https://nodejs.org
  echo Then open this file again.
  pause
  exit /b 1
)

if not exist "node_modules\vite" (
  echo First start: downloading two free packages. This can take a minute.
  call npm.cmd ci
  if errorlevel 1 (
    echo.
    echo The download did not work. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo Keep this window open while you use the app. Close it to stop.
call npm.cmd run dev -- --open
echo.
echo The app has stopped. If it says port 5173 is in use, another program is using it.
echo Close that program, or restart your computer, then open this file again.
pause
