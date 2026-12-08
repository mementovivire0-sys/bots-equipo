# AVISOS — compartido

> Esto lo usan TODOS los módulos. Un cambio aquí puede romper los 3 a la vez.

- **A001 — El contrato solo crece.** Puedes añadir campos opcionales o tipos nuevos. Quitar o renombrar un campo, o cambiar su tipo = `version_contrato` nueva + ADR en `cerebro/decisiones/` + aprobación de los 3.
- **A002 — Sin dependencias.** `compartido/` solo usa la librería estándar de Python, para que cualquier bot lo pueda importar sin instalar nada.
- **A003 — Nunca datos secretos en eventos.** Ni claves, ni IDs de chats privados, ni nombres de clientes.
