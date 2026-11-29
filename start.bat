@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18+ is required. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
node "%~dp0server.js" %*
