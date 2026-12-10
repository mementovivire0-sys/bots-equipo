-- =============================================================================
-- HeadQuarters (HQ) — Espejo en vivo (extensión de Chrome «HQ Espejo», dashboard/extension_espejo)
-- Pega y ejecuta este archivo una sola vez en: Supabase → SQL Editor → Run.
-- Se puede volver a ejecutar sin romper nada.
--
-- Cómo funciona:
-- - Un manager abre un partido en SU Chrome (Flashscore o WhoScored). La extensión lee lo que ya está en
--   pantalla y lo manda aquí con una llave de conexión que se crea en HQ (/analitica/espejo).
-- - La llave se guarda solo como hash. La extensión usa la clave pública (anon) + la llave: no puede leer
--   nada, solo llamar a espejo_subir().
-- - Los managers (con sesión) leen todo en HQ, en vivo (Realtime). Los bots leen con su service_role.
-- =============================================================================

create table if not exists public.espejo_partidos (
  id text primary key,                          -- «flashscore:<mid>» | «whoscored:<matchId>»
  fuente text not null,                         -- flashscore | whoscored
  partido_id text not null,
  url text not null default '',
  liga text not null default '',
  local text not null default '',
  visitante text not null default '',
  goles_local int,
  goles_visitante int,
  estado text not null default '',              -- tal cual sale en la web (Finished, 1st Half, FT…)
  fase text not null default 'desconocida',     -- por_empezar | en_vivo | descanso | final | aplazado | desconocida
  minuto text not null default '',
  inicio timestamptz,
  datos jsonb not null default '{}'::jsonb,     -- incidentes, estadísticas, alineaciones, notas, h2h, whoscored…
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  subido_por uuid
);

create index if not exists espejo_partidos_actualizado_idx on public.espejo_partidos (actualizado desc);

alter table public.espejo_partidos enable row level security;

drop policy if exists "espejo: leer con sesión" on public.espejo_partidos;
create policy "espejo: leer con sesión" on public.espejo_partidos
  for select to authenticated using (true);
-- Sin políticas de escritura: solo se escribe con espejo_subir().

create table if not exists public.espejo_llaves (
  llave_hash text primary key,                  -- sha256 de la llave (la llave nunca se guarda)
  usuario uuid not null,
  nombre text not null default '',
  creada timestamptz not null default now(),
  ultima_vez timestamptz,
  activa boolean not null default true
);

alter table public.espejo_llaves enable row level security;

drop policy if exists "espejo: ver mis llaves" on public.espejo_llaves;
create policy "espejo: ver mis llaves" on public.espejo_llaves
  for select to authenticated using (usuario = auth.uid());

-- Crea una llave nueva para el usuario con sesión y la devuelve UNA sola vez.
create or replace function public.espejo_crear_llave(p_nombre text default '')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_llave text;
begin
  if v_uid is null then
    raise exception 'Necesitas iniciar sesión en HQ';
  end if;
  v_llave := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.espejo_llaves (llave_hash, usuario, nombre)
  values (encode(sha256(convert_to(v_llave, 'UTF8')), 'hex'), v_uid, left(coalesce(p_nombre, ''), 60));
  return v_llave;
end;
$$;

-- La extensión sube (o actualiza) un partido. «datos» se FUSIONA con lo anterior (clave a clave), así
-- lo leído en otra pestaña (alineaciones, H2H…) no se pierde.
create or replace function public.espejo_subir(p_llave text, p_partido jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(convert_to(coalesce(p_llave, ''), 'UTF8')), 'hex');
  v_uid uuid;
  v_fuente text := p_partido ->> 'fuente';
  v_pid text := left(coalesce(p_partido ->> 'partido_id', ''), 40);
  v_id text;
  v_gl text := p_partido ->> 'goles_local';
  v_gv text := p_partido ->> 'goles_visitante';
  v_inicio text := p_partido ->> 'inicio';
