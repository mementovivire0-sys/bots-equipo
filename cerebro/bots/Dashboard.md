# Dashboard — HeadQuarters (HQ)

Carpeta `dashboard/` (app Next.js en `dashboard/panel/`). **v0.5.0.**
**Nombre oficial:** **HeadQuarters** (el equipo suele abreviarlo **HQ**).
Sesiones independientes con Supabase Auth (contraseña + código OTP al correo) y guardado real de apuestas y bankroll por socio (`dashboard/supabase/schema.sql` + `dashboard/CONECTAR_SUPABASE_VERCEL.md`).

## Qué hace
Panel unificado estilo admin de Shopify 2026 con las 13 secciones adaptadas a apuestas y trading: Inicio, Apuestas y operaciones, Bots, Fuentes, Difusión, Límites, Señales, Mercados, Finanzas, Analítica, Casas y exchanges, Integraciones y Configuración.

Actualmente usa datos de ejemplo (`dashboard/panel/lib/demo.js` y `eventos_demo.json`, validados contra el [[Contrato de eventos]]).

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
- Definir hosting del panel (Vercel u otro) cuando se conecte a producción.
