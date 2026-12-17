#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

_hash_archivo() {
  if command -v shasum >/dev/null 2>&1; then
    shasum "$1" 2>/dev/null | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" 2>/dev/null | awk '{print $1}'
  fi
}

# Auto-actualización segura desde origin/main si estamos en rama main
if [ "${ASISTENTE_YA_ACTUALIZADO:-0}" != "1" ] && command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  RAMA_ACTUAL="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")"
  if [ "$RAMA_ACTUAL" = "main" ]; then
    HASH_ANTES="$(_hash_archivo "iniciar_mac.sh" || true)"
    echo "Buscando actualizaciones en main..."
    if git pull --ff-only origin main; then
      HASH_DESPUES="$(_hash_archivo "iniciar_mac.sh" || true)"
      if [ -n "$HASH_DESPUES" ] && [ "$HASH_ANTES" != "$HASH_DESPUES" ]; then
        echo "Actualizado iniciar_mac.sh; reiniciando arranque..."
        ASISTENTE_YA_ACTUALIZADO=1 exec bash "$0" "$@"
      fi
    else
      echo "Aviso: no se pudo actualizar automáticamente desde main (sigo con la versión local)."
    fi
  fi
fi

REQ_HASH="$(_hash_archivo "requirements.txt" || true)"

if [ ! -d ".venv" ]; then
  echo "Creando entorno virtual e instalando Playwright..."
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip -q
  .venv/bin/pip install -q -r requirements.txt
  .venv/bin/playwright install chromium
  if [ -n "$REQ_HASH" ]; then
    printf '%s\n' "$REQ_HASH" > .venv/.req_hash
  fi
else
  HASH_VENV="$(cat .venv/.req_hash 2>/dev/null || true)"
  if [ -n "$REQ_HASH" ] && [ "$REQ_HASH" != "$HASH_VENV" ]; then
    echo "Actualizando dependencias de Python..."
    .venv/bin/pip install -q -r requirements.txt
    printf '%s\n' "$REQ_HASH" > .venv/.req_hash
  fi
fi

# Ventanita o pregunta automática si hay claves nuevas en config.example.json
.venv/bin/python asistente.py configurar

echo "Iniciando Asistente de Boleto (Cloudbet + KingDeportes)..."
exec .venv/bin/python -u asistente.py
