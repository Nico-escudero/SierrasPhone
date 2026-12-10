-- Ventas: edición, costos (ganancia), canjes, historial de actividad, egresos y reservas.
--   * productos.costo / costo_moneda: interno, igual que precio (sin grant a anon ni authenticated;
--     el panel lo lee con admin_datos_privados_productos()).
--   * venta_items guarda copia de precio de lista, costo y categoría al momento de vender.
--   * venta_pagos suma el método "Canje" (equipo recibido como parte de pago) con su detalle.
--   * editar_venta(): corrige una venta en una transacción, devolviendo y volviendo a descontar stock.
--   * venta_historial: quién creó / editó / registró cada venta.
--   * egresos y reservas: tablas nuevas, solo admins.

-- ---------------------------------------------------------------------------
-- Costo de cada producto (privado)
-- ---------------------------------------------------------------------------
alter table public.productos
  add column costo        numeric(14, 2) check (costo is null or costo >= 0),
  add column costo_moneda text not null default 'USD' check (costo_moneda in ('USD', 'ARS'));

comment on column public.productos.costo is 'Costo de compra. Interno: no se expone a la tienda.';

drop function if exists public.admin_datos_privados_productos();

create function public.admin_datos_privados_productos()
returns table (producto_id uuid, codigo_serie text, precio numeric, precio_moneda text, costo numeric, costo_moneda text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No tenés permiso para ver estos datos' using errcode = '42501';
  end if;
  return query select p.id, p.codigo_serie, p.precio, p.precio_moneda, p.costo, p.costo_moneda from public.productos p;
end;
$$;

revoke execute on function public.admin_datos_privados_productos() from public, anon;
grant execute on function public.admin_datos_privados_productos() to authenticated;

-- ---------------------------------------------------------------------------
-- Copias en los productos vendidos
-- ---------------------------------------------------------------------------
alter table public.venta_items
  add column precio_lista numeric(14, 2) check (precio_lista is null or precio_lista >= 0),
  add column costo        numeric(14, 2) check (costo is null or costo >= 0),
  add column costo_moneda text not null default 'USD' check (costo_moneda in ('USD', 'ARS')),
  add column categoria    text;

-- ---------------------------------------------------------------------------
-- Pagos: método "Canje"
-- ---------------------------------------------------------------------------
alter table public.venta_pagos drop constraint venta_pagos_metodo_check;
alter table public.venta_pagos
  add constraint venta_pagos_metodo_check
  check (metodo in ('Efectivo', 'Efectivo USD', 'Transferencia', 'USDT', 'Canje'));
alter table public.venta_pagos add column detalle text;

-- ---------------------------------------------------------------------------
-- Historial de cada venta
-- ---------------------------------------------------------------------------
create table public.venta_historial (
  id         uuid primary key default gen_random_uuid(),
  venta_id   uuid not null references public.ventas (id) on delete cascade,
  accion     text not null,
  detalle    text,
  usuario_id uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en  timestamptz not null default now()
);

create index venta_historial_venta_id_idx on public.venta_historial (venta_id);
create index venta_historial_usuario_id_idx on public.venta_historial (usuario_id);

alter table public.venta_historial enable row level security;
create policy "venta_historial: lectura admin" on public.venta_historial
  for select to authenticated using ((select public.is_admin()));
create policy "venta_historial: alta admin" on public.venta_historial
  for insert to authenticated with check ((select public.is_admin()));
revoke all on public.venta_historial from anon;
revoke update, delete, truncate on public.venta_historial from authenticated;

-- Las ventas ya cargadas arrancan su historial con la creación
insert into public.venta_historial (venta_id, accion, detalle, usuario_id, creado_en)
select v.id, 'Orden creada', null, v.creado_por, v.creado_en from public.ventas v;

-- ---------------------------------------------------------------------------
-- Stock: descontar / devolver lo de una venta
-- ---------------------------------------------------------------------------
create or replace function public.venta_mover_stock(p_id uuid, p_signo int)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select producto_id, sum(cantidad)::int as n, min(descripcion) as d
    from public.venta_items
    where venta_id = p_id and producto_id is not null
    group by producto_id
  loop
    if p_signo > 0 then
      update public.productos set cantidad = cantidad + r.n where id = r.producto_id;
    else
      update public.productos set cantidad = cantidad - r.n where id = r.producto_id and cantidad >= r.n;
      if not found then
        raise exception 'No hay stock suficiente de %', r.d using errcode = 'check_violation';
      end if;
    end if;
  end loop;
end;
$$;

revoke execute on function public.venta_mover_stock(uuid, int) from public, anon;
grant execute on function public.venta_mover_stock(uuid, int) to authenticated;

create or replace function public.publicar_venta(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'No tenés permiso para registrar ventas' using errcode = '42501';
  end if;

  update public.ventas set estado = 'publicada' where id = p_id and estado = 'borrador';
  if not found then
    raise exception 'La venta no existe o ya estaba publicada' using errcode = 'check_violation';
  end if;

  perform public.venta_mover_stock(p_id, -1);
  insert into public.venta_historial (venta_id, accion, detalle) values (p_id, 'Venta registrada', 'Se descontó el stock');
end;
$$;

-- ---------------------------------------------------------------------------
-- Detalle de una venta (cabecera + productos + pagos). Uso interno de registrar/editar.
-- ---------------------------------------------------------------------------
create or replace function public.venta_cargar_detalle(p_id uuid, p_venta jsonb, p_items jsonb, p_pagos jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tc    numeric := nullif(p_venta ->> 'tc_dolar', '')::numeric;
  v_total numeric := 0;
  it      jsonb;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agregá al menos un producto al carrito' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb)) e
    where e ->> 'metodo' = 'Transferencia' and nullif(e ->> 'cuenta_id', '') is null
  ) then
    raise exception 'Elegí la cuenta de cada transferencia' using errcode = 'check_violation';
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    if (it ->> 'moneda') = 'ARS' then
      if v_tc is null or v_tc <= 0 then
        raise exception 'Falta el tipo de cambio para convertir los precios en pesos' using errcode = 'check_violation';
      end if;
      v_total := v_total + (it ->> 'precio')::numeric * (it ->> 'cantidad')::int / v_tc;
    else
      v_total := v_total + (it ->> 'precio')::numeric * (it ->> 'cantidad')::int;
    end if;
  end loop;

  update public.ventas set
    fecha                = nullif(p_venta ->> 'fecha', '')::timestamptz,
    cliente_id           = nullif(p_venta ->> 'cliente_id', '')::uuid,
    vendedor_id          = nullif(p_venta ->> 'vendedor_id', '')::uuid,
    comision             = coalesce(nullif(p_venta ->> 'comision', '')::numeric, 0),
    comision_moneda      = coalesce(nullif(p_venta ->> 'comision_moneda', ''), 'USD'),
    tc_dolar             = v_tc,
    total_usd            = round(v_total, 2),
    total_ars            = case when v_tc is null then null else round(v_total * v_tc, 2) end,
    observaciones        = nullif(btrim(p_venta ->> 'observaciones'), ''),
    instrucciones_pickup = nullif(btrim(p_venta ->> 'instrucciones_pickup'), ''),
    notas_internas       = nullif(btrim(p_venta ->> 'notas_internas'), '')
  where id = p_id;

  delete from public.venta_items where venta_id = p_id;
  delete from public.venta_pagos where venta_id = p_id;

  insert into public.venta_items (venta_id, producto_id, descripcion, codigo_serie, precio, moneda, cantidad, orden,
                                  precio_lista, costo, costo_moneda, categoria)
  select p_id,
         nullif(e ->> 'producto_id', '')::uuid,
         e ->> 'descripcion',
         nullif(btrim(e ->> 'codigo_serie'), ''),
         (e ->> 'precio')::numeric,
         coalesce(nullif(e ->> 'moneda', ''), 'USD'),
         (e ->> 'cantidad')::int,
         (o - 1)::int,
         nullif(e ->> 'precio_lista', '')::numeric,
         nullif(e ->> 'costo', '')::numeric,
         coalesce(nullif(e ->> 'costo_moneda', ''), 'USD'),
         nullif(btrim(e ->> 'categoria'), '')
  from jsonb_array_elements(p_items) with ordinality as t (e, o);

  insert into public.venta_pagos (venta_id, metodo, moneda, monto, cuenta_id, detalle)
  select p_id, e ->> 'metodo', e ->> 'moneda', (e ->> 'monto')::numeric,
         case when e ->> 'metodo' = 'Transferencia' then nullif(e ->> 'cuenta_id', '')::uuid end,
         nullif(btrim(e ->> 'detalle'), '')
  from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb)) as e;
