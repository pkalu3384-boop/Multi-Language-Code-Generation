@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto deps
echo Preparing Parseform for the first launch...
where py >nul 2>nul
if errorlevel 1 (
  python -m venv .venv
) else (
  py -0p 2>nul | "%SystemRoot%\System32\findstr.exe" /L /C:"3.12" >nul
  if errorlevel 1 (
    py -3 -m venv .venv
  ) else (
    py -3.12 -m venv .venv
  )
)
if errorlevel 1 goto failed
:deps
".venv\Scripts\python.exe" -c "import flask, py_mini_racer, waitress" >nul 2>nul
if not errorlevel 1 goto run
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto failed
:run
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto failed
exit /b 0
:failed
echo Could not start. Check the error above and your internet connection for the first install.
echo If Python is missing, install 64-bit Python 3.12 from https://www.python.org/downloads/windows/
echo Enable the Python launcher or add Python to PATH. Then rerun Start-Parseform.bat.
pause
exit /b 1
