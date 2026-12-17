# Cambios — asistente_boleto

## 1.6.2 · 2026-12-17 · Samuel
- Instancia única, arranque resiliente sin bucle y soporte de proxy/CDP seguro (`asistente.py`, `cloudbet.py`, `cloudbet_api.py`, `config.example.json`, `AVISOS.md` A012):
  - `bucle_principal()` adquiere candado `datos/asistente.lock` (`fcntl.flock`) para impedir que dos procesos compitan por `perfil_chrome_cloudbet` abriendo y cerrando Chrome en bucle.
  - `abrir_cloudbet()` ya no cierra ni tumba el bot si `page.goto()` falla por red o proxy; deja Chrome abierto con aviso en el HUD.
  - Soporte opcional de `cloudbet_proxy` (`CLOUDBET_PROXY`) en Playwright (`_parsear_proxy_playwright`) y `ClienteCloudbetAPI` sin pedirlo en la ventanita de Mac ni exponer credenciales en logs, y conexión `cdp_url` segura que elige pestaña `cloudbet.com` o abre pestaña nueva sin pisar HeadQuarters.
- Probado con `pytest bots/asistente_boleto/tests -v` (32 pruebas en verde) y `python3 herramientas/verificar.py`.

## 1.6.1 · 2026-12-17 · Samuel
- Arreglo crítico en macOS al arrancar Chrome de Cloudbet (`cloudbet.py`, aviso `A011`): se eliminó `channel="chrome"` (que causaba `Abriendo en una sesión existente del navegador` / `TargetClosedError` al chocar con el Chrome personal sobre `datos/perfil_chrome_cloudbet`), usando siempre Chromium de Playwright como `kingdeportes.py`, con limpieza automática de candados `Singleton*` y procesos colgados del perfil Cloudbet y timeouts defensivos de 15s/25s.
- Probado con `pytest bots/asistente_boleto/tests -v` (31 pruebas en verde, incluyendo `test_cloudbet_nunca_usa_channel_chrome_y_reintenta_candado`) y `python3 herramientas/verificar.py`.

## 1.6.0 · 2026-12-17 · Samuel
- Auto-actualización y ventanita nativa en Mac (`iniciar_mac.sh` + `asistente.py configurar`): al abrir `iniciar_mac.sh` descarga cambios desde `origin/main` (`git pull --ff-only`), re-ejecuta el script si se actualizó, sincroniza dependencias nuevas y detecta claves nuevas o vacías en `config.example.json` (como `cloudbet_api_key`) pidiéndolas con diálogo gráfico en macOS (`osascript`) o entrada segura en Terminal sin borrar ni sobrescribir tu `config.json`.
- Probado con `pytest bots/asistente_boleto/tests -v` (30 pruebas en verde incluyendo `asegurar_config_interactiva` y `bash -n iniciar_mac.sh`) y `python3 herramientas/verificar.py`.

## 1.5.0 · 2026-12-16 · Samuel
- Motor híbrido Cloudbet (API en solo lectura + URL directa en Chrome): `cloudbet_api.py`, `cloudbet.py` (`AsistenteCloudbet`), soporte de mercados EN/ES en `emparejador.py`, enrutamiento dual y reporte de saldo en `asistente.py` + `puente_supabase.py`, perfil separado `perfil_chrome_cloudbet`, aviso `A010` y subcomandos `probar-cloudbet` / `saldo-cloudbet`. Sin clic automático al botón final de apostar.
- Probado con `pytest bots/asistente_boleto/tests -v` (27 pruebas en verde, incluida verificación estática A001/A010 y compatibilidad Python 3.9) y consulta real en solo lectura contra `sports-api.cloudbet.com`.

