@echo off
title Move my keys to Bitwarden
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0move-keys.ps1"
echo.
pause
