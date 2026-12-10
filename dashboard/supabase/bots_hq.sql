-- =============================================================================
-- HeadQuarters (HQ) — Puente en tiempo real para bots en la nube (Opción B)
-- Tablas:
--   1. public.bots_estado   — latido cada 60s, versión, grupos, estado y errores
--   2. public.senales_hq    — picks analizados por los bots (grupos + propios)
--   3. public.bots_comandos — órdenes desde HQ (pausar, reanudar, tanda_propios)
--
-- Los bots escriben con SUPABASE_SERVICE_ROLE_KEY (solo en el servidor/PC del bot).
-- Los usuarios autenticados de HQ leen todo y pueden enviar comandos permitidos.
-- =============================================================================

-- 1. Estado y latido en vivo de cada bot
create table if not exists public.bots_estado (
  bot_id text primary key,
  nombre text not null,
  version text not null default '1.0.0',
  estado text not null default 'inactivo',       -- activo | pausado | error | inactivo
  motor_ia text,
  grupos_escuchando jsonb not null default '[]'::jsonb,
  grupos_disponibles jsonb not null default '[]'::jsonb,
  picks_hoy int not null default 0,
  picks_total int not null default 0,
  max_analisis_dia int not null default 120,
  ultimo_error text,
  ultimo_latido timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

-- 2. Señales y picks analizados por los bots
create table if not exists public.senales_hq (
  id uuid primary key default gen_random_uuid(),
  clave_unica text unique not null,
  bot_id text not null default 'analista_apuestas',
  origen text not null default 'grupo',          -- grupo | propio
  grupo text not null default '',
  tipster text not null default '',
  evento text not null,
  deporte text not null default 'Fútbol',
  tipo text not null default 'simple',
  seleccion text not null,
  cuota numeric(8, 3),
  prob_real numeric(6, 4),
  prob_mercado numeric(6, 4),
  ev numeric(8, 4),
  confianza int,
  veredicto text not null default 'REVISAR',     -- BUENA | JUSTA | NO | REVISAR | CADUCADA
  stake numeric(6, 2) not null default 0,
  resumen text not null default '',
  razones jsonb not null default '[]'::jsonb,
  riesgos jsonb not null default '[]'::jsonb,
  resultado text not null default 'pendiente',   -- pendiente | ganada | perdida | nula
  marcador text,
  inicio_evento timestamptz,
  repeticiones int not null default 1,
  fuentes jsonb not null default '[]'::jsonb,
  link_telegram text,
  avatar_url text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists senales_hq_creado_idx on public.senales_hq (creado_en desc);
create index if not exists senales_hq_bot_veredicto_idx on public.senales_hq (bot_id, veredicto);

-- 3. Cola de comandos remotos desde HQ hacia los bots
create table if not exists public.bots_comandos (
  id uuid primary key default gen_random_uuid(),
  bot_id text not null,
  comando text not null,                         -- pausar | reanudar | tanda_propios | repasar
  payload jsonb not null default '{}'::jsonb,
  solicitado_por uuid references auth.users(id),
  solicitado_por_nombre text,
  estado text not null default 'pendiente',      -- pendiente | ejecutado | error
  respuesta text,
  creado_en timestamptz not null default now(),
  ejecutado_en timestamptz
);

create index if not exists bots_comandos_pendientes_idx on public.bots_comandos (bot_id, estado, creado_en asc);

-- Seguridad: Row Level Security (RLS)
alter table public.bots_estado enable row level security;
alter table public.senales_hq enable row level security;
alter table public.bots_comandos enable row level security;

drop policy if exists "Usuarios ven estado de bots" on public.bots_estado;
create policy "Usuarios ven estado de bots"
  on public.bots_estado for select
  to authenticated
  using (true);

drop policy if exists "Usuarios ven senales de bots" on public.senales_hq;
create policy "Usuarios ven senales de bots"
  on public.senales_hq for select
  to authenticated
  using (true);

drop policy if exists "Usuarios ven comandos de bots" on public.bots_comandos;
create policy "Usuarios ven comandos de bots"
  on public.bots_comandos for select
  to authenticated
  using (true);

drop policy if exists "Usuarios envian comandos permitidos" on public.bots_comandos;
create policy "Usuarios envian comandos permitidos"
  on public.bots_comandos for insert
  to authenticated
  with check (
    auth.uid() = solicitado_por
    and estado = 'pendiente'
    and comando in ('pausar', 'reanudar', 'tanda_propios', 'repasar')
  );

-- 4. Configuración visual de grupos de Telegram activados/quitados desde HQ
create table if not exists public.bots_grupos_config (
  bot_id text primary key,
  grupos_ids jsonb not null default '[]'::jsonb,
  actualizado_por uuid references auth.users(id),
  actualizado_en timestamptz not null default now()
);

alter table public.bots_grupos_config enable row level security;

drop policy if exists "Usuarios ven config de grupos" on public.bots_grupos_config;
create policy "Usuarios ven config de grupos"
  on public.bots_grupos_config for select
  to authenticated
  using (true);

drop policy if exists "Usuarios guardan config de grupos" on public.bots_grupos_config;
create policy "Usuarios guardan config de grupos"
  on public.bots_grupos_config for insert
  to authenticated
  with check (auth.uid() = actualizado_por);

drop policy if exists "Usuarios actualizan config de grupos" on public.bots_grupos_config;
create policy "Usuarios actualizan config de grupos"
  on public.bots_grupos_config for update
  to authenticated
  using (true)
  with check (auth.uid() = actualizado_por);

-- 5. Bucket público de avatares de grupos de Telegram
insert into storage.buckets (id, name, public)
values ('avatares-grupos', 'avatares-grupos', true)
on conflict (id) do update set public = true;

drop policy if exists "Lectura publica de avatares de grupos" on storage.objects;
create policy "Lectura publica de avatares de grupos"
  on storage.objects for select
  to public
  using (bucket_id = 'avatares-grupos');



-- 6. (dashboard 0.20.0) Actualizador automático: qué versión corre cada bot. Igual que supabase/bots_ejecucion.sql
alter table public.bots_estado add column if not exists ejecucion jsonb;
