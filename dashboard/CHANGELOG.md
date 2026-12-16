# Cambios — dashboard

## 0.24.0 · 2026-12-16 · Samuel
- Soporte nativo para Cloudbet en HeadQuarters (`/senales`, `/configuracion`, `bots_hq.js` y `revisarSenal.mjs`): selector de casa con Cloudbet prioritario, ocultación de cuota manual al preparar con API, insignia en vivo del saldo en Cloudbet desde `grupos_escuchando` y preparación automática conservando `confirmarBoletoHecho` manual.
- Probado con `pytest dashboard/tests -v` (42 pruebas en verde), `node --test dashboard/tests/revisarSenal.test.mjs` (14 pruebas en verde) y `npm run build`.

## 0.23.1 · 2026-12-14 · Samuel
- Corrección de cuota fija de KingDeportes.
- Validación de señales sin cuota disponible.
- Pruebas de revisión de señales superadas.

## 0.23.0 · 2026-12-14 · Samuel
- Señales muestra un resumen copiable y valida evento, selección, cuota decimal y monto antes de enviar la orden al asistente. KingDeportes fija la cuota. Si falta en la señal, queda pendiente de verificación. La confirmación sigue siendo manual.
- Pruebas con Node sobre datos faltantes, importes, cuotas y resumen. Comprobación de sintaxis JSX.

## 0.22.0 · 2026-12-10 · Samuel
- **Dopamina visual y Modo Oscuro Nocturno en HeadQuarters (respaldo previo en tag `respaldo-hq-v0.21.0`):**
  - **Modo Oscuro / Claro (`globals.css`, `Marco.jsx`, `preferencias.js`, `configuracion/page.js`, `Icono.jsx`):** nuevo tema nocturno de alto contraste con interruptor rápido sol/luna en el menú lateral y selector en Configuración.
  - **Componentes de dopamina (`components/Dopamina.jsx` + `lib/sonidos.js`):** `<CurvaGanancias />` (curva SVG de beneficio acumulado + `🔥 Racha` + barra de meta de bankroll editable) en Inicio y Finanzas, `<NumeroAnimado />` en KPIs, `<MedidorEV />` + resplandor esmeralda en señales EV+/Súper EV+, `<StepperBoleto />` en vivo de 4 pasos + alerta de bajada de cuota en `/senales`, y `lanzarConfeti()` + `sonidoCelebracion()` al marcar apuesta ganada, confirmar boleto o recibir señal Súper EV+ (`>= +8%`).
  - Acceso directo limpio a **Laboratorio C.R.A.F.T.** desde la cabecera de `/senales`.
- Probado: `next build` (35/35 rutas), `pytest dashboard/tests` (39 passed) y `herramientas/verificar.py`.

## 0.21.0 · 2026-12-10 · Samuel
- **Renovación visual, organizacional y de UX en todo HeadQuarters (Olas 1, 2 y 3 del enjambre; respaldo en tag `respaldo-hq-v0.20.2`):**
  - **Diseño y navegación (`globals.css`, `Marco.jsx`, `ui.jsx`, `Tabla.jsx`, `Icono.jsx`, `navegacion.json`, `page.js`, `login/page.js`):** menú agrupado en *Operación*, *Partidos en vivo* y *Capital y equipo* con iconos propios; corregido desplegable de búsqueda, popovers móviles y backdrop del drawer; títulos `h1` a `20px`, contraste AA y `:focus-visible` global; retirada la píldora falsa de asistente IA sustituida por accesos rápidos reales en Inicio; deep-link desde la campana de alertas a `/senales?id=...`; pulido de `/login` (iconos SVG en sonido, scrim en footer y badges diferenciados).
  - **Señales, KingDeportes y Bots (`senales/page.js`, `bots/page.js`, `bots_hq.js`, `analista-craft/page.js`):** filtrado multiusuario en `ordenes_boleto` (carga y Realtime), confirmación segura que exige guardado en Mis Apuestas y muestra `cuota_encontrada` + EV recalculado, botón Cancelar orden, columna izquierda scrolleable + panel derecho sticky con acción rápida arriba de Razones/Riesgos, buscador + orden por EV + conteos en pestañas/grupos, estado Realtime real + reloj vivo + botón «Ver señal» en alertas EV+; protección contra borrado accidental de `bots_grupos_config` y bloqueo por `bot_id`.
  - **Analítica en vivo (`jugada-del-dia`, `espejo`, `historial`, `PartidoVivo`, `EspejoPartido`, `MiniNavegador`):** eliminado `volver="/analitica"` hacia página demo, eliminada duplicación de eventos/stats en `PartidoVivo`, `MiniNavegador` general plegado por defecto, 4 KPIs + detalle inline + confirmación al descartar + filtros en `Historial`, botón «Conectar extensión» y fix móvil de bajas del visitante en `Espejo`.
  - **Apuestas, Finanzas y Configuración:** `casaPorDefecto` real en `/apuestas`, liquidación inline real en `/apuestas/pendientes`, enlaces limpios en `/apuestas/[id]` y navegación cruzada `/finanzas` ↔ `/configuracion`.