begin
  select usuario into v_uid from public.espejo_llaves where llave_hash = v_hash and activa;
  if v_uid is null then
    raise exception 'Llave no válida' using errcode = '28000';
  end if;
  if octet_length(p_partido::text) > 500000 then
    raise exception 'Datos demasiado grandes';
  end if;
  if v_fuente is null or v_fuente not in ('flashscore', 'whoscored') or v_pid !~ '^[A-Za-z0-9_-]{3,40}$' then
    raise exception 'Partido no válido';
  end if;
  v_id := v_fuente || ':' || v_pid;

  insert into public.espejo_partidos as e
    (id, fuente, partido_id, url, liga, local, visitante, goles_local, goles_visitante,
     estado, fase, minuto, inicio, datos, actualizado, subido_por)
  values (
    v_id, v_fuente, v_pid,
    left(coalesce(p_partido ->> 'url', ''), 500),
    left(coalesce(p_partido ->> 'liga', ''), 200),
    left(coalesce(p_partido ->> 'local', ''), 120),
    left(coalesce(p_partido ->> 'visitante', ''), 120),
    case when v_gl ~ '^[0-9]{1,3}$' then v_gl::int end,
    case when v_gv ~ '^[0-9]{1,3}$' then v_gv::int end,
    left(coalesce(p_partido ->> 'estado', ''), 60),
    case when p_partido ->> 'fase' in ('por_empezar', 'en_vivo', 'descanso', 'final', 'aplazado')
         then p_partido ->> 'fase' else 'desconocida' end,
    left(coalesce(p_partido ->> 'minuto', ''), 20),
    case when v_inicio ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+(Z|[+-][0-9:]+)$' then v_inicio::timestamptz end,
    case when jsonb_typeof(p_partido -> 'datos') = 'object' then p_partido -> 'datos' else '{}'::jsonb end,
    now(), v_uid
  )
  on conflict (id) do update set
    url = case when excluded.url <> '' then excluded.url else e.url end,
    liga = case when excluded.liga <> '' then excluded.liga else e.liga end,
    local = case when excluded.local <> '' then excluded.local else e.local end,
    visitante = case when excluded.visitante <> '' then excluded.visitante else e.visitante end,
    goles_local = coalesce(excluded.goles_local, e.goles_local),
    goles_visitante = coalesce(excluded.goles_visitante, e.goles_visitante),
    estado = case when excluded.estado <> '' then excluded.estado else e.estado end,
    fase = case when excluded.fase <> 'desconocida' then excluded.fase else e.fase end,
    minuto = excluded.minuto,
    inicio = coalesce(excluded.inicio, e.inicio),
    datos = e.datos || excluded.datos,
    actualizado = now(),
    subido_por = excluded.subido_por;

  update public.espejo_llaves set ultima_vez = now() where llave_hash = v_hash;

  -- Limpieza de vez en cuando: partidos sin tocar en 14 días.
  if random() < 0.02 then
    delete from public.espejo_partidos where actualizado < now() - interval '14 days';
  end if;

  return v_id;
end;
$$;

-- La extensión comprueba su llave (devuelve el nombre con el que se creó).
create or replace function public.espejo_probar(p_llave text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text;
begin
  select coalesce(nullif(nombre, ''), 'HQ') into v_nombre
  from public.espejo_llaves
  where llave_hash = encode(sha256(convert_to(coalesce(p_llave, ''), 'UTF8')), 'hex') and activa;
  if v_nombre is null then
    raise exception 'Llave no válida' using errcode = '28000';
  end if;
  return v_nombre;
end;
$$;

revoke all on function public.espejo_probar(text) from public;
grant execute on function public.espejo_probar(text) to anon, authenticated;
revoke all on function public.espejo_crear_llave(text) from public, anon;
grant execute on function public.espejo_crear_llave(text) to authenticated;
revoke all on function public.espejo_subir(text, jsonb) from public;
grant execute on function public.espejo_subir(text, jsonb) to anon, authenticated;

-- Realtime: HQ ve los cambios al instante.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'espejo_partidos'
  ) then
    alter publication supabase_realtime add table public.espejo_partidos;
  end if;
end;
$$;
