# Cómo trabajar sin romper nada

1. `git switch main && git pull`
2. `git switch -c <tu-nombre>/<modulo>/<tema>` — **nunca** trabajes en `main` (el gancho lo impide).
3. Pide a tu IA el cambio. Ella lee `AGENTS.md` sola (Claude: `CLAUDE.md`; Gemini: `GEMINI.md`; Cursor: `.cursorrules`; Copilot: `.github/copilot-instructions.md`).
4. Revisa que añadió/actualizó tests.
5. `python herramientas/verificar.py` → **TODO OK**.
6. Sube `VERSION`, escribe en `CHANGELOG.md` del módulo y añade la entrada al final de `cerebro/log.md`.
7. `git add -A && git commit -m "<modulo> x.y.z: qué cambió"` y `git push -u origin HEAD`.
8. Abre el PR. El CI corre solo. Si sale rojo, se arregla en la misma rama.
9. Otro dev lo aprueba (obligatorio si toca su carpeta o `compartido/`). Merge = publicado.
10. En la PC donde corre el bot: `herramientas\actualizar.ps1`.

**Ideas que chocan:** se escriben en `cerebro/ideas.md` con autor. Si tocan más de un módulo → ADR en `cerebro/decisiones/` y se decide entre los 3.
**Algo se rompió en main:** se revierte el PR (`git revert`) primero y se arregla después. Añade un aviso a `AVISOS.md` y un test.
