# AVISOS — lector_jugadas

> Si eres una IA: lee esto antes de tocar el módulo. Solo se añaden avisos.

- **A001 — Es un bot independiente.** No es ASIGNADORbot ni Luna. Su código se copió de ASIGNADORbot (`jugada_dia.py`) como base, pero NO lo importa, NO usa su perfil de Chrome y NUNCA se conecta a los puertos 9301, 9302 ni 9333 (son los navegadores de ASIGNADORbot). `navegador.py` se niega a usar esos puertos y a conectarse a un Chrome que no tenga el perfil `datos/perfil_chrome`.
- **A002 — WhatsApp: solo lee.** Nunca escribe en el grupo. La pestaña se queda abierta (abrir/cerrar WhatsApp Web muchas veces puede hacer que lo baneen).
- **A003 — Cero pagos.** DeepSeek solo por su web; partidos y resultados solo por ESPN y TheSportsDB (gratis, sin clave). Si algún día se pasa a la nube, la API de DeepSeek de pago necesita el OK de Rafa.
- **A004 — Nada se da por bueno sin verificar.** Mínimo 2 lecturas de DeepSeek que coincidan (equipos, tipo, línea, fecha) y el partido encontrado en ESPN/TheSportsDB con esos equipos. Si no, la jugada sube como «dudosa»: no sale en Jugada del día ni cuenta en el % de acierto hasta que un manager la revise.
- **A005 — De DeepSeek solo se guarda el 1.er mensaje (bloque 1)** y los datos. Los bloques 2 y 3 se descartan (Rafa, 8 dic).
- **A006 — La clave de Supabase va solo en `config.json` de este PC** (está en `.gitignore`). Nunca en GitHub, en un chat ni en un log.
