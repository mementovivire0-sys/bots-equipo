# Prepara tu PC para trabajar en el repo (correr una vez después de clonar).
#   powershell -ExecutionPolicy Bypass -File herramientas\instalar_dev.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
git config core.hooksPath .githooks
git config pull.rebase true
py -3.12 -m pip install --upgrade pytest
Get-ChildItem -Recurse -Filter requirements.txt | ForEach-Object { py -3.12 -m pip install -r $_.FullName }
py -3.12 herramientas\verificar.py
Write-Host "`nListo. Ganchos activos: no se puede hacer commit en main y se verifica antes de cada commit/push." -ForegroundColor Green
