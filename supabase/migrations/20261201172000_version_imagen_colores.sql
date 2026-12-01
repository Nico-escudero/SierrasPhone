-- Al reemplazar una foto se sube a la misma ruta ({marca}/{modelo}/{color}.ext), y el navegador/CDN
-- seguían mostrando la vieja (cache de 1 h). imagen_actualizada se usa como ?v= en la URL pública,
-- así cada reemplazo genera una URL nueva.

alter table public.modelo_colores add column imagen_actualizada timestamptz;

comment on column public.modelo_colores.imagen_actualizada is 'Cuándo se subió la foto actual. Se agrega como ?v= a la URL para saltear la cache.';

-- Las fotos ya subidas: versión = ahora, para que se vea la última
update public.modelo_colores set imagen_actualizada = now() where imagen_path is not null;

-- La vista expone la versión (columna nueva al final: create or replace lo permite)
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
  c.imagen_actualizada
from public.productos p
join public.modelos m on m.id = p.modelo_id
join public.modelo_colores c on c.id = p.color_id
where p.visible = true
  and p.cantidad > 0
  and m.activo = true;
