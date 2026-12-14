@echo off
setlocal
cd /d "%~dp0"
if not exist ".8thwall-server.pid" goto not_running
set /p SERVER_PID=<".8thwall-server.pid"
if not defined SERVER_PID goto not_running
echo Stopping 8th Wall AR demo server, PID %SERVER_PID%...
taskkill /PID %SERVER_PID% /F >nul 2>&1
if errorlevel 1 (
  echo The server process was not running.
) else (
  echo 8th Wall AR demo server stopped.
)
del ".8thwall-server.pid" >nul 2>&1
pause
exit /b

:not_running
echo No 8th Wall AR demo server is running from this folder.
pause
endlocal
