# Log del proyecto

Solo se añade al final. Formato (lo revisa `verificar.py`):
`## [AAAA-MM-DD] <dev> | <módulo> | <cambio|arreglo|decisión|idea|pregunta|reglas|revisión> | <título>`

## [2026-12-07] rafa | todo | reglas | Base del repo creada
- Monorepo con 3 territorios (`bots/analista_apuestas`, `bots/copytrading`, `dashboard`) + `compartido/`.
- Reglas para todas las IAs en `AGENTS.md` (CLAUDE.md, GEMINI.md, .cursorrules y Copilot apuntan ahí).
- `herramientas/verificar.py` + CI: candados, secretos, versión, log y tests. `main` protegido.
- Entra el Analista de apuestas v1.0.0 (sin claves) con 11 tests de su matemática.
- Contrato de eventos v1 en `compartido/` con 17 tests.

## [2026-12-07] rafa | cerebro | reglas | Prompt de arranque para las IAs de cada dev
- Nueva página `cerebro/Arranque para IAs.md`: alta en equipo.md/ideas.md (PR 1) y su parte según territorio (PR 2).

## [2026-12-07] rafa | herramientas | reglas | Turnos automáticos para trabajar los 3 a la vez
- Nuevo `herramientas/equipo.py`: `empezar` (relee lo nuevo y muestra quién trabaja en qué), `estado` y `publicar` (espera turno, relee, prueba y publica solo).
- Territorios en `herramientas/equipo.json`, revisados por el CI. Ya no hace falta aprobación humana: si las pruebas pasan, se publica solo.
- AGENTS.md, CONTRIBUTING.md y el prompt de arranque reescritos para gente que no programa.

## [2026-12-07] rafa | herramientas | reglas | Todos tocan todo, nota de versión con autor y revisión de compilado
- Rafa, Italo y Samuel pueden tocar cualquier carpeta; el orden lo dan el turno de `equipo.py` y la nota de versión.
- `verificar.py` exige que la nota de arriba del CHANGELOG sea `## x.y.z · fecha · quién` y coincida con VERSION, y que todo .py compile.
- `equipo.py publicar` une solo cuando GitHub da verde, aunque el auto-merge esté apagado.

## [2026-12-07] rafa | herramientas | arreglo | equipo.py muestra bien archivos con espacios y acentos
- `estado` partía los nombres con espacios ("Arranque para IAs.md"); ahora lee línea por línea y sin comillas de git.

## [2026-12-08] rafa | herramientas | arreglo | equipo.py funciona en Claude "Remote" y se prohíben los zips
- Sin `gh` (modo Remote) publica sin turno y le dice a la IA cómo crear la publicación; si no puede tomar o soltar el turno, avisa y sigue. Un turno abandonado se libera a los 10 min (antes 20).
- `verificar.py` rechaza zips/rar; el CI escanea secretos en todas las ramas, también en lo subido por la web.
- Motivo: se subió por la web un zip con `config.json` (claves reales) y la publicación de Italo quedó a medias en modo Remote.

## [2026-12-07] italo | cerebro | idea | Alta de Italo
- Italo entra al equipo; empieza por el analista de apuestas (igual que Rafa: coordinarse antes de tocar lo mismo).
- Su idea queda en `cerebro/ideas.md`: sacar apuestas deportivas y un bot que copie señales de trading.

## [2026-12-08] rafa | herramientas | reglas | Repo privado: la protección de main la ponen equipo.py y los ganchos
- El repo pasa a privado (solo Rafa, Italo y Samuel). En cuenta gratis GitHub apaga la protección de `main`.
- `equipo.py publicar` ahora une solo si `verificar` y `secretos` están en verde y la rama está al día con main.
- El gancho `pre-push` bloquea subir directo a `main`. AGENTS.md: nunca unir sin checks verdes.

