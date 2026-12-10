# Cambios — asistente_boleto

## 1.0.1 · 2026-12-09 · Samuel
- Arreglo de compatibilidad con **Python 3.9** (macOS): añadido `from __future__ import annotations` en todos los módulos y test que lo garantiza (`A004`).
- Probado: `pytest bots/asistente_boleto/tests` y `herramientas/verificar.py`.

## 1.0.0 · 2026-12-09 · Samuel
- **Primera versión del Asistente de Boleto · KingDeportes** (Playwright en modo Opción A: prepara todo el boleto y deja el botón final **Realizar apuesta** al humano).
- Emparejador puro de partidos y selecciones (`emparejador.py`: 1X2, Over/Under, BTTS, Doble Oportunidad), puente Supabase (`puente_supabase.py`) y controlador Altenar (`kingdeportes.py`) con selectores verificados en `kingdeportes.com/altenar`.
- Script de arranque rápido para Mac (`iniciar_mac.sh`) y suite de pruebas en `tests/test_asistente_boleto.py`.
- Probado: `pytest bots/asistente_boleto/tests` y `herramientas/verificar.py`.
