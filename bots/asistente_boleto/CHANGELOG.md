# Cambios — asistente_boleto

## 1.2.0 · 2026-12-10 · Samuel
- **Cobertura 100% real en KingDeportes (Altenar) + Ventana visible en Mac + HUD en vivo (`kingdeportes.py`, `emparejador.py`, `asistente.py`):**
  - Resuelto el fallo raíz de Altenar donde `SearchInput` lateral solo busca ligas/campeonatos y no equipos: añadido **índice JSON en vivo** de respuestas de Altenar + navegación automática por cupones y vistas por deporte (`#/coupon/66/1` partidos de hoy, `#/sport/67` NBA, `#/sport/68` Tenis, `#/sport/75` NFL, `#/sport/76` MLB, `#/live` en vivo).
  - Cambio automático de formato de cuotas a **Decimal (`2.00`)** al iniciar + soporte bilingüe (español/inglés) y normalización exacta de guiones (`FC Ararat-Armenia` ↔ `FC Ararat Armenia`).
  - **Despliegue real de líneas alternativas y mercados plegados:** excluye el carrusel `BoostedOddBoxButton`, une `OddLabel` + `OddSpecialValue` (Hándicap), abre mercados plegados y pulsa automáticamente la 2.ª pestaña de `EventDetailsMarketHeaderTabsContainer` para ver todas las líneas en `Total`/`Handicap` sin confundir `Over 1` con `Over 1.5` ni mercados compuestos `&`.
  - **Visibilidad en Mac y seguridad:** activa la ventana real al frente (`osascript` + `bring_to_front`), muestra un **visor flotante HUD (`#hq-asistente-hud`)** e ilumina en verde esmeralda cada paso, reporta progreso `[1/4]`..`[4/4]` a HeadQuarters y avisa claramente si la cuota real bajó respecto a la esperada (aviso `A007`, sin tocar jamás `PlaceBetButton`).
- Probado: `pytest bots/asistente_boleto/tests` (15 tests) y `herramientas/verificar.py`.

## 1.1.3 · 2026-12-10 · Samuel
- **Sesión persistente de KingDeportes (`kingdeportes.py` + `asistente.py`):** guarda y restaura las cookies de KingDeportes/Altenar en `datos/sesion_kingdeportes.json` (convirtiendo cookies de sesión temporal en persistentes de 7 días) y envía un keep-alive silencioso cada 8 minutos para evitar que el casino cierre la sesión por inactividad o al reiniciar el bot.
- **Anti-bloqueos (`kingdeportes.py` + `puente_supabase.py`):** `_pagina_viva()` usa timeout corto de 2.5s (`wait_for_function`), el contexto aplica timeout por defecto de 15s, limpia `SingletonLock` huérfanos si Chrome se cerró de golpe y `liberar_ordenes_atascadas()` destraba automáticamente cualquier orden que quedara en `en_proceso` (aviso `A006`).
- Probado: `pytest bots/asistente_boleto/tests` (13 tests) y `herramientas/verificar.py`.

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
