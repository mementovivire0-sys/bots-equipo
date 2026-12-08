# Flujo de trabajo

```
git switch main && git pull
git switch -c <dev>/<modulo>/<tema>
  … cambio pequeño + test …
python herramientas/verificar.py          # TODO OK
  … subir VERSION, CHANGELOG.md, entrada en cerebro/log.md …
git add -A && git commit -m "<modulo> x.y.z: qué cambió"
git push -u origin HEAD                    # el gancho corre los tests
gh pr create --fill                        # o desde github.com
```
- El CI (`.github/workflows/ci.yml`) repite todo en limpio. Sin CI verde y sin 1 aprobación, no se une.
- "Publicar" = merge a `main`. Las PCs de producción usan `herramientas/actualizar.ps1` (vuelve atrás solo si fallan los tests).
- Ver [[Candados]].
