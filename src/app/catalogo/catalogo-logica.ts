// Lógica pura del catálogo: agrupar filas de productos_tienda en tarjetas, filtrar y ordenar.

import { CATEGORIAS, COLOR_UNICO, Condicion, ProductoTienda } from '../core/tipos';
import { normalizar, ordenarCapacidades } from '../core/texto';
import { WHATSAPP_URL } from '../horario';

export interface ColorStock {
  id: string;
  nombre: string;
  hex: string | null;
  imagen_path: string | null;
  imagen_actualizada: string | null;
  orden: number;
  /** Modelo compatible al que pertenece (fundas). Null = color común. */
  variante: string | null;
}

export interface Tarjeta {
  /**
   * Nuevos: una por modelo, separando los destacados (n:{modelo_id} y n:{modelo_id}:d).
   * Usados: u:{producto_id}, una por unidad.
   */
  clave: string;
  condicion: Condicion;
  modeloId: string;
  marca: string;
  nombre: string;
  categoria: string;
  specs: string[];
  destacado: boolean;
  creadoEn: string;
  /** unidades que forman la tarjeta (1 en usados) */
  unidades: ProductoTienda[];
  /** colores y capacidades en stock (no todos los del modelo) */
  colores: ColorStock[];
  capacidades: string[];
  /** Fundas y similares: las "capacidades" son modelos compatibles y cada uno tiene sus colores */
  porVariante: boolean;
  textoBusqueda: string;
}

export type Orden = 'destacados' | 'nuevos' | 'nombre';
export const ORDENES: { valor: Orden; texto: string }[] = [
  { valor: 'destacados', texto: 'Destacados primero' },
  { valor: 'nuevos', texto: 'Más nuevos' },
  { valor: 'nombre', texto: 'Nombre A-Z' },
];

/** Valor especial del chip "Usados" en ?cat= */
export const CAT_USADOS = 'Usados';

export interface Filtros {
  q: string;
  cat: string | null;
  marca: string | null;
  cap: string | null;
  color: string | null;
  orden: Orden;
}

export function agrupar(filas: ProductoTienda[]): Tarjeta[] {
  const nuevos = new Map<string, ProductoTienda[]>();
  const tarjetas: Tarjeta[] = [];

  for (const f of filas) {
    if (f.condicion === 'Nuevo') {
      // Los destacados van en su propia tarjeta: no se mezclan con las unidades comunes del mismo modelo
      const clave = f.destacado ? `n:${f.modelo_id}:d` : `n:${f.modelo_id}`;
      const lista = nuevos.get(clave) ?? [];
      lista.push(f);
      nuevos.set(clave, lista);
    } else {
      tarjetas.push(crear(`u:${f.producto_id}`, 'Usado', [f]));
    }
  }
  for (const [clave, unidades] of nuevos) {
    tarjetas.push(crear(clave, 'Nuevo', unidades));
  }
  return tarjetas;
}

function crear(clave: string, condicion: Condicion, unidades: ProductoTienda[]): Tarjeta {
  const u = unidades[0];
  const colores = new Map<string, ColorStock>();
  for (const x of unidades) {
    if (!colores.has(x.color_id)) {
      colores.set(x.color_id, { id: x.color_id, nombre: x.color, hex: x.hex, imagen_path: x.imagen_path, imagen_actualizada: x.imagen_actualizada, orden: x.color_orden, variante: x.color_variante });
    }
  }
  return {
    clave,
    condicion,
    modeloId: u.modelo_id,
    marca: u.marca,
    nombre: u.nombre,
    categoria: u.categoria,
    specs: u.specs ?? [],
    destacado: unidades.some((x) => x.destacado),
    creadoEn: unidades.reduce((max, x) => (x.creado_en > max ? x.creado_en : max), u.creado_en),
    unidades,
    colores: [...colores.values()].sort((a, b) => a.orden - b.orden),
    capacidades: ordenarCapacidades(new Set(unidades.map((x) => x.capacidad).filter((c): c is string => !!c))),
    porVariante: unidades.some((x) => !!x.color_variante),
    // Con variantes, se puede buscar "funda iphone 16"
    textoBusqueda: normalizar(`${u.marca} ${u.nombre} ${u.categoria} ${unidades.some((x) => x.color_variante) ? unidades.map((x) => x.capacidad ?? '').join(' ') : ''}`),
  };
}

function coincideBusqueda(t: Tarjeta, q: string): boolean {
  const terminos = normalizar(q).split(/\s+/).filter(Boolean);
  return terminos.every((termino) => t.textoBusqueda.includes(termino));
}

function coincideCategoria(t: Tarjeta, cat: string | null): boolean {
  if (!cat) return true;
  if (normalizar(cat) === normalizar(CAT_USADOS)) return t.condicion === 'Usado';
  return normalizar(t.categoria) === normalizar(cat);
}

/** Marca, capacidad y color tienen que darse en una misma unidad */
function coincideExtras(t: Tarjeta, f: Filtros): boolean {
  if (!f.marca && !f.cap && !f.color) return true;
  return t.unidades.some(
    (u) =>
      (!f.marca || u.marca === f.marca) &&
      (!f.cap || u.capacidad === f.cap) &&
      (!f.color || normalizar(u.color) === normalizar(f.color)),
  );
}

