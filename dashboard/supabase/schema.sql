-- =============================================================================
-- HeadQuarters (HQ) — Esquema de sesiones y números personales en Supabase
-- Pega y ejecuta este archivo una sola vez en: Supabase → SQL Editor → Run.
--
-- Separa lo COMPARTIDO (señales, bots, fuentes, eventos) de lo PERSONAL
-- (cuánto decidió meter cada usuario a cada partido y cuánto lleva ganado).
-- =============================================================================

-- 1. Perfil de cada miembro del equipo (enlazado con auth.users de Supabase)
create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  github_usuario text,
  bankroll_inicial numeric(12, 2) not null default 1000.00,
  moneda text not null default 'USD',
  creado_en timestamptz not null default now()
);

-- 2. Participación personal de cada usuario en un pick u operación
-- Cada socio decide si entra, cuánto apuesta y qué cuota tomó.
create table if not exists public.participaciones (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  movimiento_ref text,                       -- opcional: "#1100" o id del evento del contrato v1
  tipo text not null default 'Apuesta',      -- 'Apuesta' | 'Operación'
  titulo text not null,                      -- ej. "Real Madrid vs Atlético" o "BTCUSDT"
  detalle text not null default '',          -- ej. "Más de 2,5 goles" o "Compra · 0.1 lotes"
  fuente text not null default 'Manual',     -- ej. "Tipster Pro Fútbol" o "Manual"
  casa text not null default 'Bet365',       -- ej. "Bet365", "Pinnacle", "Binance"
  veredicto text not null default 'BUENA',   -- 'BUENA' | 'REGULAR' | 'MALA'
  monto_apostado numeric(12, 2) not null,    -- cuánto decidió meter ESTE usuario
  cuota_tomada numeric(8, 3),
  estado text not null default 'Pendiente',  -- 'Pendiente' | 'Ganada' | 'Perdida' | 'Nula' | 'Abierta'
  resultado numeric(12, 2) not null default 0,
  notas text,
  creado_en timestamptz not null default now()
);

-- Seguridad: Row Level Security (RLS)
alter table public.perfiles enable row level security;
alter table public.participaciones enable row level security;

-- Perfiles: los miembros autenticados ven los perfiles del equipo; cada uno edita solo el suyo.
drop policy if exists "Ver perfiles del equipo" on public.perfiles;
create policy "Ver perfiles del equipo"
  on public.perfiles for select
  to authenticated
  using (true);

drop policy if exists "Editar solo mi perfil" on public.perfiles;
create policy "Editar solo mi perfil"
  on public.perfiles for all
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Participaciones: todos los miembros pueden leer para la vista "Todo el equipo",
-- pero SOLO el dueño puede insertar, modificar o borrar sus propias entradas.
drop policy if exists "Leer participaciones del equipo" on public.participaciones;
create policy "Leer participaciones del equipo"
  on public.participaciones for select
  to authenticated
  using (true);

drop policy if exists "Insertar mis participaciones" on public.participaciones;
create policy "Insertar mis participaciones"
  on public.participaciones for insert
  to authenticated
  with check (auth.uid() = usuario_id);

drop policy if exists "Actualizar mis participaciones" on public.participaciones;
create policy "Actualizar mis participaciones"
  on public.participaciones for update
  to authenticated
  using (auth.uid() = usuario_id)
  with check (auth.uid() = usuario_id);

drop policy if exists "Borrar mis participaciones" on public.participaciones;
create policy "Borrar mis participaciones"
  on public.participaciones for delete
  to authenticated
  using (auth.uid() = usuario_id);

-- Crea el perfil automáticamente al registrarse un usuario nuevo
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.crear_perfil_nuevo_usuario() from public, anon, authenticated;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute procedure public.crear_perfil_nuevo_usuario();
