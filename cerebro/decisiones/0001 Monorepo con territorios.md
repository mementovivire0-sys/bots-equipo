# 0001 Monorepo con territorios
**Estado:** aceptada · **Fecha:** 2026-12-07 · **Autor:** rafa

**Contexto:** 3 devs, 3 IAs, ideas distintas. Con bots anteriores, cada actualización de una IA rompía partes que funcionaban, y las copias sueltas confundían cuál era la vigente.

**Decisión:** un solo repo; una carpeta por módulo con dueño (CODEOWNERS); `main` protegido (PR + CI verde + 1 aprobación); reglas comunes en `AGENTS.md`; memoria común en `cerebro/`.

**Consecuencias:** nadie rompe al otro sin que el CI o el dueño lo vean. Cuesta un poco más (PR por cambio), a cambio de no perder lo hecho.