- Probado: `next build` (35/35 rutas), `pytest dashboard/tests` (38 passed) y `herramientas/verificar.py`.

## 0.20.2 · 2026-12-10 · Samuel
- **Reintento rápido en `/senales`:** si una orden en KingDeportes lleva más de 45 segundos en `en_proceso`, el botón vuelve a habilitarse como **Reintentar en KingDeportes** para que nunca quede bloqueado aunque se reinicie el asistente.
- Probado: `next build`, `pytest dashboard/tests` y `herramientas/verificar.py`.

## 0.20.1 · 2026-12-10 · Samuel
- **`/senales` más claro para KingDeportes:** oculta la casilla editable «Tu cuota» cuando la casa seleccionada es KingDeportes (la cuota la fija el casino automáticamente; solo se edita al registrar manualmente en otras casas).
- Al pulsar «Ya la confirmé en KingDeportes», guarda automáticamente la cuota real encontrada por el asistente (`cuota_encontrada`, decimal o americana) en **Mis Apuestas**, y el campo `Monto ($)` ahora permite decimales (`0.10`, etc.).
- Probado: `next build`, `pytest dashboard/tests` y `herramientas/verificar.py`.

## 0.20.0 · 2026-12-09 · Rafa
- **HQ → Bots dice qué versión corre cada bot y si va atrasado.** Cada tarjeta muestra versión + commit, «Al día» / «Atrasado · la última es vX» y si el bot se actualiza solo (actualizador automático, ADR 0005) o a mano. Arriba sale un aviso si algún bot va atrasado.
- La «última versión» solo la cuentan los bots con actualizador (miran `main` con pruebas en verde); un bot abierto a mano puede correr código sin publicar y no sirve de referencia → sin falsos «atrasado».
- Lógica pura en `panel/lib/versiones_bots.js`. SQL nuevo `supabase/bots_ejecucion.sql` (columna `bots_estado.ejecucion`; también al final de `bots_hq.sql`): hay que correrlo una vez en Supabase.
- Probado: `tests/test_versiones_bots.py` (con Node: `tests/pruebas_js/prueba_versiones_bots.mjs`, 20 comprobaciones) y `next build`.

## 0.19.0 · 2026-12-09 · Samuel
- **Preparar boleto en KingDeportes desde `/senales`:** nueva tabla privada `public.ordenes_boleto` (`dashboard/supabase/ordenes_boleto.sql`, RLS por usuario + Realtime) y botón **Preparar en KingDeportes** junto al registro manual.
- Muestra el estado en vivo del asistente local (`pendiente` → `en_proceso` → `listo_para_confirmar`), dejando al humano el clic final de **Realizar apuesta** en KingDeportes y ofreciendo confirmación en 1 clic para guardar la apuesta en **Mis Apuestas**.
- Probado: `next build`, `pytest dashboard/tests` y `herramientas/verificar.py`.

## 0.18.1 · 2026-12-09 · Rafa
- Espejo (extensión 1.1.1): primera prueba real de pedido OK (Lyon vs «Union Saint-Gilloise» → encontró «Lyon – Royale Union SG» en 27 s), pero faltaban bajas, forma, tabla y H2H. Ahora el lector **acumula** lo leído en la página (un envío desde otra subpestaña ya no pisa la previa), espera hasta 8 s a que carguen bajas/forma/tabla antes del último envío y da 15 s al H2H.

## 0.18.0 · 2026-12-09 · Rafa
- **Espejo para el Analista.** Nueva tabla `espejo_pedidos` (`supabase/espejo_pedidos.sql`, correr después de `espejo_hq.sql`): el Analista pide un partido y la extensión lo toma con su llave (`espejo_tomar_pedido` / `espejo_cerrar_pedido`, security definer, `for update skip locked`).
- Extensión 1.1.0: `buscador_flashscore.js` busca el partido en la lista del día (pasa de día, abre ligas plegadas, compara nombres con iniciales: «Union SG» = «Union Saint-Gilloise») en una pestaña de fondo que abre y cierra `fondo.js`. Interruptor nuevo en la ventanita. El lector ahora lee la **previa**: texto de Flashscore, bajas («Will not play»), forma, puesto en la tabla.
- HQ: la ficha del Espejo muestra forma, bajas, tabla y la previa.
- Probado: `pruebas/prueba_node.js` (11 casos nuevos), `pytest dashboard/tests` (2 tests nuevos de seguridad), `next build`; selectores revisados en Flashscore real (Lyon–Royale Union SG).

## 0.17.2 · 2026-12-09 · Rafa
- Espejo: la asistencia salía «((Zegarra M.))» porque Flashscore ya trae los paréntesis. Se quitan al leer (extensión 1.0.2) y al pintar (para lo ya guardado).
- Probado en vivo de punta a punta con Perú–Panamá (Chrome de Rafa → Supabase → HQ): marcador, minuto, goles, cambios, xG, estadio y árbitro.

## 0.17.1 · 2026-12-09 · Rafa
- Espejo: en vivo Flashscore pone el reloj («6:53») y el estado junto («1st Half6:53»). Ahora el estado sale de `.fixedHeaderDuel__detailStatus` y el minuto se pasa a minuto de fútbol (`minutoDe`: «6:53» → «7'», «45+1:23» → «45+2'»), así se manda una vez por minuto y no cada segundo. Extensión 1.0.1.
- Probado sobre Atl. Nacional–Once Caldas en vivo y con `pruebas/prueba_node.js` (5 casos nuevos).

