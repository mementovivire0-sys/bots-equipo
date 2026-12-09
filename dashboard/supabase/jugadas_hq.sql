-- =============================================================================
-- HeadQuarters (HQ) — Jugadas del lector (bots/lector_jugadas)
-- Pega y ejecuta este archivo una sola vez en: Supabase → SQL Editor → Run.
-- Se puede volver a ejecutar sin romper nada.
--
-- El lector (PC de Rafa) escribe con la clave service_role (guardada solo en su config.json).
-- Los 3 managers (usuarios con sesión) leen todo y pueden revisar las «dudosas».
-- =============================================================================

create table if not exists public.jugadas_hq (
  id uuid primary key default gen_random_uuid(),
  wa_id text unique not null,                 -- id del mensaje de WhatsApp (no se duplica)
  creada timestamptz not null default now(),
  fecha_partido date not null,
  inicio timestamptz,                         -- hora real del partido (ESPN / TheSportsDB)
  local text not null default '',
  visitante text not null default '',
  liga text not null default '',
  mercado text not null default '',           -- tal cual en la captura
  tipo text not null default 'otro',          -- over | under | ganador_local | empate | ganador_visitante | doble_local | doble_visitante | ambos_marcan | ambos_no | otro
  linea numeric(5, 2),
  mensaje text not null default '',           -- 1.er mensaje de DeepSeek
  captura text,                               -- ruta en la carpeta «capturas-jugadas»
  estado text not null default 'verificada',  -- verificada | dudosa | descartada
  dudas jsonb not null default '[]'::jsonb,
  lecturas int,
  espn_id text,
  fuente_partido text,
  resultado text not null default 'pendiente', -- pendiente | ganada | perdida | nula | sin_decidir
  marcador text,
  fuente_resultado text,
  resuelta_en timestamptz,
  revisada_por uuid references auth.users(id),
  version_lector text
);

create index if not exists jugadas_hq_fecha on public.jugadas_hq (fecha_partido desc);

alter table public.jugadas_hq enable row level security;

drop policy if exists "Managers leen jugadas" on public.jugadas_hq;
create policy "Managers leen jugadas"
  on public.jugadas_hq for select
  to authenticated
  using (true);

-- Revisar una dudosa (dar por buena / descartar / corregir resultado). Insertar solo lo hace el lector.
drop policy if exists "Managers revisan jugadas" on public.jugadas_hq;
create policy "Managers revisan jugadas"
  on public.jugadas_hq for update
  to authenticated
  using (true)
  with check (true);

-- Carpeta PRIVADA de capturas (solo usuarios con sesión las ven, con enlace temporal).
insert into storage.buckets (id, name, public)
values ('capturas-jugadas', 'capturas-jugadas', false)
on conflict (id) do nothing;

drop policy if exists "Managers ven capturas" on storage.objects;
create policy "Managers ven capturas"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'capturas-jugadas');
