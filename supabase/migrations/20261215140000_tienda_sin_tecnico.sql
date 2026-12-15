-- La tienda no muestra los equipos que están en el técnico. Cuando vuelven (en_tecnico = false)
-- reaparecen solos, respetando el "visible" que ya tenían.
-- La vista es security_invoker: anon necesita leer en_tecnico para que el filtro funcione.

grant select (en_tecnico) on public.productos to anon;

create or replace view public.productos_tienda
with (security_invoker = true)
as
select p.id as producto_id,
       m.id as modelo_id,
       m.marca,
       m.nombre,
       m.categoria,
       m.specs,
       c.id as color_id,
       c.nombre as color,
       c.hex,
       c.imagen_path,
       c.orden as color_orden,
       p.capacidad,
       p.condicion,
       p.bateria,
       p.estado_estetico,
       p.destacado,
       p.creado_en,
       c.imagen_actualizada,
       c.variante as color_variante
from public.productos p
join public.modelos m on m.id = p.modelo_id
join public.modelo_colores c on c.id = p.color_id
where p.visible = true and p.cantidad > 0 and m.activo = true and not p.en_tecnico;
