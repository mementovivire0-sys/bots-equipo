---
tipo: modulo
carpeta: bots/analista_apuestas
version: 1.0.0
actualizado: 2026-12-07
---
# Analista de apuestas

Bot en Python que usa la **cuenta de usuario** de Telegram (Telethon) para escuchar grupos/canales cuyo nombre contiene "APUESTA". Por cada pick nuevo (texto o captura): la IA lo extrae, compara con cuotas reales, estima la probabilidad y publica un veredicto 🟢/🟡/🔴/🔵 con stake sugerido. También elige picks propios y manda resúmenes (09:00 y 15:00).

## Datos clave
- **Código:** `bots/analista_apuestas/` · entrada `bot.py` · arranque `Iniciar_Bot.bat` (se reinicia solo si se cae o cambia un `.py`).
- **Archivos:** `cuotas.py` (cuotas y quitar margen), `formato.py` (EV, stake, mensajes), `ia.py`/`ia_gemini.py`/`ia_openrouter.py` (proveedores de IA), `propios.py` (picks propios), `resultados.py`, `estadisticas.py` (ESPN), `db.py` (SQLite).
- **Servicios:** Gemini (gratis) o OpenRouter/Anthropic (pago); the-odds-api.com (gratis, créditos por mes); ESPN. Claves en `config.json` (nunca en el repo).
- **Datos:** `~/.analista_apuestas/picks.db`, sesión de Telegram en la misma carpeta.
- **Comandos:** `/top`, `/estado`, `/grupos`, `/pausa`, `/reanuda`.
- **Matemática:** ver [[Value betting]].
- **Actualización automática (v1.7.0):** en cada PC corre desde `~/HQ_bots/repo` y se pone solo al día con `main` (pruebas en verde, prueba previa, vuelta atrás si no late). Ver [[Actualizador automático]].
- **Flashscore (v1.6.0):** `espejo.py` pide cada partido de fútbol al [[Espejo en vivo]] y la IA recibe bajas, forma, tabla, H2H, previa y stats en vivo. Config `usar_flashscore`, `espejo_espera_seg`.

## Fallos conocidos / riesgos
- Lee API_ID/API_HASH del `config.py` de otro bot (Abridor) si no están en su config → dependencia oculta entre carpetas (AVISOS A004). Mejor ponerlos en `config.json`.
- Reusa la sesión de Telegram del copiador MT5 (`~/.copiador_mt5/`) → si ambos corren a la vez con la misma sesión puede haber conflictos (suposición, sin comprobar).

## Pendientes
- Publicar eventos del [[Contrato de eventos]] (pick, resultado, estado, error).
- Más tests: `calcular()` completo con un pick de ejemplo, `db.py` con base temporal.
