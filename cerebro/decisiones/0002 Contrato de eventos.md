# 0002 Contrato de eventos
**Estado:** aceptada · **Fecha:** 2026-12-07 · **Autor:** rafa

**Decisión:** bots y dashboard solo se comunican con eventos JSON v1 ([[Contrato de eventos]]). El dashboard nunca lee bases de datos internas de un bot.

**Por qué:** así cada dev cambia su bot por dentro sin romper el panel, y el panel puede crecer sin tocar los bots.
