# Reglas para TODAS las IAs del proyecto

> Si eres una IA (Claude, Codex, Gemini, Cursor, Copilot…) trabajando en este repo: **lee esto entero antes de tocar nada.**
> Aquí trabajan 3 personas **que no son programadoras** (vibe coders), cada una con su propia IA y con ideas distintas.
> **Tú te encargas de todo lo técnico (git, pruebas, publicar). Nunca le pidas al humano que haga algo de git.**
> Estas reglas existen para que
> **ningún cambio rompa lo que otro ya hizo**. Si una regla te impide hacer lo que te piden, **para y pregunta al humano**.

Idioma: **español** en código nuevo, comentarios, commits, PRs y en el cerebro.

---

## 0. Al empezar cualquier tarea (gasta pocos tokens)

1. **Siempre primero:** `python herramientas/equipo.py empezar "<qué te pidió el humano>"`.
   Eso relee lo que publicaron los demás, te dice quién está trabajando en qué y te deja en tu propio espacio (rama).
   Si avisa que otro está tocando lo mismo que tú: **díselo al humano antes de seguir.**
2. Lee `cerebro/index.md` y las últimas 10 entradas de `cerebro/log.md` (sobre todo si `empezar` mostró novedades).
3. Lee el `AVISOS.md` y el `CANDADOS.json` del módulo que vas a tocar.
4. Abre solo los archivos que necesitas. Busca con grep; no leas carpetas enteras "por si acaso".

## 1. Los 3 trabajan en todo (con orden)

| Carpeta | Qué es |
|---|---|
| `bots/analista_apuestas/` | Bot que copia y analiza picks de apuestas deportivas |
| `bots/copytrading/` | Bot de copytrading |
| `dashboard/` | Panel general para ver todo |
| `compartido/` | Contratos y código común (cambios grandes aquí: acuerdo de los 3, ADR) |
| `herramientas/`, `.github/`, `AGENTS.md` | Reglas, CI, verificador (no los debilites nunca) |
| `cerebro/` | Memoria compartida (bóveda de Obsidian) |

- **Cualquiera puede mejorar cualquier bot.** El orden lo ponen el turno de `equipo.py` y la **nota de versión**:
  cada versión dice quién la hizo (`## 3.1.1 · 2026-12-08 · Rafa`, luego `## 3.1.2 · 2026-12-08 · Italo`).
- Antes de tocar un bot, lee las últimas notas de su `CHANGELOG.md`: así sabes qué hizo el último y no lo deshaces.
- Respeta lo que hizo el otro: no borres ni cambies su trabajo sin que tu humano lo pida explícitamente.
- Quién es quién: `herramientas/equipo.json` (usuario de GitHub → nombre).
- Un módulo **nunca importa código de otro módulo**. Lo común va a `compartido/`.
- Los bots y el dashboard se hablan **solo** a través del contrato `compartido/contratos/evento.schema.json`.

## 2. Cómo se trabaja a la vez sin pisarse (como sesiones que se turnan)

```
empezar  →  cambio pequeño + test  →  VERSION + CHANGELOG + cerebro/log.md  →  publicar
```

- **`python herramientas/equipo.py empezar "tema"`** — al empezar CADA tarea. Relee lo nuevo, muestra quién trabaja en qué, te da tu espacio.
- **`python herramientas/equipo.py estado`** — cuando quieras saber quién está trabajando o publicando.
- **`python herramientas/equipo.py publicar "qué cambió"`** — al terminar. Él solo:
  1. **espera su turno** si otro está publicando (solo uno publica a la vez);
  2. **relee** lo que publicaron los demás y pone tu trabajo encima;
  3. **prueba todo**: que compile, candados, secretos, nota de versión con autor, tests;
  4. lo sube, GitHub lo **vuelve a probar en limpio** y lo publica solo en `main`.
  Si algo falla, **no publica** y dice por qué: arréglalo y vuelve a correr `publicar`.
  Si dice **CHOQUE**, junta los dos cambios respetando lo del otro; si no estás seguro, pregunta al humano.

**Si trabajas en la nube (Claude "Remote", sin `gh`):** `publicar` sube tu rama sin turno y te dice cómo crear la
publicación (pull request) con tu herramienta de GitHub. Créala y únela con squash cuando los checks estén verdes.

Reglas:
0. **Nunca subas zips ni archivos por la web de GitHub** ("Add files via upload"): se saltan las pruebas y pueden llevar claves.
   Descomprime, quita `config.json`/sesiones y publica con `equipo.py`.
1. **El repo es privado y GitHub (cuenta gratis) NO protege `main`: la protección eres tú.** Nunca unas una publicación
   con `gh pr merge`, desde la web ni con otra herramienta si los checks `verificar` y `secretos` no están en verde.
   Lo normal es dejar que `equipo.py publicar` lo haga.
   **Nunca** `git push` a `main`, nunca `--no-verify`, nunca `--force` sobre `main`, nunca borres el candado de otro. Usa solo `equipo.py`.
