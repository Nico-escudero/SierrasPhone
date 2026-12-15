-- La cuenta de MercadoPago de Fede se muestra sin la aclaración "(tarjeta de crédito)"
update public.cuentas_cobro
set nombre = 'MercadoPago · Fede'
where nombre = 'MercadoPago · Fede (tarjeta de crédito)';
