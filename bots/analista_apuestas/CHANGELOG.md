# Cambios — Analista de apuestas

Formato: versión · fecha · dev. Lo más nuevo arriba. Cada entrada dice **qué cambió** y **cómo se probó**.

## 1.7.1 · 2026-12-14 · Samuel
- El reescaneo de Telegram cada 20 minutos conserva los grupos seleccionados en HeadQuarters. Un fallo temporal de lectura mantiene la última selección aplicada y una selección vacía confirmada sí retira los grupos.
- Probado con reescaneos, cambios de selección y lecturas fallidas simulados.

## 1.7.0 · 2026-12-09 · Rafa
- **Se actualiza solo en cada PC** con el actualizador automático (`herramientas/actualizador.py`, ADR 0005): el bot corre desde la copia de ejecución `~/HQ_bots/repo`, que solo sigue `main` con las pruebas de GitHub en verde.
- `puente_hq.tocar_latido_local()`: cuando el bot ya funciona escribe `HQ_LATIDO_ARCHIVO` cada 20 s (tarea `latido_local` en `bot.py`). Si una versión nueva no late, el actualizador vuelve a la anterior. Abierto a mano no hace nada.
- `puente_hq.leer_ejecucion()`: el latido a HQ lleva `ejecucion` (commit, versión, última aprobada, si se actualiza solo) → HQ → Bots avisa si va atrasado. Si Supabase aún no tiene la columna (`dashboard/supabase/bots_ejecucion.sql`), el latido se reenvía sin ella: nunca se pierde.
- Probado con `tests/test_actualizacion_automatica.py` (5 tests) y `herramientas/tests/test_actualizador.py`.

## 1.6.0 · 2026-12-09 · Rafa
- **Datos de Flashscore en cada análisis de fútbol** (`espejo.py`). Si el partido está fresco en `espejo_partidos` lo usa; si no, deja un pedido en `espejo_pedidos` y espera hasta `espejo_espera_seg` (90 s) a que la extensión HQ Espejo lo lea en el Chrome de Rafa. Sin Chrome, analiza como antes.
- La IA recibe `contexto.flashscore_por_seleccion`: bajas confirmadas, forma, tabla, H2H, previa, alineaciones y, en vivo, marcador/minuto/estadísticas (xG, tiros, córners). Regla nueva en `SISTEMA_ANALIZAR` sobre cómo pesarlos (no toca la matemática protegida A007).
- Config nueva: `usar_flashscore` (true) y `espejo_espera_seg` (90).
- Probado con `tests/test_espejo.py` (7 tests: nombres, resumen, pedido con puente falso).

## 1.5.0 · 2026-12-09 · Samuel
- Descarga y subida automática de la **foto de perfil de cada grupo activo de Telegram** al bucket `avatares-grupos` de Supabase (`puente_hq.py` + `bot.py`), enviando `avatar_url` en `senales_hq` y `bots_estado`.
- Probado con `pytest` y `herramientas/verificar.py`.

## 1.4.1 · 2026-12-09 · Samuel
- Arreglo: `escanear()` en `bot.py` ahora excluye siempre por nombre los canales propios del bot (`📊 Apuestas IA`, `🎯 Analista de Picks IA`, `🧠 Picks Propios IA`) para que nunca vuelva a analizar sus propias publicaciones tras un reinicio en la nube.
- Añadido `link_telegram` en `puente_hq.py` y `bot.py` para abrir el grupo/mensaje exacto en Telegram en 1 clic desde HeadQuarters.
- Probado con `pytest` y `herramientas/verificar.py`.

## 1.4.0 · 2026-12-09 · Samuel
- `resultados.py` y `puente_hq.py` ahora sincronizan automáticamente el resultado final (`ganada` / `perdida` / `nula`) y el marcador en `public.senales_hq` de Supabase para alimentar el **Ranking real de grupos** en HeadQuarters.
- Probado con `pytest` y `herramientas/verificar.py`.

## 1.3.0 · 2026-12-09 · Samuel
- Sincronización en vivo de grupos de Telegram desde **HeadQuarters → Bots**: el bot reporta todos los grupos/canales disponibles (`grupos_disponibles`) y lee cada 30 s los grupos activados o quitados desde HQ (`bots_grupos_config`), repasando automáticamente los mensajes recientes cuando se activa un grupo nuevo.
- Probado con `pytest` y `herramientas/verificar.py`.

## 1.2.0 · 2026-12-09 · Samuel
- `propios.py` ahora también sube cada pick propio publicado a Supabase (`senales_hq`) para que aparezca al instante en **HeadQuarters → Señales**.
- `bot.py` añade soporte de variables `GRUPOS_IDS` (IDs exactos de grupos/canales separados por coma) y `PALABRAS_GRUPOS` para escuchar grupos aunque su nombre no contenga la palabra `"APUESTA"`.
- Probado con `pytest` y `herramientas/verificar.py`.

## 1.1.1 · 2026-12-09 · Samuel
- Soporte para conectar **múltiples cuentas de Telegram a la vez** en HeadQuarters mediante variables de entorno `BOT_ID` y `BOT_NOMBRE` en `puente_hq.py`, deduplicando picks repetidos entre socios por `clave_unica`.
- Probado con `pytest` y `herramientas/verificar.py`.

## 1.1.0 · 2026-12-09 · Samuel
- Añadido puente opcional con **HeadQuarters vía Supabase** (`puente_hq.py`) y soporte para despliegue **24/7 en la nube** (`Dockerfile`, `generar_sesion.py`, `DESPLEGAR_NUBE.md`, variables de entorno y `TELEGRAM_SESSION_STRING`).
- Si no hay claves de Supabase, el bot funciona 100% igual que antes en Windows sin romper ningún candado ni la matemática existente.
- Con Supabase activo: envía latidos cada 30s a `bots_estado`, sube cada pick analizado a `senales_hq` y ejecuta comandos remotos desde HQ (`pausar`, `reanudar`, `tanda_propios`, `repasar`).
- Probado con `pytest` (`tests/test_puente_hq.py` + `tests/test_matematica.py`) y `herramientas/verificar.py`.

## 1.0.0 · 2026-12-07 · rafa
- Entra al repo del equipo el código del zip `analista_apuestas_mejorado` tal cual estaba.
- Sin claves: `config.json` sale del repo; se crea solo desde `config.example.json` al abrir `Iniciar_Bot.bat` / `Editar_Config.bat`.
- Tests iniciales de la matemática (quitar margen, stake Kelly, anclaje, clave de pick).
- Probado: `python herramientas/verificar.py` → TODO OK.
