@echo off
title Give the server its key
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server-key.ps1"
echo.
pause
