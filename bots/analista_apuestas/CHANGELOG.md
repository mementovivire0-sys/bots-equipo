# Cambios — Analista de apuestas

Formato: versión · fecha · dev. Lo más nuevo arriba. Cada entrada dice **qué cambió** y **cómo se probó**.

## 1.0.0 · 2026-12-07 · rafa
- Entra al repo del equipo el código del zip `analista_apuestas_mejorado` tal cual estaba.
- Sin claves: `config.json` sale del repo; se crea solo desde `config.example.json` al abrir `Iniciar_Bot.bat` / `Editar_Config.bat`.
- Tests iniciales de la matemática (quitar margen, stake Kelly, anclaje, clave de pick).
- Probado: `python herramientas/verificar.py` → TODO OK.
