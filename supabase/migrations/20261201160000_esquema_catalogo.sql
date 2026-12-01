-- Catálogo de SierrasPhone
-- modelos + modelo_colores = plantillas cargadas una sola vez (con la foto genérica de cada color)
-- productos = unidades en venta del local; la foto SIEMPRE sale del color del modelo

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.modelos (
  id          uuid primary key default gen_random_uuid(),
  marca       text not null check (btrim(marca) <> ''),
  nombre      text not null check (btrim(nombre) <> ''),
  categoria   text not null check (btrim(categoria) <> ''),
  capacidades text[] not null default '{}',
  specs       text[] not null default '{}',
  activo      boolean not null default true,
  creado_en   timestamptz not null default now(),
  constraint modelos_marca_nombre_key unique (marca, nombre)
);

comment on table public.modelos is 'Plantillas de modelos (iPhone 17 Pro, AirPods 4...). Se cargan una vez.';
comment on column public.modelos.capacidades is 'Capacidades posibles (ej. 256 GB). Vacío = el modelo no tiene capacidad (accesorios).';

create table public.modelo_colores (
  id          uuid primary key default gen_random_uuid(),
  modelo_id   uuid not null references public.modelos (id) on delete cascade,
  nombre      text not null check (btrim(nombre) <> ''),
  hex         text check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  imagen_path text,
  orden       int not null default 0,
  constraint modelo_colores_modelo_nombre_key unique (modelo_id, nombre)
);

comment on column public.modelo_colores.imagen_path is 'Ruta dentro del bucket "modelos": {marca}/{modelo}/{color}.webp';

create table public.productos (
  id              uuid primary key default gen_random_uuid(),
  modelo_id       uuid not null references public.modelos (id) on delete restrict,
  color_id        uuid not null references public.modelo_colores (id) on delete restrict,
  capacidad       text,
  condicion       text not null check (condicion in ('Nuevo', 'Usado')),
  bateria         int check (bateria between 0 and 100),
  estado_estetico text check (estado_estetico in ('Excelente', 'Muy bueno', 'Bueno', 'Con detalles')),
  cantidad        int not null default 1 check (cantidad >= 0),
  destacado       boolean not null default false,
  visible         boolean not null default true,
  notas           text,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  -- batería y estado estético solo tienen sentido en usados
  constraint productos_datos_usado_check
    check (condicion = 'Usado' or (bateria is null and estado_estetico is null))
);

comment on table public.productos is 'Unidades en venta. Sin fotos propias: la imagen sale de modelo_colores.';

create index productos_modelo_id_idx on public.productos (modelo_id);
create index productos_color_id_idx on public.productos (color_id);

create table public.admins (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  creado_en timestamptz not null default now()
);

comment on table public.admins is 'Usuarios con acceso al panel. Se carga a mano desde el dashboard / SQL.';

-- ---------------------------------------------------------------------------
-- is_admin(): security invoker. Lee admins con su RLS (cada uno ve solo su fila),
-- así que alcanza para saber si auth.uid() está en la tabla.
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Validación de productos + actualizado_en
-- ---------------------------------------------------------------------------

create or replace function public.productos_validar()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_capacidades text[];
begin
  if not exists (
    select 1 from public.modelo_colores c
    where c.id = new.color_id and c.modelo_id = new.modelo_id
  ) then
    raise exception 'El color elegido no pertenece al modelo'
      using errcode = 'check_violation';
  end if;

  select m.capacidades into v_capacidades
  from public.modelos m where m.id = new.modelo_id;

  if coalesce(cardinality(v_capacidades), 0) = 0 then
    -- modelo sin capacidades (accesorios): la capacidad va vacía
    if new.capacidad is not null then
      raise exception 'Este modelo no tiene capacidades'
        using errcode = 'check_violation';
    end if;
  elsif new.capacidad is null or not (new.capacidad = any (v_capacidades)) then
    raise exception 'La capacidad "%" no existe para este modelo', coalesce(new.capacidad, '')
      using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' then
    new.actualizado_en := now();
  end if;

  return new;
end;
$$;

create trigger productos_validar
before insert or update on public.productos
for each row execute function public.productos_validar();

-- ---------------------------------------------------------------------------
-- Vista para la tienda (respeta el RLS del que consulta)
-- ---------------------------------------------------------------------------

create view public.productos_tienda
with (security_invoker = true) as
select
  p.id              as producto_id,
  m.id              as modelo_id,
  m.marca,
  m.nombre,
  m.categoria,
  m.specs,
  c.id              as color_id,
  c.nombre          as color,
  c.hex,
  c.imagen_path,
  c.orden           as color_orden,
  p.capacidad,
  p.condicion,
  p.bateria,
  p.estado_estetico,
  p.destacado,
  p.creado_en
from public.productos p
join public.modelos m on m.id = p.modelo_id
join public.modelo_colores c on c.id = p.color_id
where p.visible = true
  and p.cantidad > 0
  and m.activo = true;
