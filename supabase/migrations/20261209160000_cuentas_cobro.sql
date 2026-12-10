-- Cuentas donde se cobran las transferencias. Cada pago por transferencia indica a qué cuenta entró.
-- Solo admins (RLS). Para sumar o desactivar cuentas, por ahora: SQL (insert / update activo = false).

create table public.cuentas_cobro (
  id        uuid primary key default gen_random_uuid(),
  nombre    text not null unique check (btrim(nombre) <> ''),
  activo    boolean not null default true,
  orden     int not null default 0,
  creado_en timestamptz not null default now()
);

comment on table public.cuentas_cobro is 'Cuentas para cobrar transferencias (banco / billetera y titular).';

insert into public.cuentas_cobro (nombre, orden) values
  ('Banco Galicia · Franco', 1),
  ('Banco BBVA · Fede', 2),
  ('MercadoPago · Fede (tarjeta de crédito)', 3),
  ('MercadoPago · Joaco', 4)
on conflict (nombre) do nothing;

alter table public.cuentas_cobro enable row level security;

create policy "cuentas_cobro: admin" on public.cuentas_cobro
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.cuentas_cobro from anon;
revoke truncate on public.cuentas_cobro from authenticated;

-- Pagos: a qué cuenta entró la transferencia
alter table public.venta_pagos
  add column cuenta_id uuid references public.cuentas_cobro (id) on delete restrict;

create index venta_pagos_cuenta_id_idx on public.venta_pagos (cuenta_id);

-- Obligatoria en transferencias nuevas (not valid: no revisa los pagos ya cargados)
alter table public.venta_pagos
  add constraint venta_pagos_transferencia_cuenta_check
  check (metodo <> 'Transferencia' or cuenta_id is not null) not valid;

-- registrar_venta: ahora guarda la cuenta de cada pago (p_pagos: [{ metodo, moneda, monto, cuenta_id }])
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

  insert into public.venta_pagos (venta_id, metodo, moneda, monto, cuenta_id)
  select v_id, e ->> 'metodo', e ->> 'moneda', (e ->> 'monto')::numeric,
         case when e ->> 'metodo' = 'Transferencia' then nullif(e ->> 'cuenta_id', '')::uuid end
  from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb)) as e;

  if v_estado = 'publicada' then
    perform public.publicar_venta(v_id);
  end if;

  return v_id;
end;
$$;
