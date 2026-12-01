-- Bucket público "modelos": fotos genéricas por color, en {marca}/{modelo}/{color}.webp
-- Lectura pública por URL (bucket público, sin política de SELECT para anon: así no se puede listar).
-- Subir, reemplazar o borrar: solo admins.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('modelos', 'modelos', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- SELECT para admins: lo necesita el upsert (reemplazar) y el borrado
create policy "modelos: admin lee objetos" on storage.objects
  for select to authenticated
  using (bucket_id = 'modelos' and (select public.is_admin()));

create policy "modelos: admin sube" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'modelos' and (select public.is_admin()));

create policy "modelos: admin reemplaza" on storage.objects
  for update to authenticated
  using (bucket_id = 'modelos' and (select public.is_admin()))
  with check (bucket_id = 'modelos' and (select public.is_admin()));

create policy "modelos: admin borra" on storage.objects
  for delete to authenticated
  using (bucket_id = 'modelos' and (select public.is_admin()));
