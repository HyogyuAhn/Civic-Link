@echo off
cd /d "%~dp0"
if not exist ".venv-web\Scripts\python.exe" (
    echo Set up .venv-web with requirements.txt first.
    pause
    exit /b 1
)
".venv-web\Scripts\python.exe" scripts\launch_web.py %*
if errorlevel 1 (
    pause
    exit /b 1
)
