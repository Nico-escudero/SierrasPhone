-- Borra SOLO los datos de ejemplo:
--   * ventas con notas_internas = 'DEMO' (productos, pagos e historial se borran en cascada)
--   * egresos con notas = 'DEMO' y reservas con etiqueta = 'demo'
--   * clientes de ejemplo (DNI 99000001 a 99000005) que no tengan ventas reales
-- No toca stock, inventario ni staff.
delete from public.ventas where notas_internas = 'DEMO';
delete from public.egresos where notas = 'DEMO';
delete from public.reservas where etiqueta = 'demo';
delete from public.clientes where dni between '99000001' and '99000005'
  and not exists (select 1 from public.ventas v where v.cliente_id = clientes.id);