## 0.17.0 · 2026-12-09 · Rafa
- **Espejo en vivo de Flashscore y WhoScored** (pedido de Rafa): extensión de Chrome **HQ Espejo** (`dashboard/extension_espejo`, logo HQ con punto rojo).
  Rafa abre el partido en su Chrome; la extensión lee lo que ya está en pantalla y lo sube a Supabase (`espejo_partidos`) con una llave que se crea en HQ.
  - Flashscore: marcador, minuto, fase, incidentes con comentario, estadísticas completas (xG, 45 filas por grupos), alineaciones con formación y notas, estadísticas por jugador, H2H e info del partido. Si la pestaña está en segundo plano recorre sola Estadísticas → Alineaciones → Jugadores (y H2H una vez).
  - WhoScored: lee el `matchCentreData` de la página (notas por minuto, eventos, formaciones, estadísticas por equipo, mejor del partido); si no lo encuentra, manda un diagnóstico de la estructura.
- **Nueva página `/analitica/espejo`** (menú «Espejo en vivo»): tarjetas en vivo por Realtime, ficha con 6 pestañas (Resumen, Estadísticas, Alineaciones, Jugadores, H2H, WhoScored) y «Generar código» para conectar la extensión.
- `dashboard/supabase/espejo_hq.sql`: tablas `espejo_partidos` y `espejo_llaves` con RLS, funciones `espejo_crear_llave`, `espejo_subir` (fusiona `datos`) y `espejo_probar` blindadas (`search_path = ''`), Realtime.
- Aviso **A004** (excepción a A002 decidida por Rafa). Tests: `dashboard/tests/test_espejo.py` (permisos mínimos, sin peticiones propias a esas webs, SQL seguro) y `extension_espejo/pruebas/prueba_node.js`. Lector de Flashscore probado sobre un partido real (Betis–Como).

## 0.16.0 · 2026-12-09 · Samuel
- **Fotos reales de perfil de cada grupo de Telegram** en `/senales`, Ranking de grupos y `/bots` (`components/AvatarGrupo.jsx` + `public/avatares/` + bucket público `avatares-grupos` y columna `avatar_url` en `senales_hq`).
- Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.15.0 · 2026-12-09 · Samuel
- **Pulido estilo Shopify 2026 en todo HeadQuarters:**
  - **Sidebar rail colapsado (64px) con animación suave:** al contraer el menú quedan visibles solo los iconos y al pulsar el logo HQ vuelve a expandirse con desplazamiento suave (`Marco.jsx` + `globals.css`).
  - **Panel de Alertas estilo Shopify:** panel lateral completo con filtro *Ver solo las no leídas / Ver todas*, botón *✓ Marcar todas como leídas*, punto azul de no leída y contador rojo numérico en la campana.
  - **`/senales` mejorado:** enlace directo **Abrir en Telegram ↗** resuelto automáticamente incluso para señales anteriores (cruzando `grupos_disponibles`), filtro de grupos rediseñado en chips limpios, ocultado automático de partidos ya finalizados en `Activas`, efecto hover destacado en cada fila de **Análisis del bot** (`Datos`, `Razones`, `Riesgos`) y **KingDeportes** como casa por defecto con acceso rápido.
  - **`/leaderboard` rediseñado:** podio visual centrado con medallas (`🥇`, `🥈`, `🥉`) y tabla ordenada con hover.
  - Renombrado menú y pantalla a **Apuestas** / **Mis Apuestas**.
- Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.14.0 · 2026-12-09 · Samuel
- Pulido completo de UX y navegación en HeadQuarters:
  - **Barra lateral colapsable real** en desktop (`Marco.jsx` + `.marco.colapsado` en `globals.css`) con botón flotante para volver a desplegarla.
  - **Eliminado selector `Mi cuenta | Todo el equipo`** y creada sección real **`Leaderboard`** (`/leaderboard`) con clasificación de todos los socios en Supabase.
  - **Nueva sección `Configuración`** (`/configuracion`) al estilo Shopify al pie del menú para gestionar alertas sonoras EV+, casa por defecto, fracción Kelly, caducadas y grupos ocultos (`lib/preferencias.js`).
  - **`/senales` mejorado:** logo propio de HeadQuarters para Picks Propios IA, botón **Abrir en Telegram ↗** (`link_telegram`), filtro por grupo, efecto hover destacado en filas/tablas y **Ranking de grupos** rediseñado en tarjetas claras y comprensibles.
  - **`/bots` mejorado:** botón **Ocultar** para esconder grupos irrelevantes y filtrado automático de canales propios del bot.
