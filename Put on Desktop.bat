@echo off
rem Puts a Flight Sim Radar shortcut on the desktop.
set "HERE=%~dp0"
if not exist "%HERE%Flight Sim Radar.exe" (
  echo Unzip the whole folder first, then run this again.
  pause
  exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "$s = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Flight Sim Radar.lnk')); $s.TargetPath = $env:HERE + 'Flight Sim Radar.exe'; $s.WorkingDirectory = $env:HERE; $s.Save()"
if errorlevel 1 (echo That didn't work.) else (echo Done. Flight Sim Radar is on the desktop.)
pause
