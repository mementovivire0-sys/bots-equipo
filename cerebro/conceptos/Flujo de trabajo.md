# Flujo de trabajo

Como las sesiones de Claude que se turnan: **uno publica, los demás esperan, releen y siguen.** Lo hace `herramientas/equipo.py`:

1. `empezar "tema"` → relee lo publicado por los demás, muestra quién trabaja en qué, abre tu espacio propio.
2. Cambio pequeño + test + VERSION + CHANGELOG + entrada en [[log]].
3. `publicar "qué cambió"` → toma el turno (rama `candado/publicando`; si está ocupado, espera), relee y pone tu trabajo encima, prueba todo, sube y GitHub lo prueba otra vez y lo une solo a `main`. Suelta el turno.

- Turno abandonado: se libera solo a los 20 min.
- Choque (dos cambios en las mismas líneas): la IA los junta; si duda, pregunta.
- Territorios: `herramientas/equipo.json` (el CI rechaza cambios fuera de tu carpeta).
- Ver [[Candados]].
