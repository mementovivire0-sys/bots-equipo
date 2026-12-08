# Bot de copytrading

**Estado:** esperando el código. Dueño: ver `cerebro/equipo.md`.

Al subirlo:
1. Código aquí + `requirements.txt` + `config.example.json` (claves vacías). Nada de `.session`, tokens ni `config.json`.
2. Rellena `AVISOS.md` (qué se rompe fácil) y `CANDADOS.json` (funciones clave).
3. Tests en `tests/` (al menos la lógica de copiar: tamaño de lote, filtros, conversión de señales).
4. Publica eventos `operacion`, `estado` y `error` con `compartido/eventos.py` para que el dashboard los vea.
