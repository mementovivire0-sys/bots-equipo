@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title Instalador - Lector de jugadas HQ
color 0B
echo ============================================================
echo   INSTALADOR DEL LECTOR DE JUGADAS (WhatsApp + DeepSeek -^> HQ)
echo ============================================================
echo.
echo [1/4] Buscando Python...
set "PY="
if not defined PY py -3.12 --version >nul 2>&1 && set "PY=py -3.12"
if not defined PY py -3.13 --version >nul 2>&1 && set "PY=py -3.13"
if not defined PY python --version >nul 2>&1 && set "PY=python"
if not defined PY (
    echo   *** NO ENCONTRE PYTHON. Instala Python 3.12 desde python.org y vuelve a abrir este archivo. ***
    pause
    exit /b 1
)
echo   Python: %PY%
echo %PY%> python_cmd.txt
echo.
echo [2/4] Instalando librerias...
%PY% -m pip install --upgrade -r requirements.txt
if errorlevel 1 (
    echo   *** Fallaron las librerias. ***
    pause
    exit /b 1
)
if not exist config.json copy config.example.json config.json >nul
echo.
echo [3/4] Arranque automatico con Windows...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\Lector de jugadas HQ.lnk'); $s.TargetPath='%~dp0Iniciar_Lector.bat'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Save()"
echo.
echo [4/4] Abriendo el Chrome del lector: escanea el QR de WhatsApp
echo       (WhatsApp del movil ^> Dispositivos vinculados) y entra en DeepSeek.
%PY% lector.py login
echo ok> instalado.txt
echo.
echo Listo. Cuando hayas escaneado el QR y entrado en DeepSeek, abre Iniciar_Lector.bat
pause
