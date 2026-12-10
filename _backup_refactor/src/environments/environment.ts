// Configuración pública del proyecto de Supabase.
// La publishable key es pública por diseño (la seguridad la da el RLS).
// NUNCA poner acá la service_role key ni ningún secreto.
export const environment = {
  supabaseUrl: 'https://lxdabqgwtpironnhtjrm.supabase.co',
  supabasePublishableKey: 'sb_publishable_ASt2p2L-UUpcE9ZxJrQKVw_9Xpr_uMZ',
  bucketModelos: 'modelos',
  bucketStaff: 'staff',
};