2. Cambios pequeños: publica seguido (cada cosa que funcione), así los demás ven tu trabajo pronto y hay menos choques.
3. **Todo cambio de comportamiento lleva test** en `<modulo>/tests/`. Si arreglas un fallo, primero el test que lo reproduce.
4. Antes de `publicar` actualiza:
   - `<modulo>/VERSION` (`1.4.2` → `1.4.3` arreglo, `1.5.0` función nueva, `2.0.0` rompe algo).
   - `<modulo>/CHANGELOG.md`: nota nueva **arriba** con este título exacto: `## <versión> · AAAA-MM-DD · <tu nombre>`
     y debajo qué cambió y cómo se probó. El verificador rechaza la publicación si falta o no coincide con VERSION.
   - `cerebro/log.md` (una entrada al final; formato en §6). Así las IAs de los demás se enteran.
5. **Publicar = queda en `main`.** Las PCs donde corren los bots bajan `main` con `herramientas/actualizar.ps1`
   (vuelve atrás solo si los tests fallan). Nada se prueba en producción.
6. Al terminar, dile al humano en 2–3 líneas, sin jerga: qué cambió y si quedó publicado.

## 3. Candados (lo que no se puede romper)

Cada módulo tiene:
- `AVISOS.md` — avisos numerados (`A001`, `A002`…) de cosas que ya se rompieron alguna vez y cómo evitarlo. **Solo se añade, nunca se borra.**
- `CANDADOS.json` — funciones, archivos y claves de config protegidos. `herramientas/verificar.py` comprueba que siguen existiendo.

Reglas:
- **No borres, renombres ni cambies la firma** de algo con candado. Si de verdad hace falta: explícalo en el PR,
  actualiza `CANDADOS.json` en el mismo PR y pide aprobación del dueño.
- **No toques lo que funciona** si no te lo pidieron. Nada de "ya que estaba, lo mejoré".
- **No cambies claves de config existentes**: añade claves nuevas con valor por defecto; las viejas se respetan.
- Cada vez que algo se rompa, añade un aviso a `AVISOS.md` y un test que lo hubiera detectado.

## 4. Secretos

- **Nunca** escribas tokens, claves de API, `api_hash`, sesiones de Telegram, IDs de chats privados ni contraseñas en el código ni en el cerebro.
- Las claves viven en `config.json` / `.env` / `secretos.env` (ignorados por git). En el repo solo va `config.example.json` con valores vacíos.
- Si ves un secreto en un commit: avisa al humano para **regenerarlo** (borrarlo del repo no basta, el historial es público).
- El CI escanea secretos en cada PR (gitleaks + `verificar.py`).

## 5. Lecciones que ya nos costaron caro (de bots anteriores)

- **Un token = un programa.** Si dos procesos usan el mismo token de bot a la vez, Telegram da error 409. Cada dev usa **su propio token de pruebas**.
- **Un bot no ve los mensajes de otro bot.** Para eso se usa Telethon con cuenta de usuario.
- **Copias viejas en el escritorio confunden** cuál es la versión vigente. La única verdad es `main` en GitHub.
- **Las IAs rompen lo que no entienden.** Por eso existen los candados, los tests y el `AVISOS.md`.
- **Gastar IA sin control sale caro.** Todo bot respeta topes diarios (`max_analisis_por_dia`, etc.). No subas topes sin que lo pida el humano.
- **Webs sin API (scraping) se rompen solas** cuando cambia la página. Si dependes de una, aísla ese código y ponle test con un HTML guardado.

Más detalle en `cerebro/lecciones/`.

## 6. Cerebro compartido (`cerebro/`)

Es una bóveda de Obsidian dentro del repo: **una sola memoria para las 3 IAs**. Lo que aprendas, decidas o descubras va ahí, **en el mismo PR** que el código.

- `cerebro/index.md` — mapa: una línea por página. Actualízalo si creas una página.
- `cerebro/log.md` — **solo se añade al final**, nunca se reescribe. Formato:
  ```
  ## [AAAA-MM-DD] <dev> | <módulo> | <tipo: cambio|arreglo|decisión|idea|pregunta> | <título>
  - qué se hizo y por qué (1–5 viñetas)
  - versión: x.y.z · PR: #n
  ```
- `cerebro/decisiones/` — decisiones de arquitectura (ADR). Si una decisión afecta a más de un módulo, va aquí y la aprueban los 3.
- `cerebro/bots/` — una página por bot/módulo: qué hace, versión, cómo se ejecuta, servicios que usa (nunca el valor de la clave), fallos conocidos y pendientes.
- Enlaces con `[[Nombre de página]]`. Lo que no venga de un hecho comprobado se marca como suposición.
- Las ideas distintas de cada dev **conviven**: van a `cerebro/ideas.md` con su autor. No se implementa una idea que cambie otro módulo sin ADR.

## 7. Si dudas

Pregunta al humano. Es mejor una pregunta que un bot roto en producción.
