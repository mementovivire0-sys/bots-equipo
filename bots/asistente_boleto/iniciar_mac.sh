#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
  echo "Creando entorno virtual e instalando Playwright..."
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip -q
  .venv/bin/pip install -r requirements.txt
  .venv/bin/playwright install chromium
fi

echo "Iniciando Asistente de Boleto · KingDeportes..."
exec .venv/bin/python -u asistente.py
