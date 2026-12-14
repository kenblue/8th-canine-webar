@echo off
cd /d "%~dp0"
echo Starting the 8th Wall AR demo on an available localhost port...
python serve_demo.py
echo.
echo The server has stopped.
pause
