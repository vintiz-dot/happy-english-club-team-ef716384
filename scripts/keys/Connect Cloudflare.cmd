@echo off
title Connect Cloudflare
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0connect-cloudflare.ps1"
echo.
pause
