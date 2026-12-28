import { Injectable, inject, signal } from '@angular/core';
import { PostgrestError } from '@supabase/supabase-js';
import { SupabaseService } from '../core/supabase';
import { Modelo, ModeloColor, ModeloConColores, Producto } from '../core/tipos';
import { slug } from '../core/texto';
import { environment } from '../../environments/environment';

/** Datos internos del producto: solo existen en el panel, la tienda nunca los recibe */
export interface DatosPrivados {
  codigo_serie: string | null;
  precio: number | null;
  precio_moneda: 'USD' | 'ARS';
  /** Costo de compra (para calcular la ganancia) */
  costo: number | null;
  costo_moneda: 'USD' | 'ARS';
  /** Precio final con descuento, en la moneda del precio (null = sin descuento) */
  precio_descuento: number | null;
  /** Precio para el gremio (mayorista), en la moneda del precio. Null = no va en la lista del gremio */
  precio_gremio: number | null;
}

/** Producto con su código de serie y precio */
export interface ProductoAdmin extends Producto, DatosPrivados {}

const SIN_PRIVADOS: DatosPrivados = { codigo_serie: null, precio: null, precio_moneda: 'USD', costo: null, costo_moneda: 'USD', precio_descuento: null, precio_gremio: null };

export interface ProductoConModelo extends ProductoAdmin {
  modelos: Pick<Modelo, 'marca' | 'nombre' | 'categoria' | 'activo' | 'specs'>;
  modelo_colores: Pick<ModeloColor, 'nombre' | 'hex' | 'imagen_path' | 'imagen_actualizada'>;
}

export type ProductoNuevo = Omit<ProductoAdmin, 'id' | 'creado_en' | 'actualizado_en' | 'tecnico_desde'>;

/**
 * Columnas de productos que se pueden leer directo. codigo_serie, precio y precio_moneda NO están:
 * authenticated no tiene permiso sobre esas columnas y se leen con admin_datos_privados_productos().
 */
const COLUMNAS_PRODUCTO =
  'id, modelo_id, color_id, capacidad, condicion, bateria, estado_estetico, cantidad, destacado, visible, notas, en_tecnico, tecnico_desde, creado_en, actualizado_en';
export type ModeloEditable = Pick<Modelo, 'marca' | 'nombre' | 'categoria' | 'capacidades' | 'specs' | 'activo'>;
export type ColorEditable = Pick<ModeloColor, 'nombre' | 'hex' | 'imagen_path' | 'imagen_actualizada' | 'orden' | 'variante'> & { id?: string };

export const TIPOS_IMAGEN = ['image/webp', 'image/png', 'image/jpeg'];
/** Tope del archivo original. Se convierte a WebP 1200×1200 antes de subir, así que el resultado queda muy por debajo de los 2 MB del bucket. */
export const MAX_ENTRADA = 20 * 1024 * 1024;

/** Acceso a datos del panel. Todo pasa por RLS: solo funciona con un usuario admin. */
@Injectable({ providedIn: 'root' })
export class AdminDatos {
  private readonly sb = inject(SupabaseService);

  private get db() {
    return this.sb.cliente;
  }

  /** Productos con stock que no aparecen en la tienda (apagados o de un modelo inactivo). Contador del menú lateral. */
  readonly ocultos = signal(0);

  /** Recalcula `ocultos` (no corta nada si falla: el contador es solo informativo) */
  async contarOcultos(): Promise<void> {
    const { data, error } = await this.db.from('productos').select('visible, modelos(activo)').gt('cantidad', 0);
    if (error) return;
    const filas = data as unknown as { visible: boolean; modelos: { activo: boolean } | null }[];
    this.ocultos.set(filas.filter((p) => !p.visible || !p.modelos?.activo).length);
  }

  // ---------- Modelos ----------

  async modelos(): Promise<ModeloConColores[]> {
    const { data, error } = await this.db
      .from('modelos')
      .select('*, modelo_colores(*)')
      .order('categoria')
      .order('nombre');
    if (error) throw traducir(error);
    return (data as ModeloConColores[]).map((m) => ({
      ...m,
      modelo_colores: [...m.modelo_colores].sort((a, b) => a.orden - b.orden),
    }));
  }

  async modelo(id: string): Promise<ModeloConColores> {
    const { data, error } = await this.db.from('modelos').select('*, modelo_colores(*)').eq('id', id).single();
    if (error) throw traducir(error);
    const m = data as ModeloConColores;
    m.modelo_colores.sort((a, b) => a.orden - b.orden);
    return m;
  }

  async guardarModelo(id: string | null, datos: ModeloEditable): Promise<string> {
    const consulta = id
      ? this.db.from('modelos').update(datos).eq('id', id).select('id').single()
      : this.db.from('modelos').insert(datos).select('id').single();
    const { data, error } = await consulta;
    if (error) throw traducir(error);
    return (data as { id: string }).id;
  }