- Actualizado `dashboard/tests/test_panel.py`. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.13.0 · 2026-12-09 · Samuel
- **Señales Pro en tiempo real (`/senales`) y campana real (`Marco.jsx`):**
  - Activado **Supabase Realtime** en `public.senales_hq`: los picks nuevos y resultados aparecen en **0 segundos** sin recargar, con alerta sonora opcional (`sonidoExito`) y notificaciones reales en la campana del menú cuando llega una señal **`BUENA` (EV+)**.
  - Pestaña separada para **`Caducadas`** (ocultas por defecto en `Activas`), calculadora de cuota en vivo (ideal para señales `REVISAR` sin cuota) y monto/cuota editables antes de pulsar **Entrar en mi sesión**.
  - Nueva vista **Ranking real de grupos de Telegram** con total de picks, buenas EV+, ganadas/perdidas, % acierto y ROI real (1u plana).
- Actualizado `dashboard/tests/test_panel.py`. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.12.0 · 2026-12-09 · Samuel
- Gestión visual de **grupos y canales de Telegram en 1 clic** directamente desde **HeadQuarters → Bots** (`/bots`):
  - Nueva tabla `public.bots_grupos_config` + columna `grupos_disponibles` en `bots_estado` (`dashboard/supabase/bots_hq.sql` + migración aplicada en Supabase).
  - Buscador de todos los grupos/canales de tu Telegram con botón **Activar / Quitar** en 1 clic y caja rápida para pegar un enlace de Telegram Web (`https://web.telegram.org/a/#-100...`).
  - Los cambios se sincronizan en vivo con el bot en ≤30 s sin tocar comandos ni terminal.
- Actualizado `dashboard/tests/test_panel.py`. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.11.0 · 2026-12-09 · Samuel
- Limpieza completa de datos falsos de ejemplo (`demo.js`) en todo HeadQuarters para mostrar **solo datos reales de Supabase**:
  - Menú lateral reducido únicamente a secciones reales y operativas: **Inicio**, **Apuestas y operaciones** (+ Pendientes), **Bots**, **Señales**, **Finanzas**, **Jugada del día** e **Historial de jugadas** (ocultadas temporalmente las secciones de relleno y la maqueta C.R.A.F.T.).
  - **Inicio**, **Bots**, **Señales**, **Finanzas** y **Marco** (avisos) ya no importan nada de `demo.js`: muestran estados vacíos limpios hasta que el bot real envíe latidos y picks.
  - `/bots` ahora soporta múltiples instancias de Telegram simultáneas (ej. Samuel, Italo y Rafa a la vez).
- Actualizado `dashboard/tests/test_panel.py` verificando cero imports de `demo.js` en las pantallas principales. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.10.0 · 2026-12-09 · Samuel
- Conectado **HeadQuarters** en tiempo real con `bots/analista_apuestas/` vía Supabase (Opción B · 24/7 en la nube):
  - Nuevo esquema `dashboard/supabase/bots_hq.sql` (y migración aplicada en Supabase `HeadQuarters`): tablas `bots_estado`, `senales_hq` y `bots_comandos` con Row Level Security.
  - `/bots` ahora muestra el estado real y latido en vivo del Analista de apuestas, conteo diario, grupos escuchando y botones reales de **Pausar / Reanudar**, **Lanzar Picks Propios** y **Repasar últimas 6h**.
  - `/senales` ahora lee los picks reales de `senales_hq` en vivo y permite pulsar **Entrar en mi sesión** con stake calculado sobre el bankroll personal del usuario activo.
- Añadido test `test_puente_bots_supabase_en_hq` en `dashboard/tests/test_panel.py`. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.9.0 · 2026-12-08 · Samuel
- Nueva maqueta funcional **Analista Cuantitativo C.R.A.F.T.** (`/senales/analista-craft`, bajo Señales en el menú) para validar con el equipo sin tocar `bots/analista_apuestas/`:
  - Motor cuantitativo propio (`dashboard/panel/lib/motor_craft.js`): modelo **Poisson con ajuste Dixon-Coles** para marcadores bajos (ideal LaLiga 2), conversión a probabilidad implícita, cálculo de **EV+**, lectura de **movimiento de línea** (apertura vs actual) y **Kelly fraccionado** (`0.25×` / `0.35×` / `0.50×`, de `0.5u` a `3u`).
  - API gratuita de ESPN (`dashboard/panel/app/api/craft/route.js`) para cargar la jornada real de LaLiga 2 y 8 ligas más, junto con una maqueta completa de LaLiga 2 lista para probar cualquier día.
  - Ficha visual de 5 bloques (Resumen estadístico, Tabla Prob. Real vs Implícita con cuotas editables en vivo, Picks recomendados EV+, Stake Kelly adaptado al bankroll personal del usuario y Riesgos) con botón **Entrar en mi sesión** que guarda solo en la cuenta del usuario activo en Supabase (`participaciones`).
- Añadido test `test_analista_craft_maqueta_y_aislamiento` en `dashboard/tests/test_panel.py`. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.8.3 · 2026-12-08 · Samuel
- Ajustado el sonido de entrada a HeadQuarters (`sonidoEntrar` en `dashboard/panel/lib/sonidos.js` y `entrarConZoom` en `dashboard/panel/app/login/page.js`) para que reproduzca **una sola onda oceánica limpia** sin eco final:
  - Eliminados los tonos escalonados posteriores que creaban sensación de segunda onda al cierre.
  - Añadido bloqueo con `useRef` (`saliendoRef`) en `/login` y antirrebote en `sonidoEntrar` para impedir que se dispare dos veces al autenticar.
