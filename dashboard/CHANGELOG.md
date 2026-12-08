# Cambios — dashboard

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
