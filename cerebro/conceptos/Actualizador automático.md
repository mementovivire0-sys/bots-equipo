---
tipo: concepto
actualizado: 2026-12-09
---
# Actualizador automático

**Lo que alguien publica en `main` llega solo a los bots de los 3 PCs**, sin que el dueño de ese PC haga nada
y sin tocar el trabajo que tenga a medias. Decisión: [[0005 Actualización automática de los bots]].

## Cómo funciona (en palabras simples)
- En cada PC los bots ya **no corren desde la carpeta de trabajo** (la de cada uno, con sus ramas y cambios sin publicar),
  sino desde una **copia aparte**: `~/HQ_bots/repo` (en Windows `C:\Users\<tú>\HQ_bots\repo`). Nadie trabaja ahí.
- Un vigilante (`herramientas/actualizador.py`, lo mantiene vivo `~/HQ_bots/lanzador.py`) arranca con el PC y cada 3 min mira GitHub:
  1. ¿Hay un commit nuevo en `main`? (ramas sin publicar: nunca).
  2. ¿Tiene los checks `verificar` y `secretos` en **verde**? Si está en rojo o aún probándose, espera. Si el más nuevo está en rojo
     pero uno anterior está en verde, pone ese.
  3. Lo **prueba en este PC** antes de cambiar (copia temporal `~/HQ_bots/prueba`: librerías nuevas + tests del bot).
  4. Para el bot, cambia la copia, lo vuelve a abrir y **espera su latido** (el Analista lo da cuando ya conectó con Telegram).
  5. Si no late, se cierra al arrancar o se cae 2 veces en los primeros 20 min → **vuelve sola a la versión anterior** y lo dice en HQ.
     Si la anterior tampoco arranca, el problema es del PC (internet, claves): no culpa a la versión nueva y lo reintenta más tarde.
  6. Una versión que falló 2 veces en ese PC no se reintenta hasta que alguien publique otra.
- Si el cambio publicado no toca a ese bot (por ejemplo solo HQ o el cerebro), el bot **no se reinicia**.
- Si cambia el propio actualizador, se reinicia con el código nuevo; si ese no arranca, el lanzador vuelve atrás solo.
- `config.json` se sigue editando **en tu carpeta de trabajo**, como siempre: el vigilante lo copia a la copia de ejecución
  (y al revés si el bot guardó una clave). Gana el más nuevo y el otro queda en `~/HQ_bots/respaldos/`.
- La sesión de Telegram y `picks.db` siguen en `~/.analista_apuestas/` (no cambian de sitio).
- Carpetas de estado DENTRO de la carpeta del bot (`datos/` del Lector y del Asistente: perfil de Chrome con la sesión de
  WhatsApp/KingDeportes) no se copian: la copia de ejecución las usa con un **enlace** a la de la carpeta de trabajo
  (`compartir` en `bots_ejecucion.json`). Así no se pierde ninguna sesión. `desinstalar` quita solo el enlace.
- Lector y Asistente tienen `auto: false`: no se instalan solos; pásalos con `--bots lector_jugadas` cuando el humano
  pueda mirar (por si pide el QR de WhatsApp).
- Abrir el bot dos veces choca en Telegram: al instalar se cierran las ventanas viejas (`Iniciar_Bot.bat`) y sus accesos
  directos se guardan en `~/HQ_bots/respaldos/accesos/`. Desde entonces el bot se abre con **«HQ bots»** (escritorio y arranque de Windows).

## En HQ → Bots
Cada bot muestra su versión y commit, **«Al día»** o **«Atrasado · la última es vX»**, y si **se actualiza solo** o **a mano**.
Si algo falla (sin internet, versión que no arrancó…) lo dice ahí mismo. Hace falta haber corrido una vez
`dashboard/supabase/bots_ejecucion.sql` en Supabase (sin eso los bots laten igual, pero HQ no ve el detalle).

## Instalar en un PC (una sola vez) — para Samuel e Italo
1. Abre tu IA en la carpeta del proyecto y dile:
   > «Trae lo último de main y luego instala el actualizador automático de los bots: `python herramientas/actualizador.py instalar`. Explícame qué hizo.»
2. Listo. Comprueba en HQ → Bots que tu bot dice **«Se actualiza solo»**.

Notas para la IA que instala:
- Corre primero `python herramientas/equipo.py empezar "instalar actualizador"` (trae `main`).
- `instalar` elige solos los bots que tienen `config.json` en este PC. Si no, `--bots analista_apuestas` (o `lector_jugadas`, `asistente_boleto`).
- Usa el mismo Python con el que el humano corre el bot (en Mac: `python3`). Instala `pytest` si falta.
- Windows: crea `~/HQ_bots/Arrancar_bots.bat`, acceso en Inicio y en el escritorio («HQ bots») y lo abre. Mac: LaunchAgent
  `~/Library/LaunchAgents/com.hqbots.actualizador.plist` (se ve en `~/HQ_bots/consola.log`).
- Ver qué pasa: `python herramientas/actualizador.py estado` · qué haría ahora: `python herramientas/actualizador.py revisar` ·
  diario: `~/HQ_bots/actualizador.log`.
- Deshacer: `python herramientas/actualizador.py desinstalar` (devuelve los accesos viejos; los bots se abren a mano como antes).

## Para las IAs que programan
- Nunca edites `~/HQ_bots/repo` a mano: lo que toques ahí se guarda en `git stash` y se pisa con `main`.
- Un bot nuevo que deba correr solo: añádelo a `herramientas/bots_ejecucion.json` (`programa`, `latido`, `sincronizar`…).
  Si `latido: true`, el bot debe escribir `HQ_LATIDO_ARCHIVO` cuando ya funciona (ver `puente_hq.tocar_latido_local`).
- `estado.json` de `~/HQ_bots` lo leen versiones viejas y nuevas del actualizador (y `lanzador.py`): solo se añaden claves.
- Tests: `herramientas/tests/test_actualizador.py` (los corre `verificar.py`).
