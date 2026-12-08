# Prepara tu PC para trabajar en el repo (correr una vez después de clonar).
#   powershell -ExecutionPolicy Bypass -File herramientas\instalar_dev.ps1
$ErrorActionPreference = "Continue"
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    Write-Host "Instalando GitHub CLI..." -ForegroundColor Cyan
    winget install -e --id GitHub.cli --silent --accept-package-agreements --accept-source-agreements
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}
gh auth status *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Conectando con GitHub (se abre el navegador)..." -ForegroundColor Cyan
    gh auth login --web --git-protocol https
}
gh auth setup-git

# Identidad de git con el correo privado de GitHub (no expone tu email real)
if (-not (git config user.name)) {
    $login = gh api user --jq .login
    $id = gh api user --jq .id
    git config user.name $login
    git config user.email "$id+$login@users.noreply.github.com"
}
git config core.hooksPath .githooks
git config pull.rebase true

$py = "python"
if (Get-Command py -ErrorAction SilentlyContinue) { $py = "py" }
& $py -m pip install --upgrade pytest
Get-ChildItem -Recurse -Filter requirements.txt | ForEach-Object { & $py -m pip install -r $_.FullName }
& $py herramientas\verificar.py --rapido
Write-Host "`nListo. Tu IA ya puede usar: python herramientas\equipo.py empezar `"tema`"" -ForegroundColor Green
