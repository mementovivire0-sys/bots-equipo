# Dashboard general

Panel web en Next.js (`dashboard/panel/`) con estética y estructura tipo admin de Shopify, adaptado al ecosistema de apuestas deportivas y copytrading del equipo.

**Estado:** v0.2.0 — todas las secciones navegables con datos de ejemplo. Pendiente conectar a los eventos reales cuando se cierre la decisión `0003 Transporte entre PCs`.

## Cómo arrancarlo en local

Requiere Node.js 20+ (o 22):

```bash
cd dashboard/panel
npm install
npm run dev
```

Abre `http://localhost:3000`.

## Secciones incluidas

- **Inicio** (`/`) — beneficio, picks/operaciones, ROI, acierto, tareas pendientes, actividad reciente y estado de bots.
- **Apuestas y operaciones** (`/apuestas`, `/apuestas/[id]`, `/apuestas/pendientes`, `/apuestas/descartadas`).
- **Bots** (`/bots`, `/bots/[id]`, `/bots/estrategias`, `/bots/bankroll`).
- **Fuentes** (`/fuentes`, `/fuentes/[id]`, `/fuentes/segmentos`).
- **Señales** (`/senales`, `/senales/plantillas`, `/senales/archivos`).
- **Analítica** (`/analitica`, `/analitica/informes`, `/analitica/en-vivo`, `/analitica/jugada-del-dia`: partido en vivo con ESPN, estadísticas y mini navegador).
- **Difusión** (`/difusion`, `/difusion/automatizaciones`).
- **Límites** (`/limites`), **Casas y exchanges** (`/casas`), **Integraciones** (`/integraciones`) y **Configuración** (`/configuracion`).

## Regla principal (AVISOS A001)

El dashboard **solo lee** eventos del contrato (`compartido/eventos.py → leer()`), nunca la base de datos ni los archivos internos de un bot. Los datos de ejemplo viven en `dashboard/panel/lib/demo.js` y `dashboard/panel/lib/eventos_demo.json` (validado contra el contrato v1 por `dashboard/tests/test_panel.py`).
