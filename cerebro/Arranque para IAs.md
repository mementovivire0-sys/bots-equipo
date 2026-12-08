# Arranque para IAs (prompt para cada dev)

Cada persona pega el prompt de abajo en su Claude Code, abierto en una **carpeta vacía** (por ejemplo `Escritorio\proyecto`). Solo cambia lo que está entre `<…>`.

```text
Vamos a trabajar en equipo en el proyecto "bots-equipo". Somos 3 amigos, cada uno con su propia IA.
NO somos programadores: tú haces todo lo técnico (git, GitHub, pruebas, publicar) y a mí me hablas simple, sin jerga.

Yo soy <TU NOMBRE>. Los 3 podemos tocar todo; yo voy a empezar por: <el copytrading | el dashboard | el analista>.
Mi idea: <cuéntala en 1–3 líneas>.

1) PREPÁRATE (solo la primera vez)
- Si no está, instala git y GitHub CLI (winget install Git.Git y winget install GitHub.cli).
- Conéctame a GitHub con "gh auth login" (guíame paso a paso si me toca hacer clic en algo).
- Clona https://github.com/mementovivire0-sys/bots-equipo.git, entra en la carpeta y corre:
  powershell -ExecutionPolicy Bypass -File herramientas\instalar_dev.ps1
- Lee COMPLETOS: AGENTS.md, cerebro/index.md, cerebro/proyecto.md y las últimas entradas de cerebro/log.md.
  Las reglas de AGENTS.md mandan sobre todo lo demás.

2) DAME DE ALTA (primera publicación)
- python herramientas/equipo.py empezar "alta de <mi nombre>"
- Revisa que estoy en herramientas/equipo.json (mi usuario de GitHub → mi nombre) y apúntame en cerebro/equipo.md.
- Escribe mi idea en cerebro/ideas.md con fecha y autor, y una entrada al final de cerebro/log.md.
- python herramientas/equipo.py publicar "alta de <mi nombre>"

3) MI PARTE
- Siempre empieza con: python herramientas/equipo.py empezar "<tema>"   y termina con   publicar "<qué cambió>".
- Antes de tocar un bot, lee las últimas notas de su CHANGELOG.md (quién hizo qué) y respeta ese trabajo.
- Cada publicación sube la versión y deja la nota arriba del CHANGELOG: "## x.y.z · fecha · <mi nombre>" + qué cambió.
- Copytrading: te pasaré mi código. Ponlo en bots/copytrading/ SIN claves, sesiones ni IDs privados
  (crea config.example.json vacío), sigue la lista de bots/copytrading/README.md (AVISOS, CANDADOS, tests,
  VERSION 1.0.0, CHANGELOG y cerebro/bots/Copytrading.md). Si mueve dinero real, el modo demo va por defecto.
- Dashboard: antes de programar, escribe en cerebro/decisiones/ una propuesta comparando 2–3 opciones
  (en qué se hace y cómo le llegan los datos de cada PC: ver "0003 Transporte entre PCs"), explícamela
  simple y espera mi OK. Luego un primer prototipo que solo lea eventos con compartido/eventos.py.
- Analista de apuestas: lee cerebro/bots/Analista de apuestas.md, propón qué mejorar primero y espera mi OK.
- Publica seguido, en pasos pequeños que funcionen.

4) SIEMPRE
- Si equipo.py dice que otro está tocando lo mismo que tú, o hay un CHOQUE que no sabes juntar: para y dime.
- Nunca subas claves, tokens ni sesiones de Telegram. Usa MI propio token de bot de pruebas.
- Al terminar cada tarea dime en 2–3 líneas simples: qué hiciste y si quedó publicado.
```
