@echo off
setlocal enabledelayedexpansion
reg add "HKCU\Console" /v QuickEdit /t REG_DWORD /d 0 /f >nul 2>&1
cd /d "%~dp0"
title Instalador - Analista de apuestas
color 0B
echo ============================================================
echo   INSTALADOR DEL ANALISTA DE APUESTAS (Telegram + IA)
echo ============================================================
echo.
echo [1/3] Buscando Python...
set "PY="
if exist "..\copiador_senales_mt5\python_cmd.txt" set /p PY=<"..\copiador_senales_mt5\python_cmd.txt"
if defined PY (%PY% --version >nul 2>&1 || set "PY=")
if not defined PY py -3.12 --version >nul 2>&1 && set "PY=py -3.12"
if not defined PY py -3.13 --version >nul 2>&1 && set "PY=py -3.13"
if not defined PY python --version >nul 2>&1 && set "PY=python"
if not defined PY (
    echo   No hay Python. Instalando Python 3.12 con winget...
    winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
    py -3.12 --version >nul 2>&1 && set "PY=py -3.12"
)
if not defined PY (
    echo   *** NO ENCONTRE PYTHON. Instala Python 3.12 desde python.org y vuelve a abrir este archivo. ***
    pause
    exit /b 1
)
echo   Python: %PY%
echo %PY%> python_cmd.txt
echo.
echo [2/3] Instalando librerias...
%PY% -m pip install --upgrade -r requirements.txt
if errorlevel 1 (
    echo   *** Fallaron las librerias. ***
    pause
    exit /b 1
)
echo.
echo [3/3] Arranque automatico con Windows...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\Analista de apuestas.lnk'); $s.TargetPath='%~dp0Iniciar_Bot.bat'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Save()"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Analista de apuestas.lnk'); $s.TargetPath='%~dp0Iniciar_Bot.bat'; $s.WorkingDirectory='%~dp0'; $s.Save()"
echo instalado> instalado.txt
echo.
echo ============================================================
echo   LISTO. Ahora se abre el bot.
echo ============================================================
start "" "%~dp0Iniciar_Bot.bat"
timeout /t 5 >nul
exit /b 0
