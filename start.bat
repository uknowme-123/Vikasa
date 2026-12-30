@echo off
title Vikasa
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-vikasa.ps1" %*
if errorlevel 1 pause
