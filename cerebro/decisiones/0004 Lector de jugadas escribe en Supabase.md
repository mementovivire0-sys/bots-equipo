# 0004 Lector de jugadas escribe en Supabase
**Estado:** 🟡 propuesta (falta el OK de Italo y Samuel) · **Fecha:** 2026-12-08 · **Propone:** Rafa

> [!question] ¿Puede `bots/lector_jugadas` guardar sus jugadas directamente en una tabla de Supabase?

**Contexto.** HQ necesita cada día la jugada del grupo de WhatsApp (captura + 1.er mensaje de DeepSeek) y un historial con el % de acierto por mercado. El lector corre en el PC de Rafa y el panel en Vercel: tienen que hablar por algo en la nube. Es la opción 1 de [[0003 Transporte entre PCs]], aplicada solo a este bot.

**Propuesta.**
- Tabla propia `public.jugadas_hq` + carpeta privada `capturas-jugadas` (`dashboard/supabase/jugadas_hq.sql`).
- El lector escribe con la clave *service_role*, guardada solo en `bots/lector_jugadas/config.json` del PC de Rafa (en `.gitignore`).
- Los managers (usuarios con sesión) solo leen y revisan «dudosas»; nadie más puede insertar (RLS).
- No cambia el [[Contrato de eventos]] ni toca las tablas de los demás. Si se aprueba 0003 con otra opción, solo cambia `subir.py`.

**Riesgos.** La clave *service_role* da acceso total a Supabase: si se filtra, hay que rotarla en Supabase → Settings → API. Alternativa más estricta (para luego): una clave propia con permisos solo sobre `jugadas_hq`.

**Para aprobar:** cada uno pone su nombre y ✅ aquí debajo en un PR.
- Rafa ✅
