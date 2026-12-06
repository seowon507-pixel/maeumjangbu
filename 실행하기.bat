@echo off
cd /d "%~dp0"
start "" "http://localhost:5173"
python server.py 5173
pause
