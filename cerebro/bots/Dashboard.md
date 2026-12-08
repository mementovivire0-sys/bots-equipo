# Dashboard — HeadQuarters (HQ)

Carpeta `dashboard/` (app Next.js en `dashboard/panel/`). **v0.3.1.**
**Nombre oficial:** **HeadQuarters** (el equipo suele abreviarlo **HQ**).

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
