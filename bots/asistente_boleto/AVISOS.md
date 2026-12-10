# AVISOS — asistente_boleto

> Si eres una IA: lee esto antes de tocar el módulo. Solo se añaden avisos.

- **A001 — NUNCA pulsar el botón final de realizar apuesta (`PlaceBetButton`).** El asistente solo busca el partido, selecciona la cuota, rellena el monto y resalta el botón. El humano siempre revisa y confirma manualmente.
- **A002 — NUNCA intentar resolver ni saltar CAPTCHAs, Cloudflare ni muros de inicio de sesión.** Si KingDeportes pide iniciar sesión o muestra una verificación, el asistente se detiene y avisa en `mensaje_estado`.
- **A003 — Las claves de Supabase viven solo en `config.json` o variables de entorno (nunca en el repo).**
- **A004 — Compatibilidad con Python 3.9 (macOS).** Todos los archivos `.py` de este módulo deben incluir `from __future__ import annotations` para soportar anotaciones `dict | None` / `str | None` en el Python 3.9 del sistema en Mac.
- **A005 — Recuperación automática si se cierra Chrome o la pestaña.** `page.is_closed()` y `page.url` pueden quedar desactualizados tras cerrar la ventana en macOS y provocar `Page.bring_to_front: Target page, context or browser has been closed`. `asegurar_navegador()` y `abrir_kingdeportes()` deben comprobar con `_pagina_viva()` y reabrir la pestaña o Chrome automáticamente sin fallar la orden.
- **A006 — Nunca dejar órdenes colgadas en `en_proceso` ni perder la sesión al reiniciar.** `_pagina_viva()` usa `wait_for_function(..., timeout=2500)` y el contexto lleva timeout por defecto (15s) para no colgarse jamás. Las cookies de KingDeportes se respaldan en `datos/sesion_kingdeportes.json` (convirtiendo cookies de sesión a persistentes de 7 días) con keep-alive cada 8 min, y `liberar_ordenes_atascadas()` destraba cualquier orden interrumpida.
