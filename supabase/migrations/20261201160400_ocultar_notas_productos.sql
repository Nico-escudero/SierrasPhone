-- Las notas de productos son internas: anon puede leer todas las columnas menos "notas".
-- (la vista productos_tienda no usa notas, así que la tienda no se ve afectada)
revoke select on public.productos from anon;
grant select (id, modelo_id, color_id, capacidad, condicion, bateria, estado_estetico, cantidad,
              destacado, visible, creado_en, actualizado_en)
  on public.productos to anon;
