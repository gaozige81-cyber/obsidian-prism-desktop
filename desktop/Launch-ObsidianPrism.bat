@echo off
setlocal
rem Automatically unblock downloaded ZIP files and launch ObsidianPrismGlobal.exe
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0scripts\launch-global-prism.ps1"
