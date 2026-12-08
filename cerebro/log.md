# Log del proyecto

Solo se añade al final. Formato (lo revisa `verificar.py`):
`## [AAAA-MM-DD] <dev> | <módulo> | <cambio|arreglo|decisión|idea|pregunta|reglas|revisión> | <título>`

## [2026-12-07] rafa | todo | reglas | Base del repo creada
- Monorepo con 3 territorios (`bots/analista_apuestas`, `bots/copytrading`, `dashboard`) + `compartido/`.
- Reglas para todas las IAs en `AGENTS.md` (CLAUDE.md, GEMINI.md, .cursorrules y Copilot apuntan ahí).
- `herramientas/verificar.py` + CI: candados, secretos, versión, log y tests. `main` protegido.
- Entra el Analista de apuestas v1.0.0 (sin claves) con 11 tests de su matemática.
- Contrato de eventos v1 en `compartido/` con 17 tests.
