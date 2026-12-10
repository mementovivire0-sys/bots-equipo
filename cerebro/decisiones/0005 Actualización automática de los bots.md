# 0005 Actualización automática de los bots
**Estado:** aceptada · **Fecha:** 2026-12-09 · **Autor:** Rafa (con Claude)

**Contexto:** los 3 publican a cualquier hora (Rafa en EE. UU., Samuel en Suiza). Lo publicado quedaba en `main`, pero cada bot
seguía corriendo la copia vieja de la carpeta de trabajo de su dueño hasta que este hacía `git pull` a mano
(el 2026-12-09 el Analista 1.6.0 de Rafa estaba publicado y el bot de Samuel seguía en 1.5.0). Rafa pidió que lo que publica
cualquiera llegue solo a los bots de los 3, sin pisar el trabajo de nadie y sin falsos positivos/negativos.

**Opciones:**
1. Actualizar la carpeta de trabajo de cada uno (`git pull` automático). ✗ Pisa ramas y cambios a medio hacer; si el dev está
   en una rama, el bot nunca se actualiza.
2. Bot en la nube (Railway/Render, `bots/analista_apuestas/DESPLEGAR_NUBE.md`), que se redespliega desde `main`.
   Sirve como complemento, pero: cuesta ~5 $/mes por bot, cada uno usa su propia cuenta de Telegram (un servicio por persona),
   por defecto redespliega aunque el CI esté en rojo (hay que activar «Wait for CI»), y no cubre bots que necesitan el PC
   (lector de WhatsApp, asistente de boleto con navegador).
3. **Copia de ejecución aparte en cada PC + vigilante** (`herramientas/actualizador.py`). ✓

**Decisión:** opción 3. Los bots corren desde `~/HQ_bots/repo`, que solo avanza a commits de `main` con `verificar` y `secretos`
en verde, probados antes en ese PC (librerías + tests), con chequeo de latido tras reiniciar y vuelta atrás automática.
Detalle en [[Actualizador automático]].

**Consecuencias:**
- Nadie tiene que actualizar a mano; HQ → Bots avisa si algún bot va atrasado o si una versión falló en un PC.
- Cada PC lo instala una vez (`python herramientas/actualizador.py instalar`).
- Publicar en `main` = llega a producción en ~5–10 min. Por eso sigue siendo obligatorio publicar solo con `equipo.py`
  (pruebas en verde) y poner tests a todo cambio de comportamiento.
- `verificar.py` también corre `herramientas/tests`.

**Aprobado por:** Rafa (2026-12-09). Samuel e Italo lo aceptan al instalarlo en su PC.
