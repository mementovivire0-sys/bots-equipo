# Lecciones de bots anteriores

De dos proyectos previos de Rafa (un bot de asignación de leads y una asistente IA en Telegram), ambos hechos con IA:

1. **Las IAs rompían lo que ya funcionaba** al pedir cambios → nacieron los [[Candados]] (avisos en cada archivo, lista de lo protegido y verificador antes/después de cada cambio).
2. **Memoria entre chats:** un archivo de avisos numerados y un registro de versiones dentro del proyecto. Sin eso, cada IA empezaba de cero y repetía errores.
3. **Versiones numeradas y un commit por versión:** permite volver atrás con `git log`/`git diff`.
4. **Copias en el escritorio y zips** hacían dudar de cuál era la vigente → la verdad es solo `main`.
5. **Tokens filtrados** en chats y zips viejos → secretos fuera del código y regenerar si se filtran.
6. **Un token = un programa** (error 409 de Telegram) y **un bot no ve a otro bot** (usar Telethon con cuenta de usuario).
7. **Scraping de webs sin API** se rompe cuando la web cambia → aislar ese código y probarlo con HTML guardado.
8. **Aviso de caída** con un latido (Healthchecks.io, gratis) para saber si un bot murió.
9. **Gasto de IA controlado:** topes por día; no usar IA de pago en lo que nadie pidió.
10. **Cambios pequeños** y uno a la vez: los cambios grandes de una IA son los que más rompen.
