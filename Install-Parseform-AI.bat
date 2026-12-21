@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
if not exist "Start-Parseform.bat" goto extract
if not exist "dist\index.html" goto extract
if not exist "desktop\Parseform.ico" goto extract
set "PF_DIR=%CD%"
echo Creating the Parseform AI shortcut for your Windows account...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$location = [Environment]::GetFolderPath('DesktopDirectory');" ^
  "$path = Join-Path $location 'Parseform AI.lnk';" ^
  "$shell = New-Object -ComObject WScript.Shell;" ^
  "$shortcut = $shell.CreateShortcut($path);" ^
  "$description = 'Parseform - Local Ollama and grammar compiler';" ^
  "if ((Test-Path -LiteralPath $path) -and $shortcut.Description -ne $description) { throw 'Rename the existing Parseform AI shortcut before installing.' };" ^
  "$shortcut.TargetPath = Join-Path $env:PF_DIR 'Start-Parseform.bat';" ^
  "$shortcut.WorkingDirectory = $env:PF_DIR; $shortcut.Arguments = ''; $shortcut.WindowStyle = 7;" ^
  "$shortcut.IconLocation = (Join-Path $env:PF_DIR 'desktop\Parseform.ico') + ',0';" ^
  "$shortcut.Description = $description; $shortcut.Save();"
if errorlevel 1 goto failed
echo Keep this extracted project folder in place. Starting Parseform...
call Start-Parseform.bat
exit /b %errorlevel%
:extract
echo Extract the full ZIP into a permanent folder first.
:failed
pause
exit /b 1