## 1.4.0 · 2026-12-10 · Samuel
- **Soporte real En Vivo (`/liveEvent/`), selección rápida `1x2` en 1 clic desde `#/live` y `#/coupon/66/1`, y fix anti-toggle de `CUPÓN` plegado (`kingdeportes.py`, `emparejador.py`, `AVISOS.md`):**
  - **Rutas En Vivo (`/liveEvent/<id>`) + sin bucles repetitivos:** `_es_hash_ficha_partido()` acepta ahora tanto `/event/` como `/liveEvent/`, `_extraer_eventos_json()` marca `en_vivo: true` desde `liveEvents`/`isLive` y `_abrir_desde_indice_json()` nunca reintenta el mismo `ev_id` en la misma orden (elimina el bucle de 8 min visto en `FC Ararat-Armenia vs NEC Nijmegen`).
  - **Selección rápida `1x2` directo en lista (la misma lógica humana) + pestaña de deporte en `#/live`:** `_asegurar_deporte_en_live()` elige la pestaña correcta (`LiveSportTab`: Fútbol, Baloncesto, Tenis, etc.) y `elegir_boton_rapido_lista()` + `_seleccion_rapida_en_tarjeta()` seleccionan directo en 1 clic el botón `1`, `empate` o `2` dentro de la fila si la cuota está abierta (si no es `1x2` o está bloqueada, abre la ficha `/liveEvent/` o `/event/`).
  - **Fix anti-toggle cuando `CUPÓN` está plegado:** `JS_CONTAR_SELECCIONES_BOLETO` lee el contador en `BetSlipHeaderContainer` (`CUPÓN · 1`) cuando aún no se monta `BetSlipSelectionBoxContainer`, evitando que un 2.º clic de respaldo desmarque la cuota recién añadida (`A009`).
- Probado: `pytest bots/asistente_boleto/tests -v` (23 tests en verde) y `python3 herramientas/verificar.py`.

## 1.3.0 · 2026-12-10 · Samuel
- **Solución definitiva tras estudio completo de KingDeportes (`kingdeportes.py`, `emparejador.py`, `asistente.py`, `AVISOS.md`):**
  - **Router directo `#/event/<id>` + validación real del marcador (`ScoreboardCompetitorName` y `BreadcrumbsContainer`):** corregida la redirección silenciosa a `#/overview` que causaba `#/sport/<id>/event/<ev_id>` y eliminado el falso positivo al leer el DOM del partido anterior durante la transición (`Lyon vs Union Saint-Gilloise` → `Olympique Lyonnais vs Union Saint-Gilloise`).
  - **Store normalizado de Altenar + búsqueda En Vivo prioritaria + escáner JS rápido:** `_extraer_eventos_json` ahora resuelve `competitorIds` y `champs` sin confundir `"items"`/`"odds"`, la búsqueda prioriza `#/live` después de `#/coupon/66/1` (para partidos ya iniciados como `FC Ararat-Armenia vs NEC Nijmegen` y `Marseille vs Celta Vigo`), expande `"View all events"`/`"Ver todos"` de inmediato y lee todas las tarjetas en un solo `evaluate`.
  - **Emparejador con alias reales, anti-colisión de derbis y español exacto (`es_ES`):** soporte bidireccional (`Lyon` ↔ `Olympique Lyonnais`, `Celta Vigo` ↔ `Celta` / `RC Celta de Vigo`, `Union Saint-Gilloise` ↔ `Royale Union SG`, `Besiktas JK` ↔ `Besiktas`), fronteras de palabra sin falsas subcadenas (`Inter`/`Winterthur`, `Roma`/`Romania`), separación real de derbis (`Manchester United` vs `Manchester City`, `Real` vs `Atletico`), y textos exactos en español (`Total de goles`, `Total Tiros De Esquina`, pestañas `Todas`/`Tiros esquina`, cupón `Individual`/`Múltiple`/`Limpiar todo`, rechazo estricto de `1ª mitad` en partido completo).
  - **Sesión blindada + rayos X + aviso mínimo `$0.50`:** `guardar_sesion()` ya nunca sobrescribe `datos/sesion_kingdeportes.json` autenticado con cookies de invitado, detecta `"Inicia sesión"` en español, soporta cierre limpio ante `SIGTERM` (`actualizador.py`) con keep-alive cada 5 min, avisa cuando el monto es menor a `$0.50` y reporta partido/mercados visibles en errores (`A008`).
- Probado: `pytest bots/asistente_boleto/tests` (20 tests en verde) y `python3 herramientas/verificar.py`.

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
