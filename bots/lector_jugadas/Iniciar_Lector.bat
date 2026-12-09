@echo off
cd /d "%~dp0"
title Lector de jugadas HQ (no cerrar)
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
echo [%date% %time%] Iniciando lector de jugadas...
%PY% lector.py
echo.
echo El lector se detuvo. Lo vuelvo a abrir en 20 segundos... (cierra esta ventana para apagarlo)
timeout /t 20 /nobreak >nul
goto bucle
