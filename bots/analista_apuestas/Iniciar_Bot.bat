@echo off
if not exist "%~dp0config.json" copy "%~dp0config.example.json" "%~dp0config.json" >nul
setlocal enabledelayedexpansion
reg add "HKCU\Console" /v QuickEdit /t REG_DWORD /d 0 /f >nul 2>&1
cd /d "%~dp0"
title Analista de apuestas (no cerrar)
color 0E
if not exist instalado.txt (
    call Instalar.bat
    exit /b 0
)
set "PY="
if exist python_cmd.txt set /p PY=<python_cmd.txt
if not defined PY set "PY=py -3.12"
:bucle
echo.
echo [%date% %time%] Iniciando analista de apuestas...
%PY% bot.py
echo.
echo El bot se detuvo. Lo vuelvo a abrir en 20 segundos... (cierra esta ventana para apagarlo)
timeout /t 20 /nobreak >nul
goto bucle
