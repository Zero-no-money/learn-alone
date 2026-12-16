@echo off
cd /d "%~dp0"
echo Dang khoi dong UET CS Study Hub...
python app.py --open
if errorlevel 1 (
  echo.
  echo Khong the khoi dong server. Kiem tra lai Python 3.12 tren PATH.
  pause
)
