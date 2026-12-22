@echo off
rem Starts NMM Lighthouse on this computer and opens it in your browser.
title NMM Lighthouse
cd /d "%~dp0"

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
echo The app has stopped. If it says the port is in use, the app is already running:
echo open http://127.0.0.1:5173 in your browser.
pause
