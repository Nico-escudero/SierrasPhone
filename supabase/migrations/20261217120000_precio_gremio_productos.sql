-- Productos: precio para el gremio (mayorista).
--   * precio_gremio: precio para otros comercios, en precio_moneda. Null = no se ofrece al gremio.
--     Interno como el precio: sin grant de SELECT a anon ni authenticated; la vista productos_tienda no lo
--     incluye. El panel lo lee con admin_datos_privados_productos() (solo admins) y arma la "Lista Gremio".

alter table public.productos
  add column precio_gremio numeric(14, 2) check (precio_gremio is null or precio_gremio >= 0);

comment on column public.productos.precio_gremio is 'Precio para el gremio (mayorista), en precio_moneda. Null = no va en la lista del gremio. Interno: no se expone a la tienda.';

-- Datos internos: suma precio_gremio
drop function if exists public.admin_datos_privados_productos();

create function public.admin_datos_privados_productos()
returns table (producto_id uuid, codigo_serie text, precio numeric, precio_moneda text, costo numeric, costo_moneda text,
               precio_descuento numeric, precio_gremio numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No tenés permiso para ver estos datos' using errcode = '42501';
  end if;
  return query select p.id, p.codigo_serie, p.precio, p.precio_moneda, p.costo, p.costo_moneda, p.precio_descuento,
                      p.precio_gremio
    from public.productos p;
end;
$$;

revoke execute on function public.admin_datos_privados_productos() from public, anon;
grant execute on function public.admin_datos_privados_productos() to authenticated;