  async activarModelo(id: string, activo: boolean): Promise<void> {
    const { error } = await this.db.from('modelos').update({ activo }).eq('id', id);
    if (error) throw traducir(error);
    this.contarOcultos();
  }

  /**
   * Borra el modelo (sus colores caen en cascada) y después sus fotos.
   * Si hay productos que lo usan, la FK lo impide y se devuelve un error claro.
   */
  async borrarModelo(m: ModeloConColores): Promise<void> {
    const { error } = await this.db.from('modelos').delete().eq('id', m.id);
    if (error) throw traducir(error);
    const fotos = m.modelo_colores.map((c) => c.imagen_path).filter((p): p is string => !!p);
    // Limpieza de fotos: si falla, no es grave
    if (fotos.length) await this.db.storage.from(environment.bucketModelos).remove(fotos).catch(() => {});
  }

  /** Sincroniza los colores: actualiza/crea los de la lista y borra los que ya no están */
  async guardarColores(modeloId: string, colores: ColorEditable[], quitados: string[]): Promise<void> {
    if (quitados.length) {
      const { error } = await this.db.from('modelo_colores').delete().in('id', quitados);
      if (error) throw traducir(error);
    }
    for (const c of colores) {
      const fila = { modelo_id: modeloId, nombre: c.nombre, hex: c.hex, imagen_path: c.imagen_path, imagen_actualizada: c.imagen_actualizada, orden: c.orden, variante: c.variante };
      const { error } = c.id
        ? await this.db.from('modelo_colores').update(fila).eq('id', c.id)
        : await this.db.from('modelo_colores').insert(fila);
      if (error) throw traducir(error);
    }
  }

  /**
   * Sube (o reemplaza) la foto genérica de un color en {marca}/{modelo}/{color}.webp
   * (o {marca}/{modelo}/{variante}/{color}.webp si el color es de una variante).
   * Recibe la imagen ya procesada por procesarImagen() (WebP normalizado).
   */
  async subirImagen(marca: string, modelo: string, color: string, webp: Blob, variante: string | null = null): Promise<string> {
    if (webp.type !== 'image/webp') throw new Error('La imagen tiene que estar convertida a WebP.');
    // Con variante: {marca}/{modelo}/{variante}/{color}.webp (el mismo color se repite en varias variantes)
    const carpeta = variante ? `${slug(modelo)}/${slug(variante)}` : slug(modelo);
    const path = `${slug(marca)}/${carpeta}/${slug(color)}.webp`;
    const { error } = await this.db.storage
      .from(environment.bucketModelos)
      .upload(path, webp, { upsert: true, contentType: 'image/webp', cacheControl: '3600' }); // la URL lleva ?v= (ver urlImagen)
    if (error) throw new Error(`No se pudo subir la imagen: ${error.message}`);
    return path;
  }

  /** Cambia la foto de un color ya guardado (lo usa "Optimizar fotos") */
  async actualizarFotoColor(colorId: string, imagenPath: string): Promise<string> {
    const imagen_actualizada = new Date().toISOString();
    const { error } = await this.db
      .from('modelo_colores')
      .update({ imagen_path: imagenPath, imagen_actualizada })
      .eq('id', colorId);
    if (error) throw traducir(error);
    return imagen_actualizada;
  }

  async borrarImagen(path: string): Promise<void> {
    await this.db.storage.from(environment.bucketModelos).remove([path]);
  }

  // ---------- Productos ----------

  async productos(): Promise<ProductoConModelo[]> {
    const [{ data, error }, privados] = await Promise.all([
      this.db
        .from('productos')
        .select(`${COLUMNAS_PRODUCTO}, modelos(marca, nombre, categoria, activo, specs), modelo_colores(nombre, hex, imagen_path, imagen_actualizada, orden, variante)`)
        .order('creado_en', { ascending: false }),
      this.privados(),
    ]);
    if (error) throw traducir(error);
    const productos = (data as unknown as Omit<ProductoConModelo, keyof DatosPrivados>[]).map((p) => ({ ...p, ...(privados.get(p.id) ?? SIN_PRIVADOS) }));
    this.ocultos.set(productos.filter((p) => p.cantidad > 0 && (!p.visible || !p.modelos.activo)).length);
    return productos;
  }

