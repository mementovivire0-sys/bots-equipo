# Dashboard general

**Estado:** por empezar. Dueño: ver `cerebro/equipo.md`.

Idea: un panel que muestre en un solo lugar
- si cada bot está vivo (eventos `estado`/`error`),
- los picks del analista y su récord (`pick`/`resultado`),
- las operaciones del copytrading (`operacion`).

Regla: el dashboard **solo lee** eventos del contrato (`compartido/eventos.py → leer()`), nunca la base de datos ni los archivos internos de un bot. Así un bot puede cambiar por dentro sin romper el panel.
Tecnología: decidir con un ADR en `cerebro/decisiones/` (ver la pregunta abierta en `0003`).