end;
$$;

revoke execute on function public.venta_cargar_detalle(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.venta_cargar_detalle(uuid, jsonb, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Registrar (nueva) y editar (corregir) ventas
-- ---------------------------------------------------------------------------
create or replace function public.registrar_venta(p_venta jsonb, p_items jsonb, p_pagos jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id     uuid;
  v_estado text := coalesce(nullif(p_venta ->> 'estado', ''), 'publicada');
begin
  if not (select public.is_admin()) then
    raise exception 'No tenés permiso para registrar ventas' using errcode = '42501';
  end if;
  if v_estado not in ('publicada', 'borrador') then
    raise exception 'Estado de venta no válido' using errcode = 'check_violation';
  end if;

  insert into public.ventas (estado, total_usd) values ('borrador', 0) returning id into v_id;
  perform public.venta_cargar_detalle(v_id, p_venta, p_items, p_pagos);
  insert into public.venta_historial (venta_id, accion) values (v_id, 'Orden creada');

  if v_estado = 'publicada' then
    perform public.publicar_venta(v_id);
  end if;
  return v_id;
end;
$$;

create or replace function public.editar_venta(p_id uuid, p_venta jsonb, p_items jsonb, p_pagos jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_antes  text;
  v_estado text := coalesce(nullif(p_venta ->> 'estado', ''), 'publicada');
begin
  if not (select public.is_admin()) then
    raise exception 'No tenés permiso para editar ventas' using errcode = '42501';
  end if;
  if v_estado not in ('publicada', 'borrador') then
    raise exception 'Estado de venta no válido' using errcode = 'check_violation';
  end if;

  select estado into v_antes from public.ventas where id = p_id for update;
  if not found then
    raise exception 'La venta no existe' using errcode = 'check_violation';
  end if;

  -- Si ya había descontado stock, se devuelve antes de reemplazar los productos
  if v_antes = 'publicada' then
    perform public.venta_mover_stock(p_id, 1);
  end if;

  perform public.venta_cargar_detalle(p_id, p_venta, p_items, p_pagos);
  update public.ventas set estado = v_estado where id = p_id;

  if v_estado = 'publicada' then
    perform public.venta_mover_stock(p_id, -1);
  end if;

  insert into public.venta_historial (venta_id, accion, detalle)
  values (p_id, 'Venta editada',
          nullif(btrim(coalesce(p_venta ->> 'motivo', '')), ''));
end;
$$;

revoke execute on function public.registrar_venta(jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.editar_venta(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.registrar_venta(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.editar_venta(uuid, jsonb, jsonb, jsonb) to authenticated;


-- ---------------------------------------------------------------------------
-- Egresos del local (gastos)
-- ---------------------------------------------------------------------------
create table public.egresos (
  id         uuid primary key default gen_random_uuid(),
  fecha      timestamptz not null default now(),
  concepto   text not null check (btrim(concepto) <> ''),
  monto      numeric(16, 2) not null check (monto > 0),
  moneda     text not null default 'ARS' check (moneda in ('USD', 'ARS')),
  tc_dolar   numeric(14, 2) check (tc_dolar is null or tc_dolar > 0),
  notas      text,
  creado_por uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en  timestamptz not null default now(),
  check (moneda = 'USD' or tc_dolar is not null)
);

create index egresos_fecha_idx on public.egresos (fecha desc);
create index egresos_creado_por_idx on public.egresos (creado_por);

alter table public.egresos enable row level security;
create policy "egresos: admin" on public.egresos
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.egresos from anon;
revoke truncate on public.egresos from authenticated;

-- ---------------------------------------------------------------------------
-- Reservas: ayuda memoria del local (señas, pedidos, equipos a apartar)
-- ---------------------------------------------------------------------------
create table public.reservas (
  id             uuid primary key default gen_random_uuid(),
  fecha          timestamptz not null,
  titulo         text not null check (btrim(titulo) <> ''),
  cliente_id     uuid references public.clientes (id) on delete set null,
  descripcion    text,
  etiqueta       text,
  sena           numeric(16, 2) check (sena is null or sena > 0),
  sena_moneda    text not null default 'USD' check (sena_moneda in ('USD', 'ARS')),
  borrador       boolean not null default false,
  estado         text not null default 'pendiente' check (estado in ('pendiente', 'cumplida')),
  creado_por     uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index reservas_fecha_idx on public.reservas (fecha);
create index reservas_cliente_id_idx on public.reservas (cliente_id);
create index reservas_creado_por_idx on public.reservas (creado_por);

create trigger reservas_tocar before update on public.reservas
  for each row execute function public.tocar_actualizado_en();

alter table public.reservas enable row level security;
create policy "reservas: admin" on public.reservas
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.reservas from anon;
revoke truncate on public.reservas from authenticated;