## [2026-12-08] rafa | herramientas | arreglo | publicar ya no une antes de que terminen las pruebas
- Se quitó `gh pr merge --auto`: en un repo privado sin protección unía al instante (pasó en el PR #6, que igual salió bien).
- El CI da permiso de lectura de PRs a gitleaks (en privado fallaba al leer los commits).

## [2026-12-08] samuel | dashboard | cambio | Primer panel web estilo Shopify con todas las secciones (datos de ejemplo)
- Creada la app Next.js en `dashboard/panel/` con estética Polaris/Shopify (CSS propio, sin librerías pesadas) y las 11 secciones adaptadas a apuestas y trading: Inicio, Apuestas y operaciones, Bots, Fuentes, Señales, Analítica, Difusión, Límites, Casas y exchanges, Integraciones y Configuración.
- Eventos de ejemplo (`eventos_demo.json`) validados contra el contrato v1 (`compartido/contratos/evento.schema.json`).
- Añadidos 7 tests en `dashboard/tests/test_panel.py` (menú ↔ páginas, contrato, aislamiento de bots y cero secretos).
- versión: 0.2.0

## [2026-12-08] samuel | cerebro | idea | Alta de Samuel
- Samuel se da de alta en `cerebro/equipo.md` (empieza por dashboard, usando Antigravity / Gemini).
- Su idea queda en `cerebro/ideas.md`: panel unificado estilo admin de Shopify con todas las secciones adaptadas a apuestas, trading y automatizaciones.

## [2026-12-08] samuel | dashboard | cambio | Rediseño visual Shopify 2026 + secciones Mercados y Finanzas
- Rediseñado `dashboard/panel/` al estilo del nuevo admin de Shopify 2026: sidebar negro puro con buscador `⌘K` y cuenta abajo, lienzo blanco redondeado, botones píldora, barra flotante del asistente IA e Inicio centrado y limpio.
- Añadidas las secciones **Mercados** (`/mercados`) y **Finanzas** (`/finanzas`), completando las 13 secciones del menú.
- versión: 0.3.0

## [2026-12-08] samuel | dashboard | cambio | Nombre oficial del panel: HeadQuarters (HQ)
- El panel pasa a llamarse oficialmente **HeadQuarters** (abreviado **HQ** en el equipo y en el cerebro compartido).
- Actualizados menú lateral, título, Configuración y `cerebro/bots/Dashboard.md`.
- versión: 0.3.1

## [2026-12-08] samuel | dashboard | cambio | Sesiones independientes con login Supabase y vista Mi cuenta vs Todo el equipo
- Añadida pantalla `/login` con correo y contraseña conectada a Supabase Auth (`@supabase/supabase-js` + `.env.local.example` sin claves) y modo demo por socio (Samuel, Rafa, Italo).
- Creado `dashboard/supabase/schema.sql` (`perfiles`, `participaciones` y políticas RLS) para guardar cuánto apuesta y gana cada usuario por separado.
- Selector `Mi cuenta` | `Todo el equipo` en el menú lateral (por defecto `Mi cuenta`) y cierre de sesión.
- versión: 0.4.0

## [2026-12-08] samuel | dashboard | cambio | Guardado real en Supabase (apuestas, resultados, bankroll) y login por código OTP
- `SesionContext.jsx` y `schema.sql` ahora leen y guardan entradas reales por socio (`registrarEntrada`, `marcarResultado`, `actualizarBankroll`) respetando RLS y la vista `Mi cuenta` | `Todo el equipo`.
- `/login` añade inicio de sesión con código de verificación al correo (OTP) además de contraseña y creación de cuenta.
- Creada guía `dashboard/CONECTAR_SUPABASE_VERCEL.md` para activar HQ en Supabase + Vercel en 5 minutos.
- versión: 0.5.0

## [2026-12-08] samuel | dashboard | arreglo | Revisión de HeadQuarters para Supabase + preparación Vercel
- Auto-creación de perfil (`upsert`) en `SesionContext.jsx`, `.trim()` en correo/OTP y `emailRedirectTo` dinámico para el dominio de Vercel.
- Conectadas `/apuestas/pendientes` y `/apuestas/[id]` a los datos reales de `useSesion()` (incluyendo liquidación desde el detalle) y aviso de error al guardar bankroll en Finanzas.
- Añadido Paso 4 en `dashboard/CONECTAR_SUPABASE_VERCEL.md` (configurar URL de Vercel en Supabase Auth) y test en `dashboard/tests/test_panel.py`.
- versión: 0.5.1

## [2026-12-08] samuel | dashboard | arreglo | Blindaje de funciones SECURITY DEFINER en Supabase (0 avisos)
- Aplicada migración `blindar_funciones_security_definer` en el proyecto Supabase `HeadQuarters` y sincronizado `dashboard/supabase/schema.sql`: `set search_path = ''` en `public.crear_perfil_nuevo_usuario()` y revocado `EXECUTE` a `public`, `anon` y `authenticated` en `crear_perfil_nuevo_usuario()` y `rls_auto_enable()`.
- Verificado con el asesor de seguridad de Supabase (0 alertas) y añadido test en `dashboard/tests/test_panel.py`.
- versión: 0.5.2

## [2026-12-08] samuel | dashboard | cambio | Despliegue de HeadQuarters en Vercel + workflow automático
- Creado el proyecto `headquarters` en Vercel conectado a Supabase (`NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`) y publicado en producción en `https://headquarters-seven-ebon.vercel.app` (verificado HTTP 200).
- Añadido `.github/workflows/desplegar_hq.yml` para que cualquier cambio en `dashboard/panel/` publicado en `main` por cualquiera de los 3 se despliegue solo (cuando Rafa guarde `VERCEL_TOKEN` en Secrets de GitHub).
- Actualizada guía `dashboard/CONECTAR_SUPABASE_VERCEL.md`, `cerebro/bots/Dashboard.md` y añadido test en `dashboard/tests/test_panel.py`.
- versión: 0.5.3

## [2026-12-08] samuel | dashboard | arreglo | Compatibilidad de /login con gestores de contraseñas (Proton Pass)
- Añadidos `name`, `autoComplete` (`new-password` al crear cuenta, `current-password` al entrar, `one-time-code` en OTP) y `key={modo}` en `dashboard/panel/app/login/page.js` para que Proton Pass y otros gestores sugieran contraseñas al registrarse.
- Añadido test en `dashboard/tests/test_panel.py` y re-desplegado HeadQuarters en Vercel.
- versión: 0.5.4

## [2026-12-08] samuel | dashboard | cambio | URL limpia, pantalla de confirmación en /login y plantillas de correo HQ
- Asignado el dominio limpio `https://headquarters-hq.vercel.app` al proyecto `headquarters` en Vercel.
- Mejorada la UX de `/login` tras crear cuenta con una pantalla dedicada ("¡Revisa tu correo!") espaciada y limpia.
- Creadas plantillas HTML con marca HeadQuarters en español (`dashboard/supabase/plantillas_correo/`) y añadido test en `dashboard/tests/test_panel.py`.
- versión: 0.5.5

## [2026-12-08] samuel | dashboard | cambio | Rediseño de pantalla /login al estilo Shopify
- Rediseñada `dashboard/panel/app/login/page.js` y añadidos estilos `.auth-*` en `globals.css`: fondo oscuro con resplandor sutil, logo arriba a la izquierda, tarjeta blanca espaciada sin pestañas apretadas, separador `o` con botón secundario para código OTP y enlace limpio a Crear cuenta.
- Re-desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.5.6

## [2026-12-08] samuel | dashboard | cambio | Favicon oficial HQ y fondo interactivo de partículas en /login
- Creado el favicon SVG oficial de HeadQuarters (`dashboard/panel/app/icon.svg`).
- Añadido componente `dashboard/panel/components/FondoParticulas.jsx` en `/login` con campo de partículas radiales interactivo al ratón (estilo Antigravity).
- Añadido test en `dashboard/tests/test_panel.py` y desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.5.7

## [2026-12-08] samuel | dashboard | cambio | Física real de resortes, distribución polar orgánica y ondas en partículas de /login
- Reescrito `dashboard/panel/components/FondoParticulas.jsx` con distribución en anillos polares orgánicos (sin rejilla), polvo espacial con paralaje 3D, física de resorte-amortiguador que sigue la estela del cursor y ondas expansivas al clic.
- Desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.5.8

## [2026-12-08] samuel | dashboard | cambio | Logo oficial de HeadQuarters: Tres Espadas al Alza
- Aplicado el emblema oficial "Tres Espadas al Alza" (los 3 socios + tendencia alcista) en favicon (`app/icon.svg`), componente `LogoHQ.jsx`, `/login`, menú lateral (`Marco.jsx`) y plantillas de correo HTML.
- Desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.5.9

## [2026-12-08] samuel | dashboard | cambio | Plantillas de correo con branding completo HQ y logo PNG para Gmail
- Creado `dashboard/panel/public/logo-hq.png` (256×256px) para que el logo oficial "Tres Espadas al Alza" se vea nítido en Gmail y otros clientes de correo.
- Rediseñadas `dashboard/supabase/plantillas_correo/codigo_acceso.html` (con código OTP `{{ .Token }}` destacado) y `confirmar_cuenta.html` con hero verde esmeralda, botones píldora oscuros y footer verde oscuro.
- Desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.5.10

## [2026-12-08] samuel | dashboard | cambio | Flujo login en 2 pasos estilo Shopify, recuperación de clave, Google OAuth y biométrico
- Actualizados `dashboard/panel/components/SesionContext.jsx`, `dashboard/panel/app/login/page.js` y `globals.css`: flujo de 2 pasos (correo → contraseña con botón ojo), recuperación real de contraseña por correo + pantalla de nueva clave, botón Google OAuth, botón llave de acceso/biométrico (WebAuthn) y efecto hover en enlaces azules.
- Actualizado `dashboard/tests/test_panel.py` y desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.6.0

## [2026-12-08] rafa | dashboard | cambio | Jugada del día: partido en vivo (ESPN), estadísticas y mini navegador
- Nueva página `/analitica/jugada-del-dia` traída de la central de ASIGNADORbot (v1.7.244–v1.7.260): tarjeta del partido con cuenta atrás y marcador en vivo, ficha de 4 pestañas, botones Flashscore/WhoScored y mini navegador por partido.
- Datos solo de la API pública de ESPN (gratis, sin clave) vía `app/api/partido`. Lo navegado en el mini navegador no sale del navegador (AVISOS A002).
- versión: 0.7.0

## [2026-12-08] samuel | dashboard | cambio | Registro en 2 pasos estilo Shopify, plantilla Reset password y pulido /login
- Creada `dashboard/supabase/plantillas_correo/restablecer_clave.html` con el mismo branding verde esmeralda HQ + logo PNG.
- Actualizado `dashboard/panel/app/login/page.js` y `globals.css`: registro en 2 pasos (correo → Nombre/Apellidos + contraseña con barra de fuerza), enlaces azules sin subrayado y limpieza del botón biométrico para dejar solo métodos reales.
- Desplegado en producción en `https://headquarters-hq.vercel.app` (incluyendo Jugada del día v0.7.0 de Rafa).
- versión: 0.7.1

## [2026-12-08] samuel | dashboard | cambio | Páginas públicas /privacidad y /terminos para publicación de Google OAuth
- Creadas `dashboard/panel/app/privacidad/page.js` y `terminos/page.js`, habilitadas como rutas públicas en `Marco.jsx` y enlazadas desde el pie de `/login`.
- Añadido test `test_paginas_legales_publicas` y desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.7.2

## [2026-12-08] samuel | dashboard | cambio | Rediseño editorial de /privacidad y /terminos estilo Shopify
- Rediseñadas `dashboard/panel/app/privacidad/page.js`, `terminos/page.js` y añadidos estilos `.legal-*` en `globals.css` con barra fija, hero luminoso, índice lateral sticky, tarjetas de valores y tablas transparentes de datos y proveedores.
- Desplegado en producción en `https://headquarters-hq.vercel.app`.
- versión: 0.7.3

## [2026-12-08] rafa | dashboard | cambio | Jugada del día: mini navegador siempre visible
- Rafa no veía el mini navegador porque solo salía dentro de la tarjeta de un partido. Ahora hay uno general, siempre visible, debajo de «Añadir partido».
- versión: 0.7.4

## [2026-12-08] samuel | dashboard | cambio | Icono de correo limpio y partículas v2 estilo Antigravity en /login
- Reemplazado el icono de llave por un sobre limpio (`IconoCorreo`) en el botón "Entrar con código al correo" de `dashboard/panel/app/login/page.js`.
- Reescrito `dashboard/panel/components/FondoParticulas.jsx` (v2) con cápsulas cortas y gorditas más espaciadas, anillo siguiendo 100% al cursor con física elástica y ondas expansivas de pantalla completa al clic.
- versión: 0.7.5

## [2026-12-08] samuel | dashboard | cambio | Partículas v3 en /login con efecto domo 3D siguiendo al cursor
- Actualizado `dashboard/panel/components/FondoParticulas.jsx` (v3): proyección de domo 3D centrada en el cursor, cápsulas más gorditas y espaciadas (`paso 54px`) y ondas esféricas 3D al hacer clic.
- versión: 0.7.6

## [2026-12-08] rafa | lector_jugadas + dashboard | cambio | Lector de jugadas de WhatsApp → HQ e Historial con % por mercado
- Bot nuevo `bots/lector_jugadas` (v0.1.0): WhatsApp (solo lee) + DeepSeek web, 2 lecturas que coinciden + partido comprobado en ESPN; sube a Supabase `jugadas_hq` y pone el resultado al acabar.
- Dashboard 0.8.0: Jugada del día carga sola las del grupo; página nueva Historial de jugadas (% por mercado, liga y mes; revisar dudosas).
- Decisión 0004 aprobada por Rafa (el lector escribe en Supabase; ya no hace falta el OK de los otros).
- versión: dashboard 0.8.0 · lector_jugadas 0.1.0

## [2026-12-08] rafa | lector_jugadas | decisión | 0004 aprobada: el lector escribe en Supabase
- Rafa: la regla de esperar el OK de los otros está pasada; los 3 pueden hacer cambios sin aprobación.

## [2026-12-08] samuel | dashboard | cambio | Transición cinematográfica de zoom al entrar y sonidos suaves estilo Loom
- Creado `dashboard/panel/lib/sonidos.js` (Web Audio API) con sonidos cálidos estilo Loom de macOS (entrar, paso, éxito, onda) y control de silencio en `/login`.
- Añadida transición cinematográfica de zoom + desenfoque entre `/login` (`.saliendo`) y `Marco.jsx` (`.hq-zoom-entrada`) en `globals.css`.
- versión: 0.8.1

## [2026-12-08] samuel | dashboard | cambio | Sonidos ambientales calmados (brisa oceánica + pad abierto grave)
- Rediseñado `dashboard/panel/lib/sonidos.js`: reemplaza los tonos agudos por brisa suave con ruido rosa filtrado y colchón armónico abierto grave para acompañar el zoom de entrada con calma.
- versión: 0.8.2

## [2026-12-08] samuel | dashboard | arreglo | Sonido de entrada en una sola onda limpia sin eco ni doble disparo
- Simplificado `sonidoEntrar` en `dashboard/panel/lib/sonidos.js` a una sola ola oceánica sincronizada (sin tonos escalonados al final) y con antirrebote de seguridad.
- Añadido `saliendoRef` (`useRef`) en `dashboard/panel/app/login/page.js` para garantizar que `entrarConZoom` no se dispare dos veces al iniciar sesión.
- versión: 0.8.3




## [2026-12-08] rafa | lector_jugadas | arreglo | El lector reabre pestañas colgadas y espera a DeepSeek
- Una pestaña congelada bloqueaba la conexión al Chrome del lector: ahora se repone sola (como ASIGNADORbot).
- Sin sesión de DeepSeek no lee WhatsApp, para no perder capturas.
- versión: lector_jugadas 0.1.1

## [2026-12-08] samuel | dashboard | cambio | Maqueta funcional Analista Cuantitativo C.R.A.F.T. dentro de HQ (sin tocar bots/)
- Creada la sección `/senales/analista-craft` (bajo Señales) con motor Poisson/Dixon-Coles, EV+, movimiento de línea y Kelly fraccionado (`lib/motor_craft.js`) + API gratuita de ESPN (`app/api/craft/route.js`) para que el equipo valide la propuesta antes de tocar `bots/analista_apuestas/`.
- Ficha de 5 bloques con cuotas editables en vivo y botón "Entrar en mi sesión" que calcula el monto según el bankroll personal del usuario y guarda solo en su cuenta en Supabase.
- versión: 0.9.0

## [2026-12-09] samuel | analista_apuestas + dashboard | cambio | Puente en vivo Analista de apuestas ↔ HeadQuarters vía Supabase (Opción B · 24/7 en nube)
- Creadas en Supabase (`bots_hq.sql`, migración aplicada) las tablas `bots_estado`, `senales_hq` y `bots_comandos` con RLS.
- `bots/analista_apuestas/` (v1.1.0): nuevo `puente_hq.py` opcional (latidos cada 30s, subida de picks y comandos remotos), soporte de variables de entorno + `TELEGRAM_SESSION_STRING`, `Dockerfile`, `generar_sesion.py` y `DESPLEGAR_NUBE.md` (0 cambios disruptivos en uso local Windows).
- `dashboard/panel/` (v0.10.0): `/bots` y `/senales` conectados en vivo a Supabase con control remoto (Pausar/Reanudar/Picks Propios/Repasar) y botón "Entrar en mi sesión" por usuario.
- versión: dashboard 0.10.0 · analista_apuestas 1.1.0

## [2026-12-09] samuel | dashboard + analista_apuestas | cambio | Limpieza total de datos de ejemplo en HQ (100% real) y soporte multi-Telegram
- Menú lateral de HeadQuarters dejado únicamente con las secciones reales y operativas (Inicio, Apuestas, Bots, Señales, Finanzas, Jugada del día e Historial).
- Eliminados todos los datos falsos de `demo.js` en Inicio, Bots, Señales, Finanzas y avisos de Marco (estados vacíos limpios hasta que el bot envíe datos reales).
- `puente_hq.py` (v1.1.1) permite conectar varias cuentas de Telegram simultáneas (`BOT_ID`/`BOT_NOMBRE`) deduplicando picks repetidos entre socios.
- versión: dashboard 0.11.0 · analista_apuestas 1.1.1

## [2026-12-09] samuel | analista_apuestas | cambio | Picks propios hacia HQ y soporte de grupos por ID (GRUPOS_IDS)
- `propios.py` sube cada pick propio publicado a `senales_hq` en Supabase para que aparezca al instante en HeadQuarters.
- `bot.py` añade soporte de `GRUPOS_IDS` y `PALABRAS_GRUPOS` para escuchar grupos exactos de Telegram aunque no tengan la palabra "APUESTA" en el nombre.
- versión: 1.2.0

## [2026-12-09] samuel | dashboard + analista_apuestas | cambio | Gestión visual de grupos de Telegram en 1 clic desde HeadQuarters
- Creada tabla `public.bots_grupos_config` + columna `grupos_disponibles` en `bots_estado` (`bots_hq.sql` + migración en Supabase).
- En **HQ → Bots** (`/bots`) ahora aparece el catálogo de todos los grupos/canales de tu Telegram con botón **Activar / Quitar** en 1 clic y caja rápida para pegar enlace de Telegram Web.
- El bot (`analista_apuestas` v1.3.0) sincroniza los grupos activados/quitados cada 30 s en vivo y repasa automáticamente los mensajes recientes de cada grupo nuevo activado.
- versión: dashboard 0.12.0 · analista_apuestas 1.3.0

## [2026-12-09] samuel | dashboard + analista_apuestas | cambio | Señales Pro: Supabase Realtime, resultados automáticos, ranking de grupos y edición de cuota/monto
- Activado Supabase Realtime en `public.senales_hq` + alertas sonoras y campana real en `Marco.jsx` cuando entra una señal `BUENA` (EV+).
- `/senales` ahora separa `Caducadas`, añade calculadora de cuota en vivo (para señales sin cuota), edición de monto/cuota al entrar en sesión y Ranking real de grupos de Telegram por ROI y % acierto.
- `bots/analista_apuestas` (v1.4.0): `resultados.py` sincroniza automáticamente `ganada`/`perdida`/`nula` y marcador en `senales_hq`.
- versión: dashboard 0.13.0 · analista_apuestas 1.4.0

## [2026-12-09] samuel | dashboard + analista_apuestas | cambio | Pulido UX HQ (sidebar colapsable, Configuración, Leaderboard, Ranking claro) y fix auto-escucha del bot
- `bots/analista_apuestas` (v1.4.1): excluidos por nombre los canales propios del bot en `escanear()` para no re-analizar sus propias publicaciones, y añadido `link_telegram` en `senales_hq`.
- `dashboard/panel` (v0.14.0): sidebar colapsable real en desktop, nuevo `/leaderboard` en reemplazo del selector Mi cuenta/Equipo, `/configuracion` estilo Shopify con preferencias reales (`lib/preferencias.js`), logo IA + filtro por grupo + hover + Ranking en tarjetas claras en `/senales`, y botón Ocultar grupos en `/bots`.
- versión: dashboard 0.14.0 · analista_apuestas 1.4.1

## [2026-12-09] samuel | dashboard | cambio | Pulido Shopify v0.15.0: sidebar rail 64px, Alertas Shopify, Leaderboard podio, chips de grupo, Mis Apuestas y KingDeportes
- Sidebar colapsado estilo Shopify (64px solo iconos, clic en logo expande con transición suave) y panel de Alertas con filtro no leídas, marcar todas como leídas y contador rojo.
- `/senales`: enlace directo a Telegram resuelto automáticamente para todas las señales, filtro de grupos en chips, ocultado de partidos terminados en Activas, hover en Análisis del bot y KingDeportes por defecto.
- `/leaderboard` rediseñado con podio visual de 3 tarjetas centradas; sección renombrada a Apuestas / Mis Apuestas.
- versión: 0.15.0









## [2026-12-09] samuel | dashboard + analista_apuestas | cambio | Fotos reales de perfil de grupos de Telegram en HQ y subida automática al bucket de Supabase
- Creado bucket público `avatares-grupos` y columna `avatar_url` en `public.senales_hq` (migración aplicada en Supabase y documentada en `dashboard/supabase/bots_hq.sql`).
- `dashboard/panel` (v0.16.0): nuevo componente `AvatarGrupo.jsx` con fotos reales inmediatas para `TipsAnalistas ⚽️` y `GRUPO VIP DICIEMBRE💰`, respaldo automático desde Supabase Storage, y logo HQ IA para Picks Propios en `/senales`, Ranking y `/bots`.
- `bots/analista_apuestas` (v1.5.0): descarga automática de foto de perfil de cada grupo de Telegram vía Telethon y subida a Supabase Storage (`puente_hq.py` + `bot.py`).
- versión: dashboard 0.16.0 · analista_apuestas 1.5.0

## [2026-12-09] rafa | dashboard | cambio | Espejo en vivo: Flashscore y WhoScored en HQ con la extensión HQ Espejo
- Extensión de Chrome `dashboard/extension_espejo`: lee el partido que el humano abre en Flashscore/WhoScored y lo sube a Supabase (`espejo_partidos`) con una llave creada en HQ. Sin peticiones propias a esas webs ni tocar verificaciones (aviso A004, excepción a A002 decidida por Rafa).
- Página `/analitica/espejo` con Realtime y ficha de 6 pestañas. SQL en `dashboard/supabase/espejo_hq.sql` (hay que ejecutarlo una vez).
- Los bots pueden leer `espejo_partidos` con service_role (integración con el Analista: pendiente).
- versión: dashboard 0.17.0

## [2026-12-09] rafa | dashboard | arreglo | Espejo: minuto en vivo de Flashscore
- En vivo el estado venía pegado al reloj («1st Half6:53») y el reloj cambiaba cada segundo (muchos envíos). Ahora estado limpio y minuto de fútbol («7'»).
- versión: dashboard 0.17.1

## [2026-12-09] rafa | dashboard | arreglo | Espejo: asistencias sin doble paréntesis
- Primera prueba real de punta a punta OK (Perú–Panamá en vivo desde el Chrome de Rafa a HQ). Solo salía «((Jugador))» en asistencias; arreglado.
- versión: dashboard 0.17.2

## [2026-12-09] rafa | analista_apuestas, dashboard | cambio | El Analista usa datos de Flashscore
- Rafa quiere que el bot que analiza las jugadas use Flashscore. Ahora el Analista pide el partido (`espejo_pedidos`), la extensión HQ Espejo lo busca y lee en una pestaña de fondo del Chrome de Rafa, y la IA recibe bajas, forma, tabla, H2H, previa y stats en vivo.
- Si Chrome está cerrado, el análisis sigue como antes tras 90 s.
- versión: dashboard 0.18.0 · analista_apuestas 1.6.0

## [2026-12-09] rafa | dashboard | arreglo | Espejo: pedidos sin perder secciones
- Prueba real: el pedido del Analista encontró el partido y lo leyó en 27 s, pero la previa llegó sin bajas/forma/tabla y sin H2H. Ahora se acumula lo leído y se espera a esas secciones.
- versión: dashboard 0.18.1

## [2026-12-09] samuel | asistente_boleto + dashboard | cambio | Asistente de Boleto Playwright para KingDeportes (Opción A: confirmación humana)
- Nuevo módulo independiente `bots/asistente_boleto/` (`v1.0.0`): controlador Playwright para `kingdeportes.com/altenar` que busca el partido, selecciona el mercado/pick, escribe el monto en el boleto y resalta el botón **Realizar apuesta** sin pulsarlo jamás (aviso A001).
- Nueva tabla privada `public.ordenes_boleto` (`dashboard/supabase/ordenes_boleto.sql`, aplicada en Supabase con RLS por usuario y Realtime).
- En **HQ → Señales** (`dashboard` v0.19.0): botón **Preparar en KingDeportes** con seguimiento en vivo (`pendiente` → `en_proceso` → `listo_para_confirmar`) y confirmación en 1 clic para registrar la apuesta en **Mis Apuestas**.
- versión: asistente_boleto 1.0.0 · dashboard 0.19.0

## [2026-12-09] samuel | asistente_boleto | arreglo | Compatibilidad con Python 3.9 en macOS
- Añadido `from __future__ import annotations` en todos los archivos de `bots/asistente_boleto/` para evitar `TypeError: unsupported operand type(s) for |` en Python 3.9 (aviso A004 + test).
- versión: 1.0.1

## [2026-12-09] rafa | herramientas, analista_apuestas, dashboard | decisión | Actualizador automático: lo publicado en main llega solo a los bots de los 3
- Pedido de Rafa: que lo que publica cualquiera (a cualquier hora) se ponga solo en los bots de Samuel, Italo y Rafa, sin pisar el trabajo de nadie. Hoy el Analista 1.6.0 estaba publicado y el bot de Samuel seguía en 1.5.0.
- `herramientas/actualizador.py` (+ `bots_ejecucion.json`): cada PC corre sus bots desde `~/HQ_bots/repo`, que solo avanza a commits de main con `verificar` y `secretos` en verde, probados antes en ese PC; reinicia el bot, espera su latido y si falla vuelve solo a la anterior. ADR [[0005 Actualización automática de los bots]], guía [[Actualizador automático]].
- Analista 1.7.0: latido local para el actualizador y `ejecucion` en el latido a HQ. HQ 0.20.0: «Al día / Atrasado» y «Se actualiza solo / a mano» en `/bots` (hay que correr `dashboard/supabase/bots_ejecucion.sql` una vez).
- Probado: 23 tests del actualizador (rama sin unir, CI rojo/pendiente, sin red, cambios a mano, versión que no arranca/no late/se cae → vuelta atrás, PC roto no culpa a la versión, auto-actualización y lanzador) + prueba real contra GitHub. `verificar.py` ahora también corre `herramientas/tests`.
- Lector y Asistente guardan su sesión de Chrome en `datos/` dentro de su carpeta: la copia de ejecución la usa por enlace (no se pierde) y no se instalan solos (`auto: false`).
- Falta: que Samuel e Italo lo instalen (1 paso, ver la guía).
- versión: analista_apuestas 1.7.0 · dashboard 0.20.0

## [2026-12-09] rafa | herramientas | arreglo | Actualizador: carpetas de sesión compartidas y test en Linux
- Lector y Asistente guardan su sesión de Chrome (WhatsApp/KingDeportes) en `datos/` dentro de su carpeta: la copia de ejecución la usa por enlace (`compartir`), así no se pierde; y no se instalan solos (`auto: false`).
- Arreglado un test que en Linux miraba el proceso antes de que arrancara.
- versión: sin cambio de módulo (herramientas/)
- Probado: 25 tests del actualizador en Windows y Linux (CI), prueba real contra GitHub en este PC.

## [2026-12-09] samuel | asistente_boleto | cambio | Emparejador universal de mercados (1X2 con iniciales/posición, DNB, Doble Oportunidad, Córners, Tarjetas, Hándicap y Combinadas)
- Solucionado el fallo al abrir partidos con nombres abreviados (ej. «Union Saint-Gilloise» ↔ «Royale Union SG») mediante emparejamiento por iniciales y respaldo posicional en mercados `1X2`, `Draw no bet`, `Double chance` y `BTTS`.
- Añadido soporte para Apuesta sin empate (DNB), Doble Oportunidad, Hándicap/Spread, Totales de córners/tarjetas/remates (con cambio automático de pestaña en Altenar), espera real de carga de mercados y Combinadas (` + `).
- versión: 1.1.0

## [2026-12-09] samuel | asistente_boleto | arreglo | Reportar estado de ejecución del actualizador automático en HQ → Bots
- `puente_supabase.py` lee `HQ_EJECUCION_ARCHIVO` y envía `ejecucion` en el latido de `bots_estado` para que el asistente aparezca como «Se actualiza solo» en HQ → Bots.
- versión: 1.1.1

## [2026-12-09] samuel | .github | cambio | Despliegue automático de Analista · Samuel a Railway vía GitHub Actions
- Creado `.github/workflows/desplegar_analista_railway.yml`: al publicarse cambios en `bots/analista_apuestas/**` en `main`, despliega automáticamente al servicio `resplendent-acceptance` en Railway usando el secreto `RAILWAY_TOKEN_SAMUEL` (si aún no está configurado, omite sin fallar).
- versión: workflow inicial

## [2026-12-10] samuel | asistente_boleto + dashboard | arreglo | Auto-recuperación de Chrome cerrado en KingDeportes y ocultar casilla de cuota en /senales
- `bots/asistente_boleto` (v1.1.2): `kingdeportes.py` comprueba con `_pagina_viva()` si la pestaña sigue realmente activa y reabre la pestaña o Chrome automáticamente si el usuario la cerró, evitando el error `Page.bring_to_front: Target page, context or browser has been closed` (aviso `A005` + test).
- `dashboard/panel` (v0.20.1): en `/senales` se oculta la casilla editable «Tu cuota» cuando la casa es KingDeportes (la cuota la fija el casino), `Monto ($)` admite decimales (`0.10`) y al confirmar el boleto guarda la cuota real reportada por KingDeportes en Mis Apuestas.
- versión: asistente_boleto 1.1.2 · dashboard 0.20.1

## [2026-12-10] samuel | asistente_boleto + dashboard | arreglo | Sesión persistente en KingDeportes y desbloqueo de órdenes en_proceso
- `bots/asistente_boleto` (v1.1.3): respaldo/restauración de cookies en `datos/sesion_kingdeportes.json` (7 días) + keep-alive cada 8 min, timeouts anti-bloqueo (`wait_for_function` 2.5s, contexto 15s), limpieza de `SingletonLock` huérfano y `liberar_ordenes_atascadas()` al arrancar y cada 60s (aviso `A006` + test).
- `dashboard/panel` (v0.20.2): en `/senales` el botón pasa a **Reintentar en KingDeportes** si una orden lleva >45s en `en_proceso`.
- versión: asistente_boleto 1.1.3 · dashboard 0.20.2

## [2026-12-10] samuel | dashboard | cambio | Renovación integral de HeadQuarters (Olas 1, 2 y 3 con enjambre · respaldo en tag `respaldo-hq-v0.20.2`)
- Creado tag de respaldo `respaldo-hq-v0.20.2` en GitHub antes de los cambios para poder volver en 1 paso si algo no convence.
- Visual y menú: sidebar agrupado (*Operación*, *Partidos en vivo*, *Capital y equipo*) con iconos únicos, dropdown de búsqueda y popovers móviles corregidos, títulos `20px`, contraste AA, accesos rápidos reales en Inicio (sin píldora IA falsa), deep-link de alertas (`/senales?id=...`) y pulido de `/login`.
- Señales y Bots: `ordenes_boleto` filtradas por `usuario_id`, cuota real + EV al confirmar KingDeportes, botón Cancelar, panel `/senales` reordenado (acción rápida arriba, lista con scroll propio, buscador, orden por EV y conteos), estado Realtime real y protección de `bots_grupos_config`.
- Analítica en vivo y Apuestas/Finanzas: eliminado `volver="/analitica"` a página demo, quitada duplicación en `PartidoVivo`, detalle inline + 4 KPIs + filtros en `Historial`, fix móvil de bajas en `Espejo`, liquidación inline real en `/apuestas/pendientes` y enlaces cruzados `/finanzas` ↔ `/configuracion`.
- versión: dashboard 0.21.0

## [2026-12-10] samuel | asistente_boleto + dashboard | cambio | Asistente KingDeportes 100% blindado (v1.2.0) y Dopamina Visual + Modo Oscuro en HQ (v0.22.0)
- Respaldo previo guardado en tag `respaldo-hq-v0.21.0` en GitHub.
- `bots/asistente_boleto` (v1.2.0): resuelto el buscador limitado de Altenar mediante índice JSON en vivo + cupones multi-deporte (`#/coupon/66/1`, NBA `#/sport/67`, Tenis `#/sport/68`, NFL `#/sport/75`, MLB `#/sport/76`, `#/live`), formato Decimal (`2.00`) automático, expansión de líneas alternativas en `Total`/`Handicap`, exclusión de `BoostedOddBoxButton`, activación de ventana al frente en Mac + HUD visual en vivo y alerta si bajó la cuota (aviso `A007`).
- `dashboard/panel` (v0.22.0): Modo Oscuro Nocturno (`[data-tema="oscuro"]`), `Dopamina.jsx` (`CurvaGanancias`, `MedidorEV`, `StepperBoleto`, `NumeroAnimado`, `lanzarConfeti`), `sonidoCelebracion()` y enlace a Laboratorio C.R.A.F.T. desde `/senales`.
- versión: asistente_boleto 1.2.0 · dashboard 0.22.0

## [2026-12-10] samuel | asistente_boleto | arreglo | Estudio completo de KingDeportes (v1.3.0): router #/event/<id>, validación de marcador, español es_ES y sesión protegida
- Corregido el fallo raíz tras estudiar KingDeportes en vivo: `#/sport/66/event/<id>` redirigía silenciosamente a `#/overview` y `_esperar_ficha_partido()` no comprobaba `ScoreboardCompetitorName` contra el partido buscado (`Lyon vs Union Saint-Gilloise` → `Olympique Lyonnais vs Union Saint-Gilloise`).
- Añadido `_extraer_eventos_json()` con resolución de `competitorIds`/`champs` (sin `"items"`), prioridad a `#/live` tras `#/coupon/66/1`, escáner JS rápido, textos exactos `es_ES` (`Total de goles`, `Total Tiros De Esquina`, `1ª mitad`, `Todas`, `Individual`/`Múltiple`/`Limpiar todo`), `ALIAS_EQUIPOS`, anti-derbis y protección de `sesion_kingdeportes.json` autenticado + `SIGTERM` + diagnóstico (`A008`).
- Probado: `pytest bots/asistente_boleto/tests -v` (20 tests en verde) y `python3 herramientas/verificar.py`.
- versión: 1.3.0

## [2026-12-10] samuel | asistente_boleto | cambio | Selección rápida 1x2 en #/live y #/coupon/66/1, soporte /liveEvent/ y fix anti-toggle de CUPÓN plegado (v1.4.0)
- Corregido el fallo en vivo sobre `FC Ararat-Armenia vs NEC Nijmegen`: `_es_hash_ficha_partido()` acepta `/liveEvent/<id>` y `/event/<id>`, `_extraer_eventos_json()` detecta `liveEvents`/`isLive` y `_abrir_desde_indice_json()` registra `ev_ids_intentados` para no repetir el mismo ID en bucle.
- Aplicada la lógica directa de KingDeportes: `_asegurar_deporte_en_live()` activa la pestaña (`LiveSportTab`) en `#/live` y `elegir_boton_rapido_lista()` + `_seleccion_rapida_en_tarjeta()` seleccionan la cuota `1x2` (`1 · empate · 2`) en 1 clic directo desde la lista (con respaldo a abrir la ficha `/liveEvent/` o `/event/` para el resto de mercados).
- Añadido `JS_CONTAR_SELECCIONES_BOLETO` para detectar selecciones en `BetSlipHeaderContainer` (`CUPÓN · 1`) cuando el cupón está plegado y evitar el 2.º clic que desmarcaba la apuesta (`A009`).
- Probado: `pytest bots/asistente_boleto/tests -v` (23 tests en verde) y `python3 herramientas/verificar.py`.
- versión: 1.4.0

## [2026-12-14] samuel | dashboard | cambio | Revisión de señales externas
- Validación local y resumen copiable en /senales. El asistente existente conserva el envío. Copiar no emite una reserva.
- versión: 0.23.0 · PR: pendiente

## [2026-12-14] samuel | dashboard | arreglo | Cuota fija KingDeportes
- Corrección de validación de cuotas y señales externas.
- versión: 0.23.1 · PR: #63

## [2026-12-14] Samuel | analista_apuestas | arreglo | Conservar la escucha de HQ tras el reescaneo
- El reescaneo de Telegram omitía los IDs elegidos por el equipo. Ahora reutiliza la selección aplicada y respeta las bajas explícitas.
- versión: 1.7.1

## [2026-12-16] samuel | asistente_boleto + dashboard | cambio | Motor híbrido Cloudbet (API + URL directa) en asistente y HQ
- Se creó cliente API en solo lectura (`cloudbet_api.py`) para consultar saldo real (`USDC`), resolver eventos y URL directa (`/pub/v2/odds/...`), sin llamar jamás a `POST /pub/v4/bets/place/`.
- Se implementó `AsistenteCloudbet` (`cloudbet.py`) con perfil Chrome separado (`datos/perfil_chrome_cloudbet`), selección de cuota y monto automatizados dejando el clic final de apuesta en manos del usuario (`A001`/`A010`), y se amplió `emparejador.py` con mercados EN/ES de Cloudbet.
- Se actualizaron `puente_supabase.py` y `asistente.py` (enrutamiento dual Cloudbet/KingDeportes, saldo en `grupos_escuchando`, CLI `probar-cloudbet` y `saldo-cloudbet`).
- Se integró Cloudbet en HeadQuarters (`revisarSenal.mjs`, `bots_hq.js`, `configuracion/page.js`, `senales/page.js`).
- versión: asistente_boleto 1.5.0 + dashboard 0.24.0 · pruebas: 69 pytest + 14 node tests

## [2026-12-17] samuel | asistente_boleto | cambio | Auto-actualización y ventanita automática de claves en iniciar_mac.sh
- Se añadió `asegurar_config_interactiva()` y el subcomando `configurar` en `asistente.py` para detectar claves nuevas en `config.example.json` (incluida `cloudbet_api_key`) y pedirlas con diálogo gráfico seguro en macOS (`osascript` con `on run argv`) o entrada oculta en Terminal, preservando `config.json`.
- Se actualizó `iniciar_mac.sh` para ejecutar `git pull --ff-only origin main` al abrir en rama `main`, re-ejecutarse si cambió el propio launcher, sincronizar `.venv` cuando cambia `requirements.txt` y correr `asistente.py configurar` antes de arrancar.
- versión: 1.6.0 · pruebas: pytest + bash -n iniciar_mac.sh + verificar.py

## [2026-12-17] samuel | asistente_boleto | arreglo | Arreglo arranque Chrome de Cloudbet en macOS sin channel="chrome" (A011)
- Se eliminó `channel="chrome"` en `AsistenteCloudbet._iniciar_navegador()` (`cloudbet.py`) para usar siempre Chromium de Playwright, evitando el error `TargetClosedError: Abriendo en una sesión existente del navegador` en macOS.
- Se añadió limpieza automática de candados `SingletonLock`/`SingletonSocket`/`SingletonCookie` y liberación segura de procesos exclusivos de `perfil_chrome_cloudbet`, más aviso `A011` en `AVISOS.md` y prueba unitaria de regresión.
- versión: 1.6.1 · pruebas: pytest asistente_boleto (31 passed) + verificar.py

## [2026-12-17] samuel | asistente_boleto | arreglo | Instancia única, arranque resiliente y soporte de proxy/CDP seguro en Cloudbet (A012)
- Se añadió candado de instancia única (`datos/asistente.lock` vía `fcntl.flock`) en `bucle_principal()` y captura defensiva en `abrir_cloudbet()` para evitar el bucle de ventanas abriendo y cerrando.
- Se agregó soporte opcional de `cloudbet_proxy` (`ClienteCloudbetAPI` + `_parsear_proxy_playwright` en `cloudbet.py`) y selección segura de pestaña por `cdp_url` (busca `cloudbet.com` o crea pestaña nueva sin pisar HeadQuarters), con aviso `A012` y test unitario completo.
- versión: 1.6.2 · pruebas: pytest asistente_boleto (32 passed) + verificar.py