- Probado con `pytest` y `herramientas/verificar.py` (despliegue automático a Vercel vía GitHub Actions).

## 0.8.2 · 2026-12-08 · Samuel
- Rediseñados los sonidos de `dashboard/panel/lib/sonidos.js` hacia una atmósfera serena y orgánica (paz, océano, espacio):
  - `sonidoEntrar`: brisa oceánica suave con ruido rosa filtrado + colchón armónico abierto grave (`A3 + E4`) que acompaña la curva del zoom sin tonos agudos.
  - `sonidoOnda`: gota profunda en agua calma al lanzar ondas en las partículas.
  - `sonidoPaso` y `sonidoExito`: soplos cálidos y discretos de bajo volumen.
- Probado con `pytest` y `herramientas/verificar.py` (despliegue automático a Vercel vía GitHub Actions).

## 0.8.1 · 2026-12-08 · Samuel
- Añadida **transición cinematográfica de entrada con zoom + desenfoque** (`hqZoomEntrada` en `globals.css` y salida `.saliendo` en `/login`): al entrar a HeadQuarters la tarjeta de login se disuelve hacia afuera mientras el panel hace un push-in suave de ~560ms (respetando `prefers-reduced-motion`).
- Creado motor ligero de **sonidos táctiles suaves estilo Loom de macOS** (`dashboard/panel/lib/sonidos.js`, Web Audio API sin archivos externos): chime ascendente al entrar a HQ, pop cálido al cambiar de paso, confirmación cristalina y sub-pulso al lanzar ondas en las partículas, con botón discreto para silenciar/activar en `/login`.
- Añadido test en `dashboard/tests/test_panel.py`. Probado con `pytest` y `herramientas/verificar.py` (despliegue automático a Vercel vía GitHub Actions).

## 0.8.0 · 2026-12-08 · Rafa
- **Jugada del día**: arriba salen solas las jugadas de hoy del grupo (captura + 1.er mensaje de DeepSeek + tarjeta en vivo). Las «dudosas» avisan para revisarlas.
- **Historial de jugadas** (Analítica): todas las jugadas, % de acierto por mercado, liga y mes (solo verificadas; nulas no cuentan), y botones para dar por buena o descartar una dudosa.
- `dashboard/supabase/jugadas_hq.sql`: tabla `jugadas_hq` + carpeta privada `capturas-jugadas` (RLS: los managers leen y revisan; solo el lector inserta).
- Las escribe el bot nuevo `bots/lector_jugadas` (decisión 0004, aprobada).
- Probado: `next build`, `pytest`, `herramientas/verificar.py`, Chrome headless con perfil temporal (las 2 páginas sin errores) y el cálculo del % con datos de ejemplo.

## 0.7.6 · 2026-12-08 · Samuel
- Partículas v3 en `/login` (`dashboard/panel/components/FondoParticulas.jsx`):
  - Añadido efecto de **domo / lente 3D** siguiendo al cursor con resorte elástico (las partículas se abomban en perspectiva radial conforme el anillo viaja contigo).
  - Mayor aire entre partículas (`paso 54px`), cápsulas más gorditas y limpias (hasta `5.8px` de grosor) y ondas esféricas 3D amplias al hacer clic.
- Probado con `pytest` y `herramientas/verificar.py` (despliegue automático a Vercel vía GitHub Actions).

## 0.7.5 · 2026-12-08 · Samuel
- Mejorado el icono del botón **Entrar con código al correo** en `/login`: reemplazado el icono pequeño de llave por un sobre limpio y nítido (`IconoCorreo`).
- Rediseñado `dashboard/panel/components/FondoParticulas.jsx` (v2) más fiel a Google Antigravity: cápsulas cortas, gorditas y espaciadas con mucho aire visual, foco del anillo siguiendo 100% al cursor con resorte elástico y ondas expansivas amplias que recorren toda la pantalla al hacer clic.
- Probado con `pytest` y `herramientas/verificar.py` (publicación automática en Vercel vía GitHub Actions).

## 0.7.4 · 2026-12-08 · Rafa
- Jugada del día: **mini navegador general siempre visible** (debajo de «Añadir partido», abierto la primera vez), aunque no haya ningún partido añadido. Los de cada partido siguen dentro de su tarjeta.
- Arreglo: si ESPN no respondía un momento, la tarjeta se quedaba 1 hora en «no encuentro el partido». Ahora reintenta en el siguiente refresco (y «no está» se recuerda 10 min, no 1 h).
- Probado: `next build`, `pytest`, `herramientas/verificar.py` y Chrome headless con perfil temporal (página sin partidos: el mini navegador sale y carga YouTube en 16:9).

