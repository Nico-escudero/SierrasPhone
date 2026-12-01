-- Borra SOLO los productos de ejemplo (notas = 'DEMO'). No toca modelos, colores ni fotos.
delete from public.productos where notas = 'DEMO';
