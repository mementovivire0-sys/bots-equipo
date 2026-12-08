# Cómo trabajar (sin saber git)

Tú le hablas a tu IA. Tu IA hace lo técnico con 3 comandos (ya los conoce por `AGENTS.md`):

| Momento | Lo que hace tu IA | Para qué |
|---|---|---|
| Al empezar | `python herramientas/equipo.py empezar "tema"` | Relee lo nuevo de los demás y ve quién trabaja en qué |
| Cuando quieras | `python herramientas/equipo.py estado` | Ver quién está trabajando o publicando |
| Al terminar | `python herramientas/equipo.py publicar "qué cambió"` | Espera turno, relee, prueba todo y publica |

**Qué te puede decir tu IA:**
- *"Rafa está publicando, espero mi turno"* → normal, espera sola.
- *"Samuel también está tocando X"* → hablen entre ustedes antes de seguir.
- *"CHOQUE"* → ella junta los dos cambios; si duda, te pregunta.
- *"No publico: fallan las pruebas"* → algo se rompería; ella lo arregla y vuelve a intentar.

**Ideas que chocan:** van a `cerebro/ideas.md` con autor. Si tocan más de una carpeta, se decide entre los 3.
**Algo se rompió en los bots:** dile a tu IA "lo último rompió X, vuelve atrás ese cambio y publica".
