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
- **A009 — Flashscore vía HQ Espejo.** `espejo.py` solo lee/escribe `espejo_partidos` y `espejo_pedidos` en Supabase; los datos los trae la extensión de Chrome de Rafa (dashboard/extension_espejo). Nunca pidas Flashscore directo desde el bot (bloquean bots y Rafa lo decidió así, aviso A004 del dashboard). Si Chrome está cerrado, el análisis sigue sin Flashscore tras `espejo_espera_seg`.
- **A010 — En cada PC el bot corre desde la copia de ejecución `~/HQ_bots/repo`** (actualizador automático, ADR 0005), no desde la carpeta de trabajo. No edites archivos ahí (se guardan en `git stash` y se pisan con `main`); trabaja en tu carpeta y publica con `equipo.py`. `config.json` se sigue editando en tu carpeta: el actualizador lo copia (el más nuevo gana, con respaldo). La tarea `latido_local` y `tocar_latido_local()` dicen «ya arranqué bien»: si las quitas, cada versión nueva parecerá rota y volverá atrás.

- **A011 — El reescaneo periódico debe usar los grupos de HQ.** Los dos caminos que actualizan las fuentes comparten selección y turno. Una lectura fallida de HQ conserva los grupos hasta la siguiente lectura correcta.
