# 0003 Transporte entre PCs
**Estado:** ❓ abierta · **Fecha:** 2026-12-07

> [!question] ¿Cómo llegan los eventos al dashboard si cada bot corre en una PC distinta?
> Hoy `publicar()` escribe en un archivo local. Opciones (a decidir entre los 3):
> 1. **Supabase / Firebase** (gratis al inicio): cada bot inserta el evento; el dashboard web lo lee en vivo.
> 2. **Un canal/grupo de Telegram de eventos**: cada bot manda el JSON; el dashboard lo lee con Telethon.
> 3. **Un servidor pequeño propio** (VPS) con una API.
> Solo cambia `publicar()`/`leer()`; el formato del evento no cambia.
