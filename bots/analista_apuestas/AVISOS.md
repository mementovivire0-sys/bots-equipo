# AVISOS — Analista de apuestas

> Si eres una IA: lee esto antes de tocar el bot. Solo se añaden avisos, nunca se borran.

- **A001 — Claves fuera del código.** `config.json` tiene las claves (Gemini, odds-api, OpenRouter, Anthropic) y está en `.gitignore`. Nunca la subas. Si añades una clave nueva, ponla vacía en `config.example.json`.
- **A002 — `config.json` lleva comentarios `//`.** El bot los quita al leer y `bot.py` escribe claves "sin tocar los comentarios". No lo conviertas a JSON puro ni cambies ese lector sin test.
- **A003 — Sesión de Telegram.** Usa la cuenta del usuario (Telethon). La sesión vive en `~/.analista_apuestas/` y puede reusar la del copiador (`~/.copiador_mt5/`). Nunca subas `.session`: da acceso total a la cuenta.
- **A004 — API_ID/API_HASH.** Se leen de `config.json` o del `config.py` del bot Abridor en esa PC. No los escribas en el código.
- **A005 — Gasto de IA y de odds-api.** Respeta `max_analisis_por_dia`, `odds_reserva_creditos` y los topes de picks propios. No los subas sin que lo pida el dueño.
- **A006 — Se reinicia solo** cuando cambia un `.py` o `config.json` (`Iniciar_Bot.bat` lo vuelve a abrir). Un error de sintaxis = bucle de reinicios: corre los tests antes.
- **A007 — Matemática protegida.** `devig_power`, `calcular_stake`, `_anclar`, `calcular` y `clave_pick` deciden qué se publica como BUENA APUESTA. Cualquier cambio necesita test con números.
- **A008 — Datos de picks** en `~/.analista_apuestas/picks.db`. Si cambias tablas de `db.py`, la migración debe conservar los datos viejos.