## 0.7.3 · 2026-12-08 · Samuel
- Rediseño editorial completo de `/privacidad` y `/terminos` inspirado en la Política de Privacidad de Shopify:
  - Barra superior fija con logo **HeadQuarters**, pestañas `Privacidad` / `Términos` y botón `Iniciar sesión`.
  - Cabecera luminosa verde-blanco, tabla de contenidos lateral fija (`sticky`), 3 tarjetas de valores, tablas detalladas de categorías de datos y proveedores (Supabase, Vercel, Brevo, Google OAuth), sección de IA, seguridad, cookies y contacto.
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.7.2 · 2026-12-08 · Samuel
- Creadas páginas públicas de **Política de privacidad** (`/privacidad`) y **Términos de uso** (`/terminos`) con diseño HeadQuarters y acceso abierto sin login en `Marco.jsx`, para habilitar la verificación de marca y publicación en producción de Google OAuth.
- Añadidos enlaces discretos `Privacidad · Términos` en el pie de `/login` y test `test_paginas_legales_publicas`. Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.7.1 · 2026-12-08 · Samuel
- Creada la 3ª plantilla oficial de correo con branding HeadQuarters: `dashboard/supabase/plantillas_correo/restablecer_clave.html` (para **Reset password** en Supabase).
- Rediseñado el flujo de **Crear cuenta** en `/login` en 2 pasos al estilo Shopify: título blanco fuera de la tarjeta, paso de correo + paso con Nombre y Apellidos, contraseña con ojo, barra animada de fuerza (mín. 8 caracteres) y botón píldora.
- Quitado el subrayado de los enlaces azules (`Empezar →`, etc.) dejando solo el efecto negrita + deslizamiento de flecha, y retirado el botón biométrico falso dejando solo los métodos 100% reales (Contraseña, Código al correo y Google OAuth).
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app` (que ahora incluye también la **Jugada del día** v0.7.0 de Rafa).

## 0.7.0 · 2026-12-08 · Rafa
- Nueva página **Jugada del día** (`/analitica/jugada-del-dia`, en el menú bajo Analítica), traída de la central de ASIGNADORbot y adaptada al estilo HQ:
  - Tarjeta del partido con datos de **ESPN (gratis, sin clave)**: liga, estadio, escudos, cuenta atrás «Faltan HH:MM:SS» cada 1 s, marcador en vivo, goles y rojas, «cómo va nuestra jugada» y refresco cada 30 s.
  - **📊 Estadísticas del partido** (abierta, debajo del mini navegador): Resumen / Estadísticas / Alineaciones / Previa, del mismo `summary` de ESPN.
  - Botones **🔎 Flashscore / 🔎 WhoScored** (búsqueda de Google `site:`; no se entra ni se raspa esas webs).
  - **🌐 Mini navegador** por partido (← → ⟳ 🏠 📌, Ir, Abrir aparte, ⛶, iframe 16:9, YouTube → embed) y web fija con `{local}` `{visitante}`…; sin protección por defecto con botón 🔒. Lo navegado se queda solo en el navegador.
- Nuevos `app/api/partido/route.js`, `lib/partido_espn.js`, `lib/mercados.js`, `components/PartidoVivo.jsx`, `FichaPartido.jsx`, `MiniNavegador.jsx`; CSS al final de `globals.css`. No se tocó nada de lo que ya había.
- Probado: `next build`, `pytest` (7 tests nuevos en `dashboard/tests/test_jugada_del_dia.py`), `herramientas/verificar.py` y Chrome headless con perfil temporal (3 partidos reales de ESPN, YouTube en 16:9, consola sin errores).

## 0.6.0 · 2026-12-08 · Samuel
- Flujo completo de inicio de sesión en `/login` calcado de Shopify:
  - **Paso 1 (Correo):** campo único de correo + botón `Continuar con correo electrónico` (con etiqueta `Último uso`), botón `Iniciar sesión con llave de acceso / biométrico` (Face ID / Touch ID vía WebAuthn), botón **Google** (`signInWithOAuth`), botón **Código al correo (OTP)** y enlace `¿Primera vez en HeadQuarters? Empezar →`.
  - **Paso 2 (Contraseña):** caja gris con correo seleccionado + `Cambiar correo electrónico`, campo de contraseña con **botón ojo para ver/ocultar** y enlace `¿Olvidaste tu contraseña?`.
  - **Recuperación completa:** pantalla `¿Olvidaste tu contraseña?` conectada a `resetPasswordForEmail`, pantalla `Recuperar cuenta` para equipo privado y pantalla `Nueva contraseña` (`updateUser`).
  - **Efecto en enlaces azules:** transición a azul intenso con efecto negrita + deslizamiento suave de flecha `→` al pasar el cursor.
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.5.10 · 2026-12-08 · Samuel
- Generado `dashboard/panel/public/logo-hq.png` (256×256px) desde el logo oficial "Tres Espadas al Alza" para compatibilidad total con Gmail, Apple Mail y Outlook (que bloquean SVG en correos).
- Rediseñadas las plantillas HTML oficiales de correo de HeadQuarters (`codigo_acceso.html` y `confirmar_cuenta.html`) en español con cabecera verde esmeralda degradada, logo oficial HQ, caja destacada para el código OTP de 6 dígitos (`{{ .Token }}`), botón píldora oscuro con acento verde y pie verde oscuro.
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.5.9 · 2026-12-08 · Samuel
- Aplicado el logo oficial de **HeadQuarters (HQ)** **"Tres Espadas al Alza"** (los 3 socios unidos + tendencia alcista) en toda la plataforma:
  - Favicon oficial actualizado (`dashboard/panel/app/icon.svg`).
  - Nuevo componente reutilizable `dashboard/panel/components/LogoHQ.jsx` integrado en `/login` y en el menú lateral (`Marco.jsx`).
  - Actualizadas las plantillas HTML de correo (`confirmar_cuenta.html` y `codigo_acceso.html`) con el nuevo logo oficial.
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.5.8 · 2026-12-08 · Samuel
- Mejora profunda del campo de partículas en `/login` (`dashboard/panel/components/FondoParticulas.jsx`):
  - Reemplazada la rejilla cuadrada por una distribución polar orgánica en anillos con ángulo áureo + capa de polvo espacial con paralaje 3D sutil.
  - Añadida física real de resorte-amortiguador por partícula (`vx, vy`), estela magnética con la velocidad del cursor, membrana orgánica con armónicos suaves y ondas expansivas al hacer clic en el fondo.
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.5.7 · 2026-12-08 · Samuel
- Añadido **favicon oficial de HeadQuarters (HQ)** (`dashboard/panel/app/icon.svg`, icono esmeralda con rayo blanco) para las pestañas y marcadores del navegador.
- Añadido fondo interactivo de campo de partículas radiales (`dashboard/panel/components/FondoParticulas.jsx`) en `/login`: cápsulas orientadas en anillo que siguen suavemente el cursor del ratón con degradado esmeralda/cian/azul/violeta y respetan `prefers-reduced-motion`.
- Añadido test `test_favicon_y_fondo_interactivo_login` en `dashboard/tests/test_panel.py`. Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.5.6 · 2026-12-08 · Samuel
- Rediseñada por completo la pantalla de inicio de sesión (`/login`) inspirada en Shopify:
  - Fondo oscuro con resplandor radial esmeralda sutil, logo **HeadQuarters** flotando arriba a la izquierda y pie discreto abajo.
  - Tarjeta blanca limpia con más aire (`36px` de padding), título directo, inputs con foco azul limpio, botón principal oscuro con profundidad, separador `o` + botón secundario `Entrar con código al correo` (etiqueta `Sin contraseña`) y enlace `¿Nuevo en HeadQuarters? Crear cuenta →`.
- Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en `https://headquarters-hq.vercel.app`.

