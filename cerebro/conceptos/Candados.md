# Candados

Método heredado de [[Lecciones de bots anteriores|ASIGNADORbot y Luna]] para que una IA no rompa lo que funciona:
- `AVISOS.md` por módulo — avisos numerados de lo que ya se rompió una vez. Solo se añaden.
- `CANDADOS.json` — funciones, archivos y claves de config que no pueden desaparecer.
- `herramientas/verificar.py` — los comprueba + secretos + versión + log + tests. Corre en los ganchos de git y en el CI.
- Protección de `main` en GitHub — nadie (ni una IA) puede subir directo; todo pasa por PR con CI verde.
