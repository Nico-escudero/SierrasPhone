-- Precio de cada unidad del inventario. Dato interno: lo usa el panel (stock y ventas), la tienda NO lo muestra.
--   * anon y authenticated tienen SELECT por columnas y estas columnas no se les otorgan.
--   * La vista productos_tienda no las incluye.
--   * El panel las lee con admin_datos_privados_productos() (solo admins), igual que el código de serie.

alter table public.productos
  add column precio        numeric(14, 2) check (precio is null or precio >= 0),
  add column precio_moneda text not null default 'USD' check (precio_moneda in ('USD', 'ARS'));

comment on column public.productos.precio is 'Precio de venta. Interno: no se expone a la tienda.';
comment on column public.productos.precio_moneda is 'Moneda del precio (USD o ARS).';

-- Reemplaza a admin_series_productos(): devuelve todos los datos internos de cada producto
drop function if exists public.admin_series_productos();

create or replace function public.admin_datos_privados_productos()
returns table (producto_id uuid, codigo_serie text, precio numeric, precio_moneda text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No tenés permiso para ver estos datos' using errcode = '42501';
  end if;
  return query select p.id, p.codigo_serie, p.precio, p.precio_moneda from public.productos p;
end;
$$;

revoke execute on function public.admin_datos_privados_productos() from public, anon;
grant execute on function public.admin_datos_privados_productos() to authenticated;
