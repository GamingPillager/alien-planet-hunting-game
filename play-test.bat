@echo off
cd /d "%~dp0"
echo Starting Xeno-Reserve: Call of the Canopy...
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
call npm.cmd run dev -- --port 3000
pause
