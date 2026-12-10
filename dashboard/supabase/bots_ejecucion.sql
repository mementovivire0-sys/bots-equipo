-- =============================================================================
-- HeadQuarters — Actualizador automático de los bots (dashboard 0.20.0 · analista_apuestas 1.7.0)
-- Cada bot cuenta en su latido qué versión/commit corre, cuál es la última aprobada en main
-- y si se está actualizando (lo escribe herramientas/actualizador.py en el PC del bot).
-- HQ → Bots lo usa para avisar si un bot va atrasado.
--
-- Correr UNA vez en Supabase → SQL Editor. Es seguro repetirlo.
-- Mientras no se corra, los bots siguen latiendo igual (sin este dato).
-- =============================================================================
alter table public.bots_estado add column if not exists ejecucion jsonb;

comment on column public.bots_estado.ejecucion is
  'Actualizador automático: {modo, modulo, commit, version, version_main, version_disponible, estado, detalle, revisado_en}';
