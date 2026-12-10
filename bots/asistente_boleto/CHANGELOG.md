# Cambios — asistente_boleto

## 1.1.2 · 2026-12-10 · Samuel
- **Recuperación automática si se cierra Chrome o la pestaña de KingDeportes (`kingdeportes.py`):** soluciona el error `Page.bring_to_front: Target page, context or browser has been closed` comprobando con `_pagina_viva()` si la pestaña sigue realmente activa; si el usuario cerró la pestaña o la ventana, reabre automáticamente la pestaña o Chrome y continúa preparando el boleto sin fallar (aviso `A005`).
- Probado: `pytest bots/asistente_boleto/tests` (12 tests, incluido `test_recuperacion_pestana_y_navegador_cerrado`) y `herramientas/verificar.py`.

## 1.1.1 · 2026-12-09 · Samuel
- Reporta `ejecucion` (leyendo `HQ_EJECUCION_ARCHIVO`) en cada latido de `puente_supabase.py` para que **HQ → Bots** muestre **«Se actualiza solo»** y la versión/commit exactos.
- Probado: `pytest bots/asistente_boleto/tests` (11 tests) y `herramientas/verificar.py`.

## 1.1.0 · 2026-12-09 · Samuel
- **Emparejador universal de mercados y combinadas (`emparejador.py` + `kingdeportes.py`):**
  - Soporta abreviaturas e iniciales de equipos (ej. «Union Saint-Gilloise» ↔ «Royale Union SG») y **respaldo posicional** dentro de `1X2`, `Draw no bet`, `Double chance` y `BTTS` cuando la casa cambia el nombre del equipo.
  - Nuevos mercados: **Apuesta sin empate (DNB)**, **Doble oportunidad** (`1X`, `X2`, `12`, «X o empate»), **Hándicap / Asian Handicap / Spread**, y **Totales por estadística** (goles, puntos, córners, tarjetas, remates a puerta) con cambio automático de pestaña de mercado en Altenar.
  - Espera real a que carguen los mercados de la ficha del partido (`EventDetailsMarketHeader`) y soporte automático de **Combinadas / Parlays** separadas por ` + `.
- Probado: `pytest bots/asistente_boleto/tests` (11 tests) y `herramientas/verificar.py`.

## 1.0.1 · 2026-12-09 · Samuel
- Arreglo de compatibilidad con **Python 3.9** (macOS): añadido `from __future__ import annotations` en todos los módulos y test que lo garantiza (`A004`).
- Probado: `pytest bots/asistente_boleto/tests` y `herramientas/verificar.py`.

## 1.0.0 · 2026-12-09 · Samuel
- **Primera versión del Asistente de Boleto · KingDeportes** (Playwright en modo Opción A: prepara todo el boleto y deja el botón final **Realizar apuesta** al humano).
- Emparejador puro de partidos y selecciones (`emparejador.py`: 1X2, Over/Under, BTTS, Doble Oportunidad), puente Supabase (`puente_supabase.py`) y controlador Altenar (`kingdeportes.py`) con selectores verificados en `kingdeportes.com/altenar`.
- Script de arranque rápido para Mac (`iniciar_mac.sh`) y suite de pruebas en `tests/test_asistente_boleto.py`.
- Probado: `pytest bots/asistente_boleto/tests` y `herramientas/verificar.py`.
