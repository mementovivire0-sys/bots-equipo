# Reglas para TODAS las IAs del proyecto

> Si eres una IA (Claude, Codex, Gemini, Cursor, Copilot…) trabajando en este repo: **lee esto entero antes de tocar nada.**
> Aquí trabajan 3 desarrolladores, cada uno con su propia IA y con ideas distintas. Estas reglas existen para que
> **ningún cambio rompa lo que otro ya hizo**. Si una regla te impide hacer lo que te piden, **para y pregunta al humano**.

Idioma: **español** en código nuevo, comentarios, commits, PRs y en el cerebro.

---

## 0. Al empezar cualquier tarea (gasta pocos tokens)

1. Lee `cerebro/index.md` (mapa del proyecto) y las últimas 10 entradas de `cerebro/log.md`.
2. Lee el `AVISOS.md` y el `CANDADOS.json` del módulo que vas a tocar.
3. Abre solo los archivos que necesitas. Busca con grep; no leas carpetas enteras "por si acaso".
4. Mira en qué rama estás: `git status`. **Si estás en `main`, crea una rama antes de editar.**

## 1. Territorios (quién es dueño de qué)

| Carpeta | Qué es | Dueño |
|---|---|---|
| `bots/analista_apuestas/` | Bot que copia y analiza picks de apuestas deportivas | ver `cerebro/equipo.md` |
| `bots/copytrading/` | Bot de copytrading | ver `cerebro/equipo.md` |
| `dashboard/` | Panel general para ver todo | ver `cerebro/equipo.md` |
| `compartido/` | Contratos y código común | **todos** (necesita aprobación de otro dev) |
| `herramientas/`, `.github/`, `AGENTS.md` | Reglas, CI, verificador | **todos** (necesita aprobación de otro dev) |
| `cerebro/` | Memoria compartida (bóveda de Obsidian) | todos |

- Trabaja **solo dentro del territorio de tu humano**. Si necesitas algo de otro módulo, **no lo edites**:
  abre un issue o deja una nota en `cerebro/log.md` con `@pide-a:<módulo>`.
- Un módulo **nunca importa código de otro módulo**. Lo común va a `compartido/`.
- Los bots y el dashboard se hablan **solo** a través del contrato `compartido/contratos/evento.schema.json`.

## 2. Flujo obligatorio (nunca saltarlo)

```
rama nueva → cambio pequeño → test → verificar.py → CHANGELOG + VERSION + cerebro/log.md → PR → CI verde → revisión → merge
```

1. **Nunca** hagas commit ni push a `main`. Rama: `<dev>/<modulo>/<tema>` (ej. `rafa/analista/filtro-cuotas`).
2. Un PR = un tema. Cambios pequeños. No mezcles un arreglo con un refactor.
3. **Todo cambio de comportamiento lleva test** en `<modulo>/tests/`. Si arreglas un fallo, primero escribe el test que lo reproduce.
4. Antes de pedir el PR corre: `python herramientas/verificar.py` → tiene que decir `TODO OK`.
5. En el mismo PR actualiza:
   - `<modulo>/VERSION` (sube el número: `1.4.2` → `1.4.3` arreglo, `1.5.0` función nueva, `2.0.0` rompe algo).
   - `<modulo>/CHANGELOG.md` (entrada nueva arriba: versión, fecha, qué cambió, cómo se probó).
   - `cerebro/log.md` (una entrada al final; ver formato en §6).
6. **"Publicar" = merge a `main`.** Las PCs donde corren los bots solo bajan `main` (con `herramientas/actualizar.ps1`,
   que vuelve atrás solo si los tests fallan). Nada se prueba en producción.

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
