@echo off
setlocal DisableDelayedExpansion
rem Install only for the current Windows account. No admin privileges or downloads.
set "PF_SOURCE=%~dp0"
if not exist "%PF_SOURCE%Parseform.html" goto missing
if not exist "%PF_SOURCE%Parseform.ico" goto missing
echo Creating your Parseform desktop shortcut...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$desktop = [Environment]::GetFolderPath('DesktopDirectory');" ^
  "$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Parseform\Desktop';" ^
  "$page = Join-Path $root 'Parseform.html';" ^
  "$icon = Join-Path $root 'Parseform.ico';" ^
  "$link = Join-Path $desktop 'Parseform.lnk';" ^
  "$description = 'Parseform - Offline code workspace';" ^
  "$shell = New-Object -ComObject WScript.Shell;" ^
  "$shortcut = $shell.CreateShortcut($link);" ^
  "if ((Test-Path -LiteralPath $link) -and $shortcut.Description -ne $description) { throw 'A different shortcut named Parseform already exists on your desktop. Rename it before installing.' };" ^
  "$marker = Join-Path $root 'parseform-installed.txt';" ^
  "if ((Test-Path -LiteralPath $root) -and !(Test-Path -LiteralPath $marker) -and ((Test-Path -LiteralPath $page) -or (Test-Path -LiteralPath $icon))) { throw 'The target folder already has files. Installation stopped to protect them.' };" ^
  "[IO.Directory]::CreateDirectory($root) | Out-Null;" ^
  "[IO.File]::WriteAllText($marker, $description);" ^
  "Copy-Item -LiteralPath (Join-Path $env:PF_SOURCE 'Parseform.html') -Destination $page -Force;" ^
  "Copy-Item -LiteralPath (Join-Path $env:PF_SOURCE 'Parseform.ico') -Destination $icon -Force;" ^
  "$browser = $null;" ^
  "foreach ($base in @([Environment]::GetFolderPath('ProgramFilesX86'), [Environment]::GetFolderPath('ProgramFiles'), $env:LOCALAPPDATA)) {" ^
  "  if (!$base) { continue };" ^
  "  foreach ($file in @('Microsoft\Edge\Application\msedge.exe', 'Google\Chrome\Application\chrome.exe')) {" ^
  "    $candidate = Join-Path $base $file;" ^
  "    if (Test-Path -LiteralPath $candidate -PathType Leaf) { $browser = $candidate; break }" ^
  "  }; if ($browser) { break }" ^
  "};" ^
  "if ($browser) { $shortcut.TargetPath = $browser; $shortcut.Arguments = '--app=' + ([Uri]$page).AbsoluteUri }" ^
  "else { $shortcut.TargetPath = $page; $shortcut.Arguments = '' };" ^
  "$shortcut.WorkingDirectory = $root; $shortcut.IconLocation = $icon + ',0';" ^
  "$shortcut.Description = $description; $shortcut.Save();" ^
  "if (!(Test-Path -LiteralPath $link)) { throw 'Windows could not save the desktop shortcut.' };" ^
  "Start-Process -FilePath $link;"
if errorlevel 1 goto failed
exit /b 0
:missing
echo Extract all three files into the same folder before running this installer.
:failed
echo You can also open Parseform.html directly in your browser.
pause
exit /b 1
