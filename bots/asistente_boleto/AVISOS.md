# AVISOS — asistente_boleto

> Si eres una IA: lee esto antes de tocar el módulo. Solo se añaden avisos.

- **A001 — NUNCA pulsar el botón final de realizar apuesta (`PlaceBetButton`).** El asistente solo busca el partido, selecciona la cuota, rellena el monto y resalta el botón. El humano siempre revisa y confirma manualmente.
- **A002 — NUNCA intentar resolver ni saltar CAPTCHAs, Cloudflare ni muros de inicio de sesión.** Si KingDeportes pide iniciar sesión o muestra una verificación, el asistente se detiene y avisa en `mensaje_estado`.
- **A003 — Las claves de Supabase viven solo en `config.json` o variables de entorno (nunca en el repo).**
