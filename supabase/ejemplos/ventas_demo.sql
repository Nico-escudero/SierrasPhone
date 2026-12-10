-- Ventas de EJEMPLO para ver cómo queda el módulo Ventas.
-- Correr en Supabase > SQL Editor. Para borrarlas: borrar_ventas_demo.sql
--   * Ventas marcadas con notas_internas = 'DEMO'.
--   * Clientes de ejemplo con DNI 99000001 a 99000005.
--   * Los productos van sin vincular al inventario (producto_id null): NO descuentan stock ni cambian la tienda.
--   * Los vendedores se toman del staff ya cargado (no se crea ni modifica nadie).

insert into public.clientes (dni, nombre, celular, instagram) values
  ('99000001', 'Martina Gómez (demo)',    '2494551122', 'martigomez'),
  ('99000002', 'Julián Herrera (demo)',   '2494338877', null),
  ('99000003', 'Sofía Paredes (demo)',    '2494112233', 'sofi.paredes'),
  ('99000004', 'Tomás Rinaldi (demo)',    null,         'tomirinaldi'),
  ('99000005', 'Valentina Ruiz (demo)',   '2494667788', null)
on conflict (dni) do nothing;

do $$
declare
  v record;
  v_id uuid;
  v_vendedor uuid;
  v_vendedores uuid[] := array(select id from public.staff where activo order by creado_en);
  v_tc numeric := 1675;
  i int := 0;
begin
  for v in
    select * from (values
      -- dias atrás, hora, estado, dni cliente, producto, serie, precio, moneda, cant, pago1, monto1, pago2, monto2, observaciones, retiro
      (0,  11, 'publicada', '99000001', 'iPhone 17 Pro 256 GB · Plata',            '356789123456781', 1450.00, 'USD', 1, 'Efectivo USD',  1450.00, null,            null::numeric, 'Incluye templado de regalo', null),
      (0,  17, 'borrador',  '99000004', 'AirPods Pro 3 · Blanco',                  'H8KQ2LMN4P',       300.00, 'USD', 1, null,            null,    null,            null,          null, 'Retira mañana a la tarde'),
      (1,  12, 'publicada', '99000002', 'Cargador USB-C 20 W · Blanco',            'C20W8812',       35000.00, 'ARS', 2, 'Transferencia', 70000.00, null,           null,          null, null),
      (2,  16, 'publicada', '99000003', 'iPhone 15 Pro 256 GB · Titanio natural (Usado)', '357001998877665', 820.00, 'USD', 1, 'USDT', 500.00, 'Efectivo USD', 320.00, 'Batería 87 %, entrega con caja', null),
      (3,  10, 'publicada', null,       'Cable USB-C a USB-C · Blanco',            'CBL55120',       18000.00, 'ARS', 1, 'Efectivo',      18000.00, null,           null,          null, null),
      (5,  18, 'publicada', '99000005', 'MacBook Air 13" M4 256 GB · Celeste',     'FVFXK2M4Q6L',     1290.00, 'USD', 1, 'Efectivo USD',  1000.00, 'Transferencia', 485250.00, 'Pagó parte en pesos', null),
      (6,  13, 'publicada', '99000001', 'AirPods 4 · Blanco',                      'GX7PL4AD3Q',       180.00, 'USD', 1, 'Efectivo',      301500.00, null,          null,          null, null),
      (9,  15, 'publicada', '99000002', 'iPhone 16e 128 GB · Negro',               '359112003344556',  690.00, 'USD', 1, 'Efectivo USD',  600.00,  null,            null,          'Debe US$ 90, paga el viernes', null),
      (12, 11, 'publicada', '99000003', 'iPhone 14 128 GB · Medianoche (Usado)',   '353334445556667',  430.00, 'USD', 1, 'Efectivo USD',  430.00,  null,            null,          null, 'Retira por mostrador'),
      (16, 19, 'borrador',  null,       'iPad 11" (A16) 128 GB · Azul',            'DMPXQ1A16B',       520.00, 'USD', 1, null,            null,    null,            null,          'Consulta, esperando seña', null),
      (21, 12, 'publicada', '99000005', 'iPhone 17 256 GB · Lavanda',              '358800112233445',  1090.00, 'USD', 1, 'USDT',          1090.00, null,            null,          null, null),
      (34, 17, 'publicada', '99000004', 'iPhone 13 128 GB · Azul (Usado)',         '352220009998887',  350.00, 'USD', 1, 'Efectivo',      586250.00, null,          null,          null, null)
    ) as t (dias, hora, estado, dni, producto, serie, precio, moneda, cant, pago1, monto1, pago2, monto2, obs, retiro)
  loop
    i := i + 1;
    v_vendedor := case when cardinality(v_vendedores) > 0 then v_vendedores[1 + (i % cardinality(v_vendedores))] end;

    insert into public.ventas (estado, fecha, cliente_id, vendedor_id, comision, comision_moneda, tc_dolar,
                               total_usd, total_ars, observaciones, instrucciones_pickup, notas_internas, creado_en)
    values (
      v.estado,
      date_trunc('day', now() - make_interval(days => v.dias)) + make_interval(hours => v.hora),
      (select id from public.clientes where dni = v.dni),
      v_vendedor,
      case when v.estado = 'publicada' then 10 else 0 end,
      'USD',
      v_tc,
      round(case when v.moneda = 'ARS' then v.precio * v.cant / v_tc else v.precio * v.cant end, 2),
      round(case when v.moneda = 'ARS' then v.precio * v.cant else v.precio * v.cant * v_tc end, 2),
      v.obs,
      v.retiro,
      'DEMO',
      date_trunc('day', now() - make_interval(days => v.dias)) + make_interval(hours => v.hora)
    )
    returning id into v_id;

    insert into public.venta_items (venta_id, producto_id, descripcion, codigo_serie, precio, moneda, cantidad)
    values (v_id, null, v.producto, v.serie, v.precio, v.moneda, v.cant);

    if v.pago1 is not null then
      insert into public.venta_pagos (venta_id, metodo, moneda, monto, cuenta_id)
      values (v_id, v.pago1, case v.pago1 when 'Efectivo USD' then 'USD' when 'USDT' then 'USDT' else 'ARS' end, v.monto1,
              case when v.pago1 = 'Transferencia' then (select id from public.cuentas_cobro order by orden limit 1) end);
    end if;
    if v.pago2 is not null then
      insert into public.venta_pagos (venta_id, metodo, moneda, monto, cuenta_id)
      values (v_id, v.pago2, case v.pago2 when 'Efectivo USD' then 'USD' when 'USDT' then 'USDT' else 'ARS' end, v.monto2,
              case when v.pago2 = 'Transferencia' then (select id from public.cuentas_cobro order by orden limit 1) end);
    end if;
  end loop;
