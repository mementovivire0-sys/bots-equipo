# Dashboard — HeadQuarters (HQ)

Carpeta `dashboard/` (app Next.js en `dashboard/panel/`). **v0.7.0.**
**Nombre oficial:** **HeadQuarters** (el equipo suele abreviarlo **HQ**).
**Producción en Vercel:** `https://headquarters-hq.vercel.app` (conectado al proyecto `HeadQuarters` de Supabase con variables de entorno en Vercel y despliegue automático en `.github/workflows/desplegar_hq.yml`).
Sesiones independientes con Supabase Auth (contraseña + código OTP al correo) y guardado real de apuestas y bankroll por socio (`dashboard/supabase/schema.sql` + `dashboard/CONECTAR_SUPABASE_VERCEL.md`).

## Qué hace
Panel unificado estilo admin de Shopify 2026 con las 13 secciones adaptadas a apuestas y trading: Inicio, Apuestas y operaciones, Bots, Fuentes, Difusión, Límites, Señales, Mercados, Finanzas, Analítica, Casas y exchanges, Integraciones y Configuración.

Actualmente usa datos de ejemplo (`dashboard/panel/lib/demo.js` y `eventos_demo.json`, validados contra el [[Contrato de eventos]]).

## Jugada del día (v0.7.0)
`/analitica/jugada-del-dia`: elige un partido de ESPN (o escribe los equipos) y nuestra jugada. Cada partido sale con tarjeta en vivo (cuenta atrás, marcador, «cómo va nuestra jugada»), 🔎 Flashscore/WhoScored, 🌐 mini navegador y 📊 estadísticas de 4 pestañas. Datos: API pública de ESPN (sin clave) por `app/api/partido`. Privacidad del mini navegador: `dashboard/AVISOS.md` A002.

## Cómo se ejecuta
```bash
cd dashboard/panel
npm install
npm run dev
```

## Reglas y arquitectura
- Solo lee eventos del [[Contrato de eventos]]; nunca la base de datos de un bot (`AVISOS.md` A001).
- Nunca muestra valores de claves ni secretos; solo indica si están configurados.

## Pendientes
- Conectar a eventos reales en cuanto se cierre [[0003 Transporte entre PCs]].
- Configurar `Site URL` y `Redirect URLs` (`https://headquarters-seven-ebon.vercel.app`) en Supabase Auth y guardar `VERCEL_TOKEN` en GitHub Secrets para despliegue automático en cada push a `main`.
