# Arranque para IAs (prompt para cada dev)

Cada dev copia el prompt de abajo en su Claude Code (o en otra IA) **abierto en una carpeta vacía o en la del repo**. Cambia lo que está entre `<…>`.

```text
Vas a trabajar en el proyecto de equipo "bots-equipo": somos 3 devs, cada uno con su IA,
y construimos un bot Analista de apuestas, un bot de Copytrading y un Dashboard general.

Yo soy <TU NOMBRE>, mi usuario de GitHub es <TU USUARIO>, y me toca: <analista_apuestas | copytrading | dashboard>.
Mi idea para mi parte: <1–3 líneas>.

PASO 1 — Prepárate
- Si no está clonado: git clone https://github.com/mementovivire0-sys/bots-equipo.git y entra en la carpeta.
- Corre: powershell -ExecutionPolicy Bypass -File herramientas\instalar_dev.ps1  (debe terminar en TODO OK).
- Lee COMPLETOS: AGENTS.md, CONTRIBUTING.md, cerebro/index.md, cerebro/log.md, cerebro/proyecto.md
  y el README.md + AVISOS.md de mi carpeta. Esas reglas mandan sobre cualquier otra cosa.

PASO 2 — Date de alta (primer PR, solo cerebro)
- Rama: <mi-nombre>/cerebro/alta
- En cerebro/equipo.md rellena mi fila (nombre, GitHub, territorio, IA que uso).
- En cerebro/ideas.md añade mi idea con fecha y autor.
- Entrada al final de cerebro/log.md con el formato exacto que pide AGENTS.md.
- python herramientas/verificar.py → TODO OK. Commit, push y abre el PR con gh pr create --fill. NO lo unas tú.

PASO 3 — Mi parte (segundo PR, otra rama: <mi-nombre>/<modulo>/inicio)
- Trabaja SOLO dentro de mi carpeta. No toques otras carpetas, ni compartido/, ni herramientas/, ni .github/.
  Si necesitas algo de fuera, apúntalo en cerebro/ideas.md o abre un issue, y dímelo.
- Si me toca copytrading: te pasaré mi código. Súbelo a bots/copytrading/ SIN claves, sesiones ni IDs privados
  (crea config.example.json con valores vacíos), y sigue la lista de bots/copytrading/README.md:
  AVISOS.md con lo que se rompe fácil, CANDADOS.json con las funciones clave, tests/ de la lógica de copia
  (tamaño de lote, filtros, lectura de señales), VERSION 1.0.0, CHANGELOG.md y cerebro/bots/Copytrading.md.
  Si opera dinero real, deja el modo demo/prueba como valor por defecto.
- Si me toca dashboard: NO elijas tecnología todavía. Escribe un ADR en cerebro/decisiones/ (usa la plantilla)
  comparando 2–3 opciones de tecnología y respondiendo la pregunta abierta de "0003 Transporte entre PCs".
  Luego haz un prototipo mínimo en dashboard/ que solo lea eventos con compartido/eventos.py → leer(),
  con tests, VERSION 0.2.0 y CHANGELOG.md.
- Si me toca analista_apuestas: lee cerebro/bots/Analista de apuestas.md y sus Pendientes; propón qué hacer primero
  y espera mi OK. Primer candidato: que publique eventos pick/resultado/estado con compartido/eventos.py.
- Antes del PR: tests nuevos, VERSION subida, CHANGELOG.md, entrada en cerebro/log.md, verificar.py → TODO OK.

REGLAS DE ORO
- Nunca commit/push a main, nunca --no-verify, nunca unas PRs: los aprueba otro humano.
- Cambios pequeños, un tema por PR. No "mejores" lo que no te pedí.
- Nunca escribas claves, tokens, api_hash, sesiones de Telegram ni IDs de chats en el repo.
- Usa mi propio token de bot de pruebas (el mismo token en dos sitios = error 409).
- Si algo choca con el trabajo de otro dev o con las reglas: para y pregúntame.
- Al terminar cada paso, dame en 3 líneas: qué hiciste, el enlace del PR y qué necesitas de mí.
```
