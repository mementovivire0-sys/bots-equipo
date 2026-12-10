---
tipo: modulo
modulo: dashboard
version: 0.17.0
actualizado: 2026-12-09
---
# Espejo en vivo (Flashscore + WhoScored → HQ)

Datos de partido de **Flashscore** y **WhoScored** dentro de HQ y para los bots, en vivo. Pedido de Rafa (2026-12-09).

## Cómo funciona
1. Extensión de Chrome **HQ Espejo** (`dashboard/extension_espejo`), instalada con «Cargar descomprimida».
2. Un humano abre el partido en su Chrome. La extensión lee lo que ya está en pantalla (no hace peticiones propias a
   esas webs) y lo sube a Supabase con `espejo_subir(llave, partido)`.
3. HQ lo muestra en `/analitica/espejo` (Realtime). Los bots leen la tabla `espejo_partidos` con su service_role.

## Por qué así (decisión de Rafa, aviso A004)
- WhoScored corta a cualquier programa con la verificación de Cloudflare y Flashscore solo sirve sus datos a su
  propia app. Saltarse eso no se hace. Un humano que abre la página sí entra: la extensión solo copia lo que él ve.
- Alternativa de pago estable sin PC encendida: API-Football (Pro 19 USD/mes). Queda como plan B.

## Qué trae `datos` (jsonb, se fusiona clave a clave)
- Flashscore: `incidentes`, `periodos`, `estadisticas` (grupos → filas local/visitante), `estadisticas_resumen`,
  `alineaciones` (formación, titulares con nota, suplentes, bajas, entrenadores), `jugadores` (tabla con Rating, xG,
  pases…), `h2h`, `info` (árbitro, estadio), `escudos`.
- WhoScored: `whoscored` (equipos con nota media, formación, estadísticas sumadas por minuto, jugadores con nota y MVP,
  eventos) o `diagnostico` si la página no trajo el Match Centre.

## Pedidos del Analista (dashboard 0.18.0 · Analista 1.6.0)
- El Analista (`bots/analista_apuestas/espejo.py`) pide cada partido de fútbol en `espejo_pedidos`; la extensión lo busca en una pestaña de fondo (`buscador_flashscore.js`) y lo lee; el bot lo recibe resumido en `contexto.flashscore_por_seleccion` (bajas, forma, tabla, H2H, previa, alineaciones, stats en vivo).
- Necesita el Chrome de Rafa abierto con la extensión. Si no, el bot espera 90 s y sigue sin Flashscore.

## Límites conocidos
- Necesita el PC con Chrome encendido y la pestaña del partido abierta.
- Si las webs cambian su página, hay que ajustar el lector (aviso naranja en la página / «no encontré los datos»).
- El lector de WhoScored se escribió con la forma conocida del `matchCentreData`; falta verlo con un partido real.

## Pendiente
- Integrarlo en el Analista de apuestas (leer `espejo_partidos` para validar picks en vivo).

Ver [[Dashboard]] · [[Lector de jugadas]] · [[Analista de apuestas]].
