-- ============================================================================
-- HeadQuarters — Cola privada de órdenes de boleto para el Asistente Playwright
-- (KingDeportes). Cada usuario ve y crea únicamente sus propias órdenes (RLS).
-- El asistente local en la PC/Mac del usuario usa service_role para preparar
-- el boleto y NUNCA pulsa el botón final de realizar apuesta.
-- ============================================================================

create table if not exists public.ordenes_boleto (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  usuario_nombre text not null default '',
  senal_id uuid references public.senales_hq(id) on delete set null,
  casa text not null default 'KingDeportes',
  evento text not null,
  seleccion text not null,
  deporte text,
  cuota_esperada numeric,
  monto numeric not null check (monto > 0),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_proceso', 'listo_para_confirmar', 'completada', 'cancelada', 'error')),
  cuota_encontrada text,
  mensaje_estado text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_ordenes_boleto_usuario_estado
  on public.ordenes_boleto (usuario_id, estado, creado_en desc);

alter table public.ordenes_boleto enable row level security;

drop policy if exists "Usuario ve sus ordenes de boleto" on public.ordenes_boleto;
create policy "Usuario ve sus ordenes de boleto"
  on public.ordenes_boleto for select
  to authenticated
  using (auth.uid() = usuario_id);

drop policy if exists "Usuario crea sus ordenes de boleto" on public.ordenes_boleto;
create policy "Usuario crea sus ordenes de boleto"
  on public.ordenes_boleto for insert
  to authenticated
  with check (auth.uid() = usuario_id and estado = 'pendiente');

drop policy if exists "Usuario actualiza sus ordenes de boleto" on public.ordenes_boleto;
create policy "Usuario actualiza sus ordenes de boleto"
  on public.ordenes_boleto for update
  to authenticated
  using (auth.uid() = usuario_id)
  with check (auth.uid() = usuario_id);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ordenes_boleto'
  ) then
    alter publication supabase_realtime add table public.ordenes_boleto;
  end if;
end $$;
