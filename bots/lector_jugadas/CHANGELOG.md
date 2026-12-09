# Cambios — Lector de jugadas (HQ)

Formato: versión · fecha · dev. Lo más nuevo arriba. Cada entrada dice **qué cambió** y **cómo se probó**.

## 0.1.1 · 2026-12-08 · Rafa
- Si una pestaña del Chrome del lector se congela (pasó con WhatsApp y DeepSeek al vincularlos), el lector la cierra y la abre otra vez, como ASIGNADORbot. Antes no podía conectarse.
- Sin sesión de DeepSeek no mira WhatsApp: así ninguna captura se marca como vista sin haberse leído.
- Probado: tests, y en el PC de Rafa reponiendo las pestañas colgadas (la conexión pasó de no responder a 0,1 s).

## 0.1.0 · 2026-12-08 · Rafa
- Bot nuevo e independiente: lee la captura de la jugada del grupo de WhatsApp (solo lee), la pasa por DeepSeek web con el prompt de Rafa y se queda con la captura y el 1.er mensaje.
- Verificación: 2 lecturas que tienen que coincidir (hasta 3) + partido comprobado en ESPN / TheSportsDB. Si no cuadra → «dudosa».
- Sube a HQ (Supabase, tabla `jugadas_hq` + carpeta `capturas-jugadas`) y, al acabar el partido, pone marcador y ganada / perdida / nula.
- Chrome propio (perfil `datos/perfil_chrome`, puerto 9341); se niega a usar los puertos de ASIGNADORbot.
- Probado: tests de `comprobar.py` (lecturas, ESPN simulado, decidir) y de las reglas (puertos prohibidos, sin claves en el repo).
