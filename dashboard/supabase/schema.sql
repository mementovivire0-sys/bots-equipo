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
  movimiento_ref text not null,              -- ej. "#1100" o id del evento del contrato v1
  tipo text not null default 'Apuesta',      -- 'Apuesta' | 'Operación'
  titulo text not null,                      -- ej. "Real Madrid vs Atlético" o "BTCUSDT"
  monto_apostado numeric(12, 2) not null,    -- cuánto decidió meter ESTE usuario
  cuota_tomada numeric(8, 3),
  estado text not null default 'Pendiente',  -- 'Pendiente' | 'Ganada' | 'Perdida' | 'Nula' | 'Abierta'
  resultado numeric(12, 2) not null default 0,
  notas text,
  creado_en timestamptz not null default now(),
  unique (usuario_id, movimiento_ref)
);

-- Seguridad: Row Level Security (RLS)
alter table public.perfiles enable row level security;
alter table public.participaciones enable row level security;

-- Perfiles: los miembros autenticados pueden ver nombres del equipo; cada uno edita solo el suyo.
create policy "Ver perfiles del equipo"
  on public.perfiles for select
  to authenticated
  using (true);

create policy "Editar solo mi perfil"
  on public.perfiles for all
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Participaciones: cada usuario lee/escribe las suyas (y puede consultar totales si el equipo lo habilita).
create policy "Gestionar mis participaciones"
  on public.participaciones for all
  to authenticated
  using (auth.uid() = usuario_id)
  with check (auth.uid() = usuario_id);

-- Crea el perfil automáticamente al registrarse un usuario nuevo
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger language plpgsql security definer as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute procedure public.crear_perfil_nuevo_usuario();
