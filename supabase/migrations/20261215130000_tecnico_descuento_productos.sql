-- Productos: servicio técnico y precio con descuento.
--   * en_tecnico / tecnico_desde: la unidad está en el técnico (módulo "Servicio técnico" del panel).
--     El motivo va en las notas internas. tecnico_desde lo completa un trigger al mandarlo.
--     Se leen directo desde el panel (grant de SELECT por columna a authenticated, no a anon).
--   * precio_descuento: precio final con descuento (misma moneda que el precio). Interno como el precio:
--     sin grant de SELECT; el panel lo lee con admin_datos_privados_productos().

alter table public.productos
  add column en_tecnico       boolean not null default false,
  add column tecnico_desde    timestamptz,
  add column precio_descuento numeric(14, 2) check (precio_descuento is null or precio_descuento >= 0);

comment on column public.productos.en_tecnico is 'La unidad está en el servicio técnico.';
comment on column public.productos.tecnico_desde is 'Desde cuándo está en el técnico (lo pone el trigger).';
comment on column public.productos.precio_descuento is 'Precio final con descuento, en precio_moneda. Interno: no se expone a la tienda.';

grant select (en_tecnico, tecnico_desde) on public.productos to authenticated;

-- tecnico_desde: se fija al mandarlo al técnico y se borra cuando vuelve
create or replace function public.productos_tecnico_desde()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.en_tecnico and (tg_op = 'INSERT' or not old.en_tecnico) then
    new.tecnico_desde := now();
  elsif not new.en_tecnico then
    new.tecnico_desde := null;
  end if;
  return new;
end;
$$;

create trigger productos_tecnico_desde
  before insert or update of en_tecnico on public.productos
  for each row execute function public.productos_tecnico_desde();

create index productos_en_tecnico_idx on public.productos (tecnico_desde) where en_tecnico;

-- Datos internos: suma precio_descuento
drop function if exists public.admin_datos_privados_productos();

create function public.admin_datos_privados_productos()
returns table (producto_id uuid, codigo_serie text, precio numeric, precio_moneda text, costo numeric, costo_moneda text,
               precio_descuento numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No tenés permiso para ver estos datos' using errcode = '42501';
  end if;
  return query select p.id, p.codigo_serie, p.precio, p.precio_moneda, p.costo, p.costo_moneda, p.precio_descuento
    from public.productos p;
end;
$$;

revoke execute on function public.admin_datos_privados_productos() from public, anon;
grant execute on function public.admin_datos_privados_productos() to authenticated;
