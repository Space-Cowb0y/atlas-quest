@echo off
cd /d "%~dp0"
python data\sync.py
python data\sync_extras.py
pause