## 0.5.5 · 2026-12-08 · Samuel
- Nueva URL limpia de producción en Vercel: `https://headquarters-hq.vercel.app`.
- Mejorada la UX de confirmación en `/login`: al crear cuenta se muestra una pantalla dedicada y espaciada ("¡Revisa tu correo!") con el correo resaltado y acciones claras en lugar de un banner apretado sobre el formulario.
- Creadas plantillas HTML oficiales de correo con marca **HeadQuarters (HQ)** en español (`dashboard/supabase/plantillas_correo/confirmar_cuenta.html` y `codigo_acceso.html`) para Supabase Auth.
- Añadido test `test_plantillas_correo_headquarters` en `dashboard/tests/test_panel.py`. Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en Vercel.

## 0.5.4 · 2026-12-08 · Samuel
- Compatibilidad de `/login` con gestores de contraseñas (Proton Pass, 1Password, Bitwarden, navegador):
  - Añadidos `name` y `autoComplete` (`new-password` en Crear cuenta, `current-password` en Contraseña, `email`/`username` y `one-time-code` en OTP) más `key={modo}` en el formulario para que sugieran contraseñas seguras al registrarse.
- Añadido test `test_login_compatible_con_gestores_de_contrasenas` en `dashboard/tests/test_panel.py`. Probado con `pytest`, `herramientas/verificar.py` y despliegue en producción en Vercel.

