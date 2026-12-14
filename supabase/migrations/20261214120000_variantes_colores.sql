-- Colores por variante (ej. la plantilla "Funda de silicona" con varios iPhone adentro)
--
--   * modelos.capacidades se reutiliza como lista de variantes ("iPhone 15", "iPhone 16"...).
--   * modelo_colores.variante dice a qué variante pertenece el color.
--     Vacío = el color vale para todo el modelo (así siguen funcionando todas las plantillas actuales).
--   * productos.capacidad guarda la variante elegida, y el trigger controla que el color sea de esa variante.

alter table public.modelo_colores add column variante text
  check (variante is null or btrim(variante) <> '');

comment on column public.modelo_colores.variante is
  'Variante a la que pertenece el color (uno de modelos.capacidades). Null = vale para todo el modelo.';

-- El mismo nombre de color ("Negro") puede repetirse en distintas variantes
alter table public.modelo_colores drop constraint modelo_colores_modelo_nombre_key;
alter table public.modelo_colores
  add constraint modelo_colores_modelo_variante_nombre_key unique nulls not distinct (modelo_id, variante, nombre);

-- ---------------------------------------------------------------------------
-- Validación de productos: además, el color tiene que ser de la variante elegida
-- ---------------------------------------------------------------------------
create or replace function public.productos_validar()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_capacidades text[];
  v_variante text;
begin
  select c.variante into v_variante
  from public.modelo_colores c
  where c.id = new.color_id and c.modelo_id = new.modelo_id;

  if not found then
    raise exception 'El color elegido no pertenece al modelo'
      using errcode = 'check_violation';
  end if;

  select m.capacidades into v_capacidades
  from public.modelos m where m.id = new.modelo_id;

  if coalesce(cardinality(v_capacidades), 0) = 0 then
    -- modelo sin capacidades (accesorios): la capacidad va vacía
    if new.capacidad is not null then
      raise exception 'Este modelo no tiene capacidades'
        using errcode = 'check_violation';
    end if;
  elsif new.capacidad is null or not (new.capacidad = any (v_capacidades)) then
    raise exception 'La capacidad "%" no existe para este modelo', coalesce(new.capacidad, '')
      using errcode = 'check_violation';
  end if;

  if v_variante is not null and v_variante is distinct from new.capacidad then
    raise exception 'El color elegido es de "%", no de "%"', v_variante, coalesce(new.capacidad, '')
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' then
    new.actualizado_en := now();
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- La vista expone la variante del color (columna nueva al final)
-- ---------------------------------------------------------------------------
create or replace view public.productos_tienda
with (security_invoker = true) as
select
  p.id              as producto_id,
  m.id              as modelo_id,
  m.marca,
  m.nombre,
  m.categoria,
  m.specs,
  c.id              as color_id,
  c.nombre          as color,
  c.hex,
  c.imagen_path,
  c.orden           as color_orden,
  p.capacidad,
  p.condicion,
  p.bateria,
  p.estado_estetico,
  p.destacado,
  p.creado_en,
  c.imagen_actualizada,
  c.variante        as color_variante
from public.productos p
join public.modelos m on m.id = p.modelo_id
join public.modelo_colores c on c.id = p.color_id
where p.visible = true
  and p.cantidad > 0
  and m.activo = true;