export function filtrar(tarjetas: Tarjeta[], f: Filtros, ignorarCategoria = false): Tarjeta[] {
  return tarjetas.filter(
    (t) => (ignorarCategoria || coincideCategoria(t, f.cat)) && coincideBusqueda(t, f.q) && coincideExtras(t, f),
  );
}

export function ordenar(tarjetas: Tarjeta[], orden: Orden): Tarjeta[] {
  const porNombre = (a: Tarjeta, b: Tarjeta) =>
    a.nombre.localeCompare(b.nombre, 'es', { numeric: true }) ||
    (a.condicion === b.condicion ? 0 : a.condicion === 'Nuevo' ? -1 : 1);
  const porFecha = (a: Tarjeta, b: Tarjeta) => (a.creadoEn < b.creadoEn ? 1 : a.creadoEn > b.creadoEn ? -1 : 0);

  const copia = [...tarjetas];
  switch (orden) {
    case 'nombre':
      return copia.sort(porNombre);
    case 'nuevos':
      return copia.sort((a, b) => porFecha(a, b) || porNombre(a, b));
    default:
      return copia.sort((a, b) => Number(b.destacado) - Number(a.destacado) || porFecha(a, b) || porNombre(a, b));
  }
}

/** Categorías con stock, en el orden de la tienda (las desconocidas al final, A-Z) */
export function categoriasConStock(tarjetas: Tarjeta[]): string[] {
  const set = new Set(tarjetas.map((t) => t.categoria));
  const conocidas = CATEGORIAS.filter((c) => set.has(c));
  const otras = [...set].filter((c) => !(CATEGORIAS as readonly string[]).includes(c)).sort((a, b) => a.localeCompare(b, 'es'));
  return [...conocidas, ...otras];
}

export function opcionesFiltro(filas: ProductoTienda[]) {
  const marcas = [...new Set(filas.map((f) => f.marca))].sort((a, b) => a.localeCompare(b, 'es'));
  // Los modelos compatibles de las fundas no son capacidades: no van en ese filtro
  const capacidades = ordenarCapacidades(new Set(filas.filter((f) => !f.color_variante).map((f) => f.capacidad).filter((c): c is string => !!c)));
  const colores = new Map<string, { nombre: string; hex: string | null }>();
  for (const f of filas) {
    const clave = normalizar(f.color);
    if (!colores.has(clave)) colores.set(clave, { nombre: f.color, hex: f.hex });
  }
  return {
    marcas,
    capacidades,
    colores: [...colores.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  };
}

/**
 * Fundas: el modelo compatible que se está buscando ("funda iphone 16" -> "iPhone 16"), o null.
 * Los términos que ya están en el nombre de la tarjeta ("funda", "apple") no cuentan.
 * Cada término restante tiene que ser el comienzo de una palabra del modelo ("16" no es "16e" completo, pero "iph" sí sirve mientras se escribe).
 * Si varios coinciden ("iPhone 16" y "iPhone 16 Pro"), gana el de menos palabras.
 */
export function varianteBuscada(t: Tarjeta, q: string): string | null {
  const base = normalizar(`${t.marca} ${t.nombre} ${t.categoria}`).split(/\s+/);
  const terminos = normalizar(q)
    .split(/\s+/)
    .filter((x) => x && !base.some((b) => b.startsWith(x)));
  if (!terminos.length) return null;
  const candidatos = t.capacidades
    .map((v) => ({ v, palabras: normalizar(v).split(/\s+/) }))
    .filter(({ palabras }) => terminos.every((x) => palabras.some((p) => p === x || (p.startsWith(x) && x === terminos.at(-1)))))
    .sort((a, b) => a.palabras.length - b.palabras.length);
  return candidatos[0]?.v ?? null;
}

/** Línea de detalle de la tarjeta */
export function resumen(t: Tarjeta): string {
  if (t.condicion === 'Usado') {
    const u = t.unidades[0];
    return [u.capacidad, u.bateria != null ? `Batería ${u.bateria} %` : null, u.estado_estetico].filter(Boolean).join(' · ');
  }
  const partes: string[] = [];
  if (t.porVariante) {
    const colores = new Set(t.colores.map((c) => normalizar(c.nombre))).size;
    partes.push(`${t.capacidades.length} ${t.capacidades.length === 1 ? 'modelo' : 'modelos'}`);
    partes.push(`${colores} ${colores === 1 ? 'color' : 'colores'}`);
    return partes.join(' · ');
  }
  if (t.colores.length) partes.push(`${t.colores.length} ${t.colores.length === 1 ? 'color' : 'colores'}`);
  if (t.capacidades.length) partes.push(`${t.capacidades.length} ${t.capacidades.length === 1 ? 'capacidad' : 'capacidades'}`);
  return partes.join(' · ');
}

export function linkWhatsapp(texto: string): string {
  return `${WHATSAPP_URL}?text=${encodeURIComponent(texto)}`;
}

export function mensajeConsulta(nombre: string, capacidad: string | null, color: string | null, usado?: { bateria: number | null }): string {
  let producto = nombre;
  if (capacidad) producto += ` ${capacidad}`;
  if (usado) {
    producto += ' usado';
    if (usado.bateria != null) producto += `, batería ${usado.bateria} %`;
  }
  if (color && color !== COLOR_UNICO) producto += `, color ${color}`;
  return `Hola SierrasPhone! Vengo desde la página web y quiero consultar por ${producto}. ¿Me pasan precio y disponibilidad?`;
}
