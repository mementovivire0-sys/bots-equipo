# Cambios — dashboard

## 0.2.0 · 2026-12-08 · Samuel
- Primer panel web en Next.js (`dashboard/panel/`) con diseño y estructura estilo admin de Shopify (barra superior, buscador `Ctrl K`, menú lateral y tarjetas/tablas).
- Todas las secciones adaptadas al ecosistema de apuestas y trading con datos de ejemplo: Inicio, Apuestas y operaciones (con detalle, Pendientes y Descartadas), Bots (con detalle, Estrategias y Bankroll), Fuentes (con detalle y Segmentos), Señales (con Plantillas y Archivos), Analítica (con Informes y En vivo), Difusión (con Automatizaciones), Límites, Casas y exchanges, Integraciones y Configuración.
- Eventos de ejemplo (`lib/eventos_demo.json`) alineados con el contrato v1 (`compartido/contratos/evento.schema.json`).
- Pruebas en `dashboard/tests/test_panel.py` (7 tests): menú ↔ páginas, cobertura de las 11 secciones, validación del contrato de eventos, aislamiento respecto a `bots/` y ausencia de secretos. Probado con `pytest` y `next build`.

## 0.1.0 · 2026-12-07 · rafa
- Carpeta creada, esperando el código del dueño.