## 0.5.3 · 2026-12-08 · Samuel
- Desplegado **HeadQuarters (HQ)** a producción en Vercel (`https://headquarters-seven-ebon.vercel.app`) conectado al proyecto `HeadQuarters` de Supabase (`NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- Añadido workflow de despliegue automático `.github/workflows/desplegar_hq.yml`: cuando cualquiera de los 3 publique cambios en `dashboard/panel/` a `main`, GitHub actualiza Vercel automáticamente (requiere guardar `VERCEL_TOKEN` una vez en Secrets del repo).
- Actualizada la guía `dashboard/CONECTAR_SUPABASE_VERCEL.md` y añadido test `test_workflow_despliegue_automatico_hq`. Probado con despliegue real en Vercel (HTTP 200), `pytest` y `herramientas/verificar.py`.

## 0.5.2 · 2026-12-08 · Samuel
- Blindaje de seguridad en Supabase (`dashboard/supabase/schema.sql` y migración aplicada en el proyecto `HeadQuarters`):
  - Fijado `set search_path = ''` en `public.crear_perfil_nuevo_usuario()`.
  - Revocado permiso `EXECUTE` a `public`, `anon` y `authenticated` en las funciones `SECURITY DEFINER` del esquema `public` (`crear_perfil_nuevo_usuario` y `rls_auto_enable`), dejando el asesor de seguridad de Supabase en 0 avisos.
- Añadida comprobación en `dashboard/tests/test_panel.py`. Probado con `pytest`, `herramientas/verificar.py` y el asesor de seguridad de Supabase.

## 0.5.1 · 2026-12-08 · Samuel
- Revisión completa de **HeadQuarters (HQ)** con Supabase antes de subir a Vercel:
  - Auto-creación de perfil (`upsert` en `public.perfiles`) si un socio se registró antes de ejecutar `schema.sql`, evitando errores al guardar entradas o bankroll.
  - Limpieza de espacios (`.trim()`) en correo y código OTP, y `emailRedirectTo` apuntando al dominio real (Vercel) en registro y OTP.
  - Conectadas las páginas `/apuestas/pendientes` y `/apuestas/[id]` (incluidos botones `Marcar ganada` / `Marcar perdida`) a la sesión real de Supabase, más aviso de error en Finanzas al guardar bankroll.
  - Actualizada `dashboard/CONECTAR_SUPABASE_VERCEL.md` con el Paso 4 (configurar Site URL y Redirect URLs de Vercel en Supabase).
- Añadido test `test_paginas_conectadas_a_supabase_y_vercel` en `dashboard/tests/test_panel.py`. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.5.0 · 2026-12-08 · Samuel
- Guardado y lectura reales en **Supabase** (`SesionContext.jsx`, `dashboard/supabase/schema.sql`): registrar entradas personales (monto, cuota, casa, fuente), liquidarlas en 1 clic (`Ganada` / `Perdida`) y editar el bankroll personal en Finanzas.
- En modo demo (sin claves de Supabase todavía), las entradas y el bankroll se guardan en `localStorage` separados por socio.
- Añadido inicio de sesión con **código de verificación al correo (OTP)** en `/login` además de contraseña y creación de cuenta.
- Añadida guía paso a paso `dashboard/CONECTAR_SUPABASE_VERCEL.md` para activar HQ en internet en 5 minutos. Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.4.0 · 2026-12-08 · Samuel
- Nueva pantalla de **Inicio de sesión y registro** (`/login`) conectada a **Supabase Auth** (`@supabase/supabase-js`, `lib/supabase.js`, `.env.local.example`), con modo demo automático para probar las sesiones independientes de Rafa, Italo y Samuel mientras se configura Supabase.
- Nuevo esquema SQL en `dashboard/supabase/schema.sql` (`perfiles` + `participaciones` con Row Level Security) para separar lo compartido del equipo de los montos, ganancias y bankroll personal de cada socio.
- Selector rápido **`Mi cuenta` | `Todo el equipo`** en el sidebar (por defecto en `Mi cuenta`), que actualiza las métricas de Inicio y Apuestas y operaciones con los números propios del socio activo, más botón para cambiar de cuenta / cerrar sesión.
- Añadido test en `dashboard/tests/test_panel.py` (8 tests total). Probado con `next build`, `pytest` y `herramientas/verificar.py`.

## 0.3.1 · 2026-12-08 · Samuel
- Nombre oficial del panel actualizado a **HeadQuarters** (abreviado **HQ**) en el menú lateral, título de la web, Configuración y documentación del cerebro compartido. Probado con `verificar.py` (pytest).

## 0.3.0 · 2026-12-08 · Samuel
- Rediseño visual completo calcado del nuevo admin de Shopify 2026: menú lateral negro puro (`#0b0b0b`) con buscador `⌘K` y cuenta abajo, lienzo principal blanco redondeado, bordes ultrafinos, botones píldora, barra flotante del asistente IA y mucho más aire.
- Inicio rediseñado con tira superior de 4 mini-KPIs con sparklines, saludo + caja del asistente IA centrada y tarjetas limpias.
- Añadidas dos secciones nuevas del menú de Shopify: **Mercados** (`/mercados`: Fútbol, Cripto, Tenis, NBA, Forex) y **Finanzas** (`/finanzas`: saldo consolidado, transacciones y gastos de IA/APIs).
- Actualizado `dashboard/tests/test_panel.py` para cubrir las 13 secciones. Probado con `pytest`, `next build` y `herramientas/verificar.py`.

## 0.2.0 · 2026-12-08 · Samuel
- Primer panel web en Next.js (`dashboard/panel/`) con diseño y estructura estilo admin de Shopify (barra superior, buscador `Ctrl K`, menú lateral y tarjetas/tablas).
- Todas las secciones adaptadas al ecosistema de apuestas y trading con datos de ejemplo: Inicio, Apuestas y operaciones (con detalle, Pendientes y Descartadas), Bots (con detalle, Estrategias y Bankroll), Fuentes (con detalle y Segmentos), Señales (con Plantillas y Archivos), Analítica (con Informes y En vivo), Difusión (con Automatizaciones), Límites, Casas y exchanges, Integraciones y Configuración.
- Eventos de ejemplo (`lib/eventos_demo.json`) alineados con el contrato v1 (`compartido/contratos/evento.schema.json`).
- Pruebas en `dashboard/tests/test_panel.py` (7 tests): menú ↔ páginas, cobertura de las 11 secciones, validación del contrato de eventos, aislamiento respecto a `bots/` y ausencia de secretos. Probado con `pytest` y `next build`.

## 0.1.0 · 2026-12-07 · rafa
- Carpeta creada, esperando el código del dueño.
