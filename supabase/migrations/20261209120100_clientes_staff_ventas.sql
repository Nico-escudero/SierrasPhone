-- Gestión del local: clientes, staff y ventas. Todo es privado: solo admins (RLS).

-- ---------------------------------------------------------------------------
-- actualizado_en automático
-- ---------------------------------------------------------------------------
create or replace function public.tocar_actualizado_en()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
create table public.clientes (
  id             uuid primary key default gen_random_uuid(),
  dni            text not null check (dni ~ '^[0-9]{6,9}$'),
  nombre         text not null check (btrim(nombre) <> ''),
  celular        text,
  instagram      text,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint clientes_dni_key unique (dni)
);

comment on table public.clientes is 'Clientes del local. nombre = nombre y apellido.';
comment on column public.clientes.instagram is 'Usuario sin @';

create trigger clientes_actualizado_en
before update on public.clientes
for each row execute function public.tocar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Staff
-- ---------------------------------------------------------------------------
create table public.staff (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (btrim(nombre) <> ''),
  rol            text not null check (rol in ('Dueño', 'Empleado')),
  imagen_path    text,
  -- Usuario del panel que corresponde a esta persona (para mostrar su nombre y foto al iniciar sesión)
  user_id        uuid unique references auth.users (id) on delete set null,
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

comment on column public.staff.imagen_path is 'Ruta dentro del bucket "staff"';

create trigger staff_actualizado_en
before update on public.staff
for each row execute function public.tocar_actualizado_en();

-- ---------------------------------------------------------------------------
-- Ventas
-- ---------------------------------------------------------------------------
create table public.ventas (
  id                  uuid primary key default gen_random_uuid(),
  numero              bigint generated always as identity unique,
  estado              text not null default 'publicada' check (estado in ('publicada', 'borrador')),
  fecha               timestamptz, -- null = sin fecha (se usa creado_en)
  cliente_id          uuid references public.clientes (id) on delete set null,
  vendedor_id         uuid references public.staff (id) on delete set null,
  comision            numeric(14, 2) not null default 0 check (comision >= 0),
  comision_moneda     text not null default 'USD' check (comision_moneda in ('USD', 'ARS')),
  tc_dolar            numeric(14, 2) check (tc_dolar > 0),
  total_usd           numeric(14, 2) not null default 0 check (total_usd >= 0),
  total_ars           numeric(16, 2),
  observaciones       text,
  instrucciones_pickup text,
  notas_internas      text,
  creado_por          uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now()
);

comment on column public.ventas.tc_dolar is 'Tipo de cambio (ARS por USD) usado al registrar la venta';

create index ventas_cliente_id_idx on public.ventas (cliente_id);
create index ventas_vendedor_id_idx on public.ventas (vendedor_id);
create index ventas_fecha_idx on public.ventas ((coalesce(fecha, creado_en)) desc);

create trigger ventas_actualizado_en
before update on public.ventas
for each row execute function public.tocar_actualizado_en();

create table public.venta_items (
  id           uuid primary key default gen_random_uuid(),
  venta_id     uuid not null references public.ventas (id) on delete cascade,
  producto_id  uuid references public.productos (id) on delete set null,
  descripcion  text not null check (btrim(descripcion) <> ''), -- copia: queda aunque el producto cambie o se borre
  codigo_serie text,
  precio       numeric(14, 2) not null check (precio >= 0),
  moneda       text not null default 'USD' check (moneda in ('USD', 'ARS')),
  cantidad     int not null default 1 check (cantidad > 0),
  orden        int not null default 0
);

create index venta_items_venta_id_idx on public.venta_items (venta_id);
create index venta_items_producto_id_idx on public.venta_items (producto_id);

create table public.venta_pagos (
  id       uuid primary key default gen_random_uuid(),
  venta_id uuid not null references public.ventas (id) on delete cascade,
  metodo   text not null check (metodo in ('Efectivo', 'Efectivo USD', 'Transferencia', 'USDT')),
  moneda   text not null check (moneda in ('ARS', 'USD', 'USDT')),
  monto    numeric(16, 2) not null check (monto > 0)
);

create index venta_pagos_venta_id_idx on public.venta_pagos (venta_id);

-- ---------------------------------------------------------------------------
-- RLS: solo admins
-- ---------------------------------------------------------------------------
alter table public.clientes    enable row level security;
alter table public.staff       enable row level security;
alter table public.ventas      enable row level security;
alter table public.venta_items enable row level security;
alter table public.venta_pagos enable row level security;

create policy "clientes: admin" on public.clientes
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "staff: admin" on public.staff
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "ventas: lectura admin" on public.ventas
  for select to authenticated using ((select public.is_admin()));
create policy "ventas: alta admin" on public.ventas
  for insert to authenticated with check ((select public.is_admin()));
create policy "ventas: edición admin" on public.ventas
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
-- Solo se borran borradores (una venta publicada ya descontó stock)
create policy "ventas: borrar borradores" on public.ventas
  for delete to authenticated using ((select public.is_admin()) and estado = 'borrador');

create policy "venta_items: admin" on public.venta_items
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "venta_pagos: admin" on public.venta_pagos
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.clientes, public.staff, public.ventas, public.venta_items, public.venta_pagos from anon;
revoke truncate on public.clientes, public.staff, public.ventas, public.venta_items, public.venta_pagos from authenticated;

-- ---------------------------------------------------------------------------
-- Publicar una venta: pasa a "publicada" y descuenta el stock (todo o nada)
-- ---------------------------------------------------------------------------
create or replace function public.publicar_venta(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  if not (select public.is_admin()) then
    raise exception 'No tenés permiso para registrar ventas' using errcode = '42501';
  end if;

  update public.ventas set estado = 'publicada' where id = p_id and estado = 'borrador';
  if not found then
    raise exception 'La venta no existe o ya estaba publicada' using errcode = 'check_violation';
  end if;

  for r in
    select producto_id, sum(cantidad)::int as n, min(descripcion) as d
    from public.venta_items
    where venta_id = p_id and producto_id is not null
    group by producto_id
  loop
    update public.productos set cantidad = cantidad - r.n
    where id = r.producto_id and cantidad >= r.n;
    if not found then
      raise exception 'No hay stock suficiente de %', r.d using errcode = 'check_violation';
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Registrar una venta completa (cabecera + productos + pagos) en una sola transacción.
-- p_venta: { estado, fecha, cliente_id, vendedor_id, comision, comision_moneda, tc_dolar,
--            observaciones, instrucciones_pickup, notas_internas }
-- p_items: [{ producto_id, descripcion, codigo_serie, precio, moneda, cantidad }]
-- p_pagos: [{ metodo, moneda, monto }]
-- Los totales se calculan acá, no se confía en los del navegador.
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
  v_tc     numeric := nullif(p_venta ->> 'tc_dolar', '')::numeric;
  v_total  numeric := 0;
  it       jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'No tenés permiso para registrar ventas' using errcode = '42501';
  end if;
  if v_estado not in ('publicada', 'borrador') then
    raise exception 'Estado de venta no válido' using errcode = 'check_violation';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agregá al menos un producto al carrito' using errcode = 'check_violation';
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

  insert into public.ventas (
    estado, fecha, cliente_id, vendedor_id, comision, comision_moneda, tc_dolar,
    total_usd, total_ars, observaciones, instrucciones_pickup, notas_internas
  ) values (
    'borrador',
    nullif(p_venta ->> 'fecha', '')::timestamptz,
    nullif(p_venta ->> 'cliente_id', '')::uuid,
    nullif(p_venta ->> 'vendedor_id', '')::uuid,
    coalesce(nullif(p_venta ->> 'comision', '')::numeric, 0),
    coalesce(nullif(p_venta ->> 'comision_moneda', ''), 'USD'),
    v_tc,
    round(v_total, 2),
    case when v_tc is null then null else round(v_total * v_tc, 2) end,
    nullif(btrim(p_venta ->> 'observaciones'), ''),
    nullif(btrim(p_venta ->> 'instrucciones_pickup'), ''),
    nullif(btrim(p_venta ->> 'notas_internas'), '')
  )
  returning id into v_id;

  insert into public.venta_items (venta_id, producto_id, descripcion, codigo_serie, precio, moneda, cantidad, orden)
  select v_id,
         nullif(e ->> 'producto_id', '')::uuid,
         e ->> 'descripcion',
         nullif(btrim(e ->> 'codigo_serie'), ''),
         (e ->> 'precio')::numeric,
         coalesce(nullif(e ->> 'moneda', ''), 'USD'),
         (e ->> 'cantidad')::int,
         (o - 1)::int
  from jsonb_array_elements(p_items) with ordinality as t (e, o);

  insert into public.venta_pagos (venta_id, metodo, moneda, monto)
  select v_id, e ->> 'metodo', e ->> 'moneda', (e ->> 'monto')::numeric
  from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb)) as e;

  if v_estado = 'publicada' then
    perform public.publicar_venta(v_id);
  end if;

  return v_id;
end;
$$;

revoke execute on function public.publicar_venta(uuid) from public, anon;
revoke execute on function public.registrar_venta(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.publicar_venta(uuid) to authenticated;
grant execute on function public.registrar_venta(jsonb, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Bucket "staff": fotos del personal. Público por URL (sin listado), escritura solo admins.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff', 'staff', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "staff: admin lee objetos" on storage.objects
  for select to authenticated
  using (bucket_id = 'staff' and (select public.is_admin()));

create policy "staff: admin sube" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'staff' and (select public.is_admin()));

create policy "staff: admin reemplaza" on storage.objects
  for update to authenticated
  using (bucket_id = 'staff' and (select public.is_admin()))
  with check (bucket_id = 'staff' and (select public.is_admin()));

create policy "staff: admin borra" on storage.objects
  for delete to authenticated
  using (bucket_id = 'staff' and (select public.is_admin()));
