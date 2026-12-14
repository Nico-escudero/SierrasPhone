-- Borra la demo de fundas: sus productos y la plantilla "Funda de silicona" (los colores caen en cascada).
-- Si ya tiene ventas registradas o productos que no son DEMO, el borrado de la plantilla falla: desactivala en su lugar.
-- Las fotos subidas quedan en el bucket "modelos" (apple/funda-de-silicona/...): borrarlas a mano si hace falta.
delete from public.productos
where notas = 'DEMO'
  and modelo_id in (select id from public.modelos where marca = 'Apple' and nombre = 'Funda de silicona');

delete from public.modelos where marca = 'Apple' and nombre = 'Funda de silicona';