  /**
   * Unidades vendidas por producto (producto_id → unidades), contando solo ventas registradas:
   * los borradores no mueven stock. Se pide de a 1000 filas (límite de la API).
   */
  async vendidosPorProducto(): Promise<Map<string, number>> {
    const vendidos = new Map<string, number>();
    const TANDA = 1000;
    for (let desde = 0; ; desde += TANDA) {
      const { data, error } = await this.db
        .from('venta_items')
        .select('producto_id, cantidad, ventas!inner(estado)')
        .eq('ventas.estado', 'publicada')
        .not('producto_id', 'is', null)
        .order('id')
        .range(desde, desde + TANDA - 1);
      if (error) throw traducir(error);
      const filas = data as unknown as { producto_id: string; cantidad: number }[];
      for (const f of filas) vendidos.set(f.producto_id, (vendidos.get(f.producto_id) ?? 0) + f.cantidad);
      if (filas.length < TANDA) return vendidos;
    }
  }

  async producto(id: string): Promise<ProductoAdmin> {
    const [{ data, error }, privados] = await Promise.all([
      this.db.from('productos').select(COLUMNAS_PRODUCTO).eq('id', id).single(),
      this.privados(),
    ]);
    if (error) throw traducir(error);
    return { ...(data as unknown as Producto), ...(privados.get(id) ?? SIN_PRIVADOS) };
  }

  /** Código de serie, precio y costo de todos los productos (producto_id → datos). Solo admins. */
  async privados(): Promise<Map<string, DatosPrivados>> {
    const { data, error } = await this.db.rpc('admin_datos_privados_productos');
    if (error) throw traducir(error);
    return new Map(
      (data as (DatosPrivados & { producto_id: string })[]).map((f) => [
        f.producto_id,
        {
          codigo_serie: f.codigo_serie,
          precio: f.precio === null ? null : Number(f.precio),
          precio_moneda: f.precio_moneda,
          costo: f.costo === null ? null : Number(f.costo),
          costo_moneda: f.costo_moneda,
          precio_descuento: f.precio_descuento === null ? null : Number(f.precio_descuento),
          precio_gremio: f.precio_gremio == null ? null : Number(f.precio_gremio),
        },
      ]),
    );
  }

  async guardarProducto(id: string | null, datos: ProductoNuevo): Promise<void> {
    const { error } = id
      ? await this.db.from('productos').update(datos).eq('id', id)
      : await this.db.from('productos').insert(datos);
    if (error) throw traducir(error);
    this.contarOcultos();
  }

  async cambiarProducto(id: string, cambios: Partial<Pick<Producto, 'visible' | 'destacado' | 'en_tecnico'>>): Promise<void> {
    const { error } = await this.db.from('productos').update(cambios).eq('id', id);
    if (error) throw traducir(error);
    if ('visible' in cambios) this.contarOcultos();
  }

  async borrarProducto(id: string): Promise<void> {
    const { error } = await this.db.from('productos').delete().eq('id', id);
    if (error) throw traducir(error);
    this.contarOcultos();
  }
}

/** Nombre en pantalla de las columnas obligatorias (para el error "falta completar") */
const CAMPOS: Record<string, string> = {
  condicion: 'la condición (Nuevo o Usado)',
  modelo_id: 'el modelo',
  color_id: 'el color',
  capacidad: 'la capacidad',
  cantidad: 'el stock',
  nombre: 'el nombre',
  marca: 'la marca',
  categoria: 'la categoría',
  fecha: 'la fecha',
  monto: 'el monto',
};

/** Errores de Postgres a mensajes en español */
export function traducir(error: PostgrestError): Error {
  switch (error.code) {
    case '23505':
      if (error.message.includes('codigo_serie')) return new Error('Ese código de serie ya está cargado en otro producto.');
      if (error.message.includes('clientes_dni')) return new Error('Ya hay un cliente con ese DNI.');
      if (error.message.includes('staff_user_id')) return new Error('Tu usuario ya está vinculado a otra persona del staff.');
      return new Error('Ya existe un registro con ese nombre (marca + modelo, o color repetido).');
    case '23503':
      if (error.message.includes('venta_items')) return new Error('No se puede borrar: tiene ventas registradas.');
      return new Error('No se puede borrar: hay productos que lo usan. Desactivalo en su lugar.');
    case '23502': {
      // not-null: 'null value in column "condicion" of relation "productos" violates not-null constraint'
      const columna = /column "([^"]+)"/.exec(error.message)?.[1];
      const campo = columna ? CAMPOS[columna] ?? columna.replace(/_/g, ' ') : null;
      return new Error(campo ? `Falta completar: ${campo}.` : 'Falta completar un dato obligatorio.');
    }
    case '23514':
      return new Error(error.message.includes('check constraint') ? 'Algún dato no es válido.' : error.message);
    case '42501':
      return new Error('No tenés permiso para hacer esto. Volvé a iniciar sesión.');
    case 'PGRST116':
      return new Error('No se encontró el registro.');
  }
  if (!error.code) return new Error('No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.');
  return new Error(error.message);
}
