@echo off
rem Starts a server that phones and tablets in the same Wi-Fi can reach, and shows the address to open.
rem It only sends the files of the game. To play on this computer, use run-game.bat instead.
setlocal
cd /d "%~dp0"
set PY=
where python >nul 2>&1 && set PY=python
where py >nul 2>&1 && set PY=py
if not defined PY (
  echo Python was not found. Install it from https://www.python.org and try again.
  pause
  exit /b 1
)
%PY% -u serve.py 8422 --phone
pause
