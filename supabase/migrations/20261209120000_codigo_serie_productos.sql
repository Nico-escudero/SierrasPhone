-- Código de serie (IMEI / número de serie) de cada unidad del inventario.
-- Es un dato interno: solo lo ve el panel, nunca la tienda.
--   * anon ya tiene SELECT por columnas (ver 20261201160400) y esta columna no se le otorga.
--   * authenticated pasa a tener SELECT por columnas, sin codigo_serie.
--   * El panel lo lee con admin_series_productos() (solo admins).
--   * La vista productos_tienda no lo incluye.
-- OJO: si en el futuro se agrega otra columna a productos, hay que otorgarla a mano a anon/authenticated.

alter table public.productos add column codigo_serie text;

alter table public.productos
  add constraint productos_codigo_serie_key unique (codigo_serie),
  add constraint productos_codigo_serie_check check (codigo_serie is null or btrim(codigo_serie) <> '');

comment on column public.productos.codigo_serie is
  'IMEI o número de serie. Interno: no se expone a la tienda. Obligatorio según producto_requiere_serie().';

-- ---------------------------------------------------------------------------
-- Productos ya cargados sin código: uno aleatorio de 12 dígitos, sin repetir.
-- Se apaga el trigger de validación para no tocar actualizado_en ni ningún otro dato.
-- ---------------------------------------------------------------------------
alter table public.productos disable trigger productos_validar;

do $$
declare
  r record;
  v text;
begin
  for r in select id from public.productos where codigo_serie is null loop
    loop
      v := (100000000000 + floor(random() * 900000000000))::bigint::text;
      exit when not exists (select 1 from public.productos where codigo_serie = v);
    end loop;
    update public.productos set codigo_serie = v where id = r.id;
  end loop;
end
$$;

alter table public.productos enable trigger productos_validar;

-- ---------------------------------------------------------------------------
-- ¿Qué productos necesitan código de serie?
-- Celulares, usados, tablets, compus, AirPods y cables/cargadores Apple.
-- No: fundas, JBL ni otras categorías.
-- (Espejo en el panel: src/app/admin/serie.ts — mantener las dos iguales)
-- ---------------------------------------------------------------------------
create or replace function public.producto_requiere_serie(p_modelo_id uuid, p_condicion text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(p_condicion = 'Usado', false) or exists (
    select 1
    from public.modelos m
    where m.id = p_modelo_id
      and (
        lower(m.categoria) in ('iphone', 'celulares', 'ipad', 'tablet', 'tablets', 'mac', 'compus')
        or m.nombre ilike '%airpods%'
        or (
          m.marca = 'Apple'
          and lower(m.categoria) = 'accesorios'
          and (m.nombre ilike '%cable%' or m.nombre ilike '%cargador%')
          and m.nombre not ilike '%funda%'
        )
      )
  );
$$;

create or replace function public.productos_validar_serie()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.codigo_serie := nullif(upper(btrim(new.codigo_serie)), '');
  if new.codigo_serie is null and public.producto_requiere_serie(new.modelo_id, new.condicion) then
    raise exception 'Falta el código de serie: es obligatorio para este producto'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger productos_validar_serie
before insert or update of codigo_serie, modelo_id, condicion on public.productos
for each row execute function public.productos_validar_serie();

-- ---------------------------------------------------------------------------
-- Privilegios: authenticated deja de leer codigo_serie directamente
-- ---------------------------------------------------------------------------
revoke select on public.productos from authenticated;
grant select (id, modelo_id, color_id, capacidad, condicion, bateria, estado_estetico, cantidad,
              destacado, visible, notas, creado_en, actualizado_en)
  on public.productos to authenticated;

-- Lectura de los códigos para el panel (solo admins)
create or replace function public.admin_series_productos()
returns table (producto_id uuid, codigo_serie text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'No tenés permiso para ver los códigos de serie' using errcode = '42501';
  end if;
  return query select p.id, p.codigo_serie from public.productos p;
end;
$$;

revoke execute on function public.admin_series_productos() from public, anon;
grant execute on function public.admin_series_productos() to authenticated;
