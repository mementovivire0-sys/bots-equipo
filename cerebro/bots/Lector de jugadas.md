# Lector de jugadas
Carpeta `bots/lector_jugadas/`. **v0.1.0.** Bot independiente (no es ASIGNADORbot ni Luna; su código se copió de ASIGNADORbot solo como base).

- **Qué hace:** mira el grupo de WhatsApp (solo lee), lee la captura de la jugada con DeepSeek web (2 lecturas que deben coincidir), comprueba el partido en ESPN y la sube a HQ (Supabase `jugadas_hq`). Al acabar el partido pone ganada / perdida / nula.
- **Dónde corre:** PC de Rafa, con su propio Chrome (puerto 9341). Más adelante, servidor (ver README).
- **En HQ:** [[Dashboard]] → Analítica → Jugada del día (las de hoy) e Historial de jugadas (% por mercado, liga y mes).
- **Decisión:** [[0004 Lector de jugadas escribe en Supabase]] (propuesta).
