-- DEMO: plantilla "Funda de silicona" con colores por modelo de iPhone, más algunas fundas en stock.
-- Requiere la migración 20261214120000_variantes_colores.sql.
-- Correr en Supabase > SQL Editor. Las fotos se cargan después desde el panel (Plantillas > Funda de silicona).
-- Para borrarla: borrar_fundas_demo.sql

-- 1) Plantilla: las "capacidades" son los modelos compatibles
insert into public.modelos (marca, nombre, categoria, capacidades, specs)
values (
  'Apple',
  'Funda de silicona',
  'Accesorios',
  array['iPhone 15', 'iPhone 16', 'iPhone 16 Pro', 'iPhone 17 Pro'],
  array['Silicona con interior de microfibra', 'Compatible con MagSafe']
);

-- 2) Colores de cada modelo compatible (variante)
insert into public.modelo_colores (modelo_id, variante, nombre, hex, orden)
select m.id, v.variante, v.nombre, v.hex, v.orden
from (values
  ('iPhone 15',     'Negro',            '#1C1C1E',  1),
  ('iPhone 15',     'Rosa claro',       '#F4C9CF',  2),
  ('iPhone 15',     'Azul tormenta',    '#4A5A72',  3),
  ('iPhone 15',     'Menta suave',      '#BFDCCB',  4),
  ('iPhone 16',     'Negro',            '#1C1C1E',  5),
  ('iPhone 16',     'Lila',             '#C8B6E2',  6),
  ('iPhone 16',     'Fucsia',           '#D6457C',  7),
  ('iPhone 16',     'Verde lago',       '#3F8F86',  8),
  ('iPhone 16 Pro', 'Negro',            '#1C1C1E',  9),
  ('iPhone 16 Pro', 'Arena',            '#D8C7A8', 10),
  ('iPhone 16 Pro', 'Azul estrella',    '#2E3D5B', 11),
  ('iPhone 17 Pro', 'Negro',            '#1C1C1E', 12),
  ('iPhone 17 Pro', 'Naranja cósmico',  '#E8742E', 13),
  ('iPhone 17 Pro', 'Azul profundo',    '#2B3A55', 14),
  ('iPhone 17 Pro', 'Gris niebla',      '#A8ADB2', 15)
) as v (variante, nombre, hex, orden)
join public.modelos m on m.marca = 'Apple' and m.nombre = 'Funda de silicona';

-- 3) Stock de ejemplo (notas = 'DEMO'): capacidad = modelo compatible
insert into public.productos (modelo_id, color_id, capacidad, condicion, cantidad, notas)
select m.id, c.id, v.variante, 'Nuevo', v.cantidad, 'DEMO'
from (values
  ('iPhone 15',     'Negro',           3),
  ('iPhone 15',     'Rosa claro',      2),
  ('iPhone 16',     'Negro',           4),
  ('iPhone 16',     'Lila',            1),
  ('iPhone 16',     'Verde lago',      2),
  ('iPhone 16 Pro', 'Arena',           2),
  ('iPhone 17 Pro', 'Negro',           5),
  ('iPhone 17 Pro', 'Naranja cósmico', 2),
  ('iPhone 17 Pro', 'Azul profundo',   1)
) as v (variante, color, cantidad)
join public.modelos m on m.marca = 'Apple' and m.nombre = 'Funda de silicona'
join public.modelo_colores c on c.modelo_id = m.id and c.variante = v.variante and c.nombre = v.color;
