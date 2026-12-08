# Actualiza la PC donde CORRE un bot a la última versión de main, de forma segura:
# baja main, corre los tests y, si algo falla, vuelve a la versión anterior.
#   powershell -ExecutionPolicy Bypass -File herramientas\actualizar.ps1
$ErrorActionPreference = "Continue"
Set-Location (Split-Path $PSScriptRoot -Parent)
$antes = (git rev-parse HEAD).Trim()
git fetch origin main
git checkout main
git merge --ff-only origin/main
if ($LASTEXITCODE -ne 0) { Write-Host "No pude actualizar (¿hay cambios locales en la PC del bot?). No toco nada." -ForegroundColor Red; exit 1 }
py -3.12 herramientas\verificar.py --base $antes
if ($LASTEXITCODE -ne 0) {
    Write-Host "Los tests fallan en esta PC: vuelvo a la versión anterior ($antes)." -ForegroundColor Red
    git reset --hard $antes
    exit 1
}
$log = Join-Path $env:USERPROFILE ".bots_equipo\actualizaciones.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
"$(Get-Date -Format s)  $antes -> $((git rev-parse HEAD).Trim())" | Add-Content -Encoding utf8 $log
Write-Host "Actualizado. Los bots se reinician solos al ver los .py nuevos." -ForegroundColor Green