end
$$;

-- Agregado después: costos, precio de lista y categoría en los productos de las ventas demo,
-- más 2 egresos y 3 reservas de ejemplo (para ver estadísticas y reservas con datos).
update public.venta_items i set
  costo = round(i.precio * 0.86, 2), costo_moneda = i.moneda, precio_lista = round(i.precio * 1.04, 2),
  categoria = case when i.descripcion ilike '%airpods%' or i.descripcion ilike '%funda%' or i.descripcion ilike '%cargador%' or i.descripcion ilike '%cable%' then 'Accesorios'
                   when i.descripcion ilike '%ipad%' then 'iPad' when i.descripcion ilike '%mac%' then 'Mac' else 'iPhone' end
from public.ventas v where v.id = i.venta_id and v.notas_internas = 'DEMO';
insert into public.egresos (fecha, concepto, monto, moneda, tc_dolar, notas)
values (now() - interval '3 days', 'Envío de mercadería (demo)', 45000, 'ARS', 1400, 'DEMO'),
       (now() - interval '1 day', 'Repuestos (demo)', 60, 'USD', null, 'DEMO');
insert into public.reservas (fecha, titulo, descripcion, etiqueta, sena, sena_moneda, borrador)
values (date_trunc('hour', now()) + interval '27 hours', 'Cliente demo · iPhone 15 apartado', 'Seña tomada, retira el viernes. (demo)', 'demo', 100, 'USD', false),
       (date_trunc('hour', now()) + interval '50 hours', 'Pedido demo · AirPods Pro', 'Confirmar color con el cliente. (demo)', 'demo', null, 'USD', true),
       (now() - interval '2 days', 'Entrega demo ya pasada', 'Reserva de ejemplo pasada. (demo)', 'demo', null, 'USD', false);
