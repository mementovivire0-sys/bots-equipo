-- HQ Espejo · pedidos del Analista (dashboard v0.18.0)
-- El Analista de apuestas (con su clave service_role) deja aquí «quiero Lyon vs Union SG».
-- La extensión HQ Espejo (con su llave, ver espejo_hq.sql) toma uno, lo busca en Flashscore en una
-- pestaña de fondo del Chrome de Rafa y lo marca listo con el id de espejo_partidos.
-- Correr DESPUÉS de espejo_hq.sql. Se puede correr varias veces.

create table if not exists public.espejo_pedidos (
  id bigint generated always as identity primary key,
  local text not null,
  visitante text not null,
  inicio timestamptz,
  liga text not null default '',
  estado text not null default 'pendiente',   -- pendiente | buscando | listo | no_encontrado | error | caducado
  partido text not null default '',            -- id en espejo_partidos (flashscore:XXXX) cuando está listo
  nota text not null default '',
  pedido_por text not null default '',
  creado timestamptz not null default now(),
  tomado timestamptz,
  terminado timestamptz
);
create index if not exists espejo_pedidos_estado_idx on public.espejo_pedidos (estado, creado);
alter table public.espejo_pedidos enable row level security;
drop policy if exists "espejo pedidos: leer con sesión" on public.espejo_pedidos;
create policy "espejo pedidos: leer con sesión" on public.espejo_pedidos for select to authenticated using (true);

-- La extensión toma el pedido más viejo (de los últimos 10 min). Uno a la vez por llave válida.
create or replace function public.espejo_tomar_pedido(p_llave text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ok boolean;
  v_p public.espejo_pedidos;
begin
  select true into v_ok from public.espejo_llaves
   where llave_hash = encode(sha256(convert_to(coalesce(p_llave, ''), 'UTF8')), 'hex') and activa;
  if v_ok is null then raise exception 'Llave no válida' using errcode = '28000'; end if;
  update public.espejo_pedidos set estado = 'caducado', terminado = now()
   where estado = 'pendiente' and creado < now() - interval '10 minutes';
  update public.espejo_pedidos set estado = 'error', nota = 'sin respuesta de la extensión', terminado = now()
   where estado = 'buscando' and tomado < now() - interval '4 minutes';
  select * into v_p from public.espejo_pedidos
   where estado = 'pendiente' order by creado limit 1 for update skip locked;
  if v_p.id is null then return null; end if;
  update public.espejo_pedidos set estado = 'buscando', tomado = now() where id = v_p.id;
  return jsonb_build_object('id', v_p.id, 'local', v_p.local, 'visitante', v_p.visitante,
                            'inicio', v_p.inicio, 'liga', v_p.liga);
end; $$;

create or replace function public.espejo_cerrar_pedido(p_llave text, p_id bigint, p_estado text, p_partido text default '', p_nota text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  select true into v_ok from public.espejo_llaves
   where llave_hash = encode(sha256(convert_to(coalesce(p_llave, ''), 'UTF8')), 'hex') and activa;
  if v_ok is null then raise exception 'Llave no válida' using errcode = '28000'; end if;
  if p_estado not in ('listo', 'no_encontrado', 'error') then raise exception 'Estado no válido'; end if;
  if coalesce(p_partido, '') <> '' and p_partido !~ '^flashscore:[A-Za-z0-9_-]{3,40}$' then raise exception 'Partido no válido'; end if;
  update public.espejo_pedidos
     set estado = p_estado, partido = coalesce(p_partido, ''), nota = left(coalesce(p_nota, ''), 200), terminado = now()
   where id = p_id and estado = 'buscando';
  delete from public.espejo_pedidos where creado < now() - interval '7 days';
  return p_estado;
end; $$;

revoke all on function public.espejo_tomar_pedido(text) from public;
grant execute on function public.espejo_tomar_pedido(text) to anon, authenticated;
revoke all on function public.espejo_cerrar_pedido(text, bigint, text, text, text) from public;
grant execute on function public.espejo_cerrar_pedido(text, bigint, text, text, text) to anon, authenticated;
