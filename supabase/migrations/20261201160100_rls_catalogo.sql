-- RLS: lectura pública del catálogo, escritura solo para admins.
-- (select public.is_admin()) va entre paréntesis para que Postgres lo evalúe una vez por consulta.

alter table public.modelos        enable row level security;
alter table public.modelo_colores enable row level security;
alter table public.productos      enable row level security;
alter table public.admins         enable row level security;

-- ---------------------------------------------------------------------------
-- modelos: públicos los activos; el admin ve todos
-- ---------------------------------------------------------------------------
create policy "modelos: lectura" on public.modelos
  for select to anon, authenticated
  using (activo or (select public.is_admin()));

create policy "modelos: alta admin" on public.modelos
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "modelos: edición admin" on public.modelos
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "modelos: borrado admin" on public.modelos
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- modelo_colores: lectura pública
-- ---------------------------------------------------------------------------
create policy "colores: lectura" on public.modelo_colores
  for select to anon, authenticated
  using (true);

create policy "colores: alta admin" on public.modelo_colores
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "colores: edición admin" on public.modelo_colores
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "colores: borrado admin" on public.modelo_colores
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- productos: públicos los visibles; el admin ve todos
-- ---------------------------------------------------------------------------
create policy "productos: lectura" on public.productos
  for select to anon, authenticated
  using (visible or (select public.is_admin()));

create policy "productos: alta admin" on public.productos
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "productos: edición admin" on public.productos
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "productos: borrado admin" on public.productos
  for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- admins: cada usuario lee solo su fila. Nadie escribe desde la app.
-- (anon conserva SELECT para que is_admin() funcione; sin política, no ve filas)
-- ---------------------------------------------------------------------------
create policy "admins: lectura propia" on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete, truncate on public.admins from anon, authenticated;

-- anon nunca escribe en el catálogo (el RLS ya lo impide; esto es una segunda barrera)
revoke insert, update, delete, truncate on public.modelos, public.modelo_colores, public.productos from anon;
revoke truncate on public.modelos, public.modelo_colores, public.productos from authenticated;
