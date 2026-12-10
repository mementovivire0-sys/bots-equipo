# HQ Espejo en vivo (extensión de Chrome)

Lleva a **HeadQuarters** los datos de los partidos que abres en **Flashscore** o **WhoScored**: marcador, minuto,
goles, tarjetas, cambios, estadísticas (xG incluido), alineaciones con notas, estadísticas por jugador, H2H y, de
WhoScored, notas por minuto, eventos y formaciones. HQ los muestra en **/analitica/espejo** y los bots los leen de la
tabla `espejo_partidos` de Supabase.

## Instalar (una vez, 1 minuto)
1. Chrome → `chrome://extensions` → activa **Modo de desarrollador** (arriba a la derecha).
2. **Cargar descomprimida** → elige esta carpeta (`bots-equipo\dashboard\extension_espejo`).
3. Fija el icono verde de HQ (🧩 → 📌).
4. En HQ → **Espejo en vivo** → **Generar código** → pégalo en la extensión → **Conectar**.

Para actualizarla: baja `main` (o `herramientas/actualizar.ps1`) y pulsa ⟳ en la tarjeta de la extensión.

## Cómo se usa
- Abre el partido en Flashscore (`…/match/…?mid=…`) o en WhoScored (`…/matches/<id>/live/…`). Abajo a la derecha sale
  un aviso verde «🟢 HQ Espejo · enviado N».
- Deja la pestaña abierta mientras quieras el partido en vivo (puede estar en segundo plano).
- **Flashscore:** si la pestaña no la estás mirando, pasa sola por Estadísticas → Alineaciones → Jugadores (y H2H una
  vez) cada 90 s en vivo, para que HQ tenga todo. Se apaga en la ventanita de la extensión.
- **WhoScored:** en vivo, si no la miras, la recarga cada 2 min (como F5). Si WhoScored te pide una verificación, la
  haces tú: la extensión no la toca.

## Qué NO hace (privacidad, aviso A004)
- Solo entra en flashscore.* y whoscored.com; no ve otras webs, ni tu historial, ni tus pestañas.
- No hace peticiones propias a esas webs: lee la página que tú abriste.
- Solo habla con Supabase, con una llave que sirve únicamente para subir partidos (se guarda como hash).

## Archivos
| Archivo | Qué hace |
|---|---|
| `manifest.json` | Permisos mínimos (storage, alarms) y dónde entra |
| `comun.js` | Funciones sin DOM (fases, valores, WhoScored → HQ). Pruebas: `node pruebas/prueba_node.js` |
| `lector_flashscore.js` | Lee la página de partido de Flashscore y recorre sus pestañas |
| `lector_whoscored.js` | Lee el `matchCentreData` de WhoScored; si no lo encuentra, manda un diagnóstico de la estructura |
| `fondo.js` | Sube a Supabase (`espejo_subir`), latido cada 30 s, no deja que Chrome duerma la pestaña |
| `ventana.*` | Conectar con el código de HQ, opciones y últimos envíos |

Si Flashscore o WhoScored cambian su página, se ajusta el lector correspondiente (el aviso de la página se pone
naranja o HQ muestra «no encontré los datos del partido»).
