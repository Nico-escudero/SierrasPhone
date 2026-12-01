-- Productos de EJEMPLO para probar el catálogo.
-- Correr en Supabase > SQL Editor. Todos quedan marcados con notas = 'DEMO'.
-- Para borrarlos: borrar_productos_demo.sql

insert into public.productos (modelo_id, color_id, capacidad, condicion, bateria, estado_estetico, cantidad, destacado, notas)
select m.id, c.id, v.capacidad, v.condicion, v.bateria, v.estado, v.cantidad, v.destacado, 'DEMO'
from (values
  -- nuevos: se agrupan en una tarjeta por modelo
  ('iPhone 17 Pro', 'Plata',           '256 GB', 'Nuevo', null::int, null::text, 2, true),
  ('iPhone 17 Pro', 'Naranja cósmico', '256 GB', 'Nuevo', null,      null,       1, false),
  ('iPhone 17 Pro', 'Azul profundo',   '512 GB', 'Nuevo', null,      null,       1, false),
  ('iPhone 17',     'Lavanda',         '256 GB', 'Nuevo', null,      null,       3, false),
  ('iPhone 16e',    'Blanco',          '128 GB', 'Nuevo', null,      null,       2, false),
  ('MacBook Air 13" M4', 'Celeste',    '256 GB', 'Nuevo', null,      null,       1, true),
  ('AirPods Pro 3', 'Blanco',          null,     'Nuevo', null,      null,       4, false),
  ('Cargador USB-C 20 W', 'Blanco',    null,     'Nuevo', null,      null,      10, false),
  -- usados: una tarjeta por unidad
  ('iPhone 15 Pro', 'Titanio natural', '256 GB', 'Usado', 87,        'Muy bueno', 1, true),
  ('iPhone 14',     'Medianoche',      '128 GB', 'Usado', 91,        'Excelente', 1, false),
  ('iPhone 13',     'Azul',            '128 GB', 'Usado', 79,        'Con detalles', 1, false)
) as v (modelo, color, capacidad, condicion, bateria, estado, cantidad, destacado)
join public.modelos m on m.nombre = v.modelo
join public.modelo_colores c on c.modelo_id = m.id and c.nombre = v.color;
