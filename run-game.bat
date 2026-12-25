@echo off
rem Starts a local server and opens the game in the default browser.
rem A server is needed: browsers block loading cards.json from a file:// page.
setlocal
cd /d "%~dp0"
set PORT=8421
set URL=http://127.0.0.1:%PORT%/index.html

rem Reuse the server if it is already running
netstat -ano | findstr /c:"127.0.0.1:%PORT% " | findstr LISTENING >nul && goto open

set PY=
where python >nul 2>&1 && set PY=python
where py >nul 2>&1 && set PY=py
if not defined PY (
  echo Python was not found. Install it from https://www.python.org and try again.
  pause
  exit /b 1
)

start "Village Horizons Server - close to stop" /min %PY% -m http.server %PORT% --bind 127.0.0.1
rem Give the server a moment to start
ping -n 2 127.0.0.1 >nul

:open
start "" "%URL%"
