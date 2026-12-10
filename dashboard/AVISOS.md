# AVISOS — dashboard

> Si eres una IA: lee esto antes de tocar el módulo. Solo se añaden avisos.

- **A001 — Habla con los demás solo por el contrato** de `compartido/contratos/evento.schema.json` (usa `compartido/eventos.py`).
- **A002 — Jugada del día: el mini navegador es privado.** Lo navegado vive solo en el `localStorage` del navegador (`miniNavHQ`): nunca se manda al servidor, a Supabase ni a logs. Una IA no lo lee ni para depurar. Sin proxies contra X-Frame-Options/CSP y sin raspar Flashscore/WhoScored (solo búsqueda de Google). Datos solo de ESPN público. Lo cuida `dashboard/tests/test_jugada_del_dia.py`.
- **A003 — Las jugadas del lector (`jugadas_hq`) se leen solo con sesión** y las capturas solo con enlace temporal (carpeta privada). El panel nunca lleva la clave *service_role*: esa vive solo en el PC del lector. Las «dudosas» no cuentan en el % de acierto hasta que un manager las dé por buenas.
- **A004 — Espejo en vivo (excepción a A002, decidida por Rafa el 2026-12-09).** Los datos de Flashscore/WhoScored entran SOLO por la extensión `extension_espejo` en el Chrome de un humano que abrió el partido: lee la página abierta, no hace peticiones propias a esas webs, no toca verificaciones ni captchas, solo entra en flashscore.*/whoscored.com y solo habla con Supabase (`espejo_subir` con llave). El servidor de HQ sigue sin entrar en esas webs. Lo cuida `dashboard/tests/test_espejo.py`.
- **A005 — «Atrasado» en HQ → Bots** se calcula con `panel/lib/versiones_bots.js`: la última versión solo sale de bots con actualizador automático (`ejecucion.modo = "automatico"`), nunca de un bot abierto a mano (puede correr código sin publicar). La columna `bots_estado.ejecucion` es opcional: sin ella los bots siguen latiendo. Lo cuida `tests/test_versiones_bots.py`.
