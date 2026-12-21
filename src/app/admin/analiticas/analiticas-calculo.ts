import { Egreso } from '../../core/tipos';
import { ProductoConModelo } from '../admin-datos';
import { VentaAnalitica } from '../gestion-datos';
import { aUsd, esEquipo } from '../ventas/ventas-stats';

const DIA = 86400000;

/** Fecha de la venta (o la de creación si no tiene) */
export function fechaDe(v: Pick<VentaAnalitica, 'fecha' | 'creado_en'>): Date {
  return new Date(v.fecha ?? v.creado_en);
}

/** TC con el que se pasan a dólares los pesos de la venta: el suyo, o el actual si no lo guardó */
function tcDe(v: VentaAnalitica, tcActual: number | null): number | null {
  return v.tc_dolar ? Number(v.tc_dolar) : tcActual;
}

/**
 * Ganancia bruta de una venta, en dólares: lo cobrado menos el costo de los productos.
 * Igual que en las estadísticas: los productos sin costo cargado no restan.
 */
export function gananciaVenta(v: VentaAnalitica, tcActual: number | null): number {
  const tc = tcDe(v, tcActual);
  let costo = 0;
  for (const it of v.venta_items) {
    if (it.costo !== null) costo += aUsd(Number(it.costo) * it.cantidad, it.costo_moneda, tc);
  }
  return Number(v.total_usd) - costo;
}

/** Cambio porcentual contra el período anterior (null = no hay con qué comparar) */
export function variacion(actual: number, anterior: number): number | null {
  if (!anterior) return null;
  return (actual - anterior) / Math.abs(anterior);
}

// ---------- Evolución en el tiempo ----------

export interface PuntoSerie {
  inicio: Date;
  etiqueta: string;
  /** Texto largo para el tooltip ("Lunes 14/12" / "Diciembre 2026") */
  titulo: string;
  /** Ganancia bruta del día/mes (lo que muestra el gráfico) */
  gananciaUsd: number;
  facturadoUsd: number;
  ventas: number;
}

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_LARGO = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const dd = (n: number) => String(n).padStart(2, '0');

/**
 * Ganancia (y facturación) agrupada por día (períodos de hasta 62 días) o por mes (más largos).
 * Sin rango ("Todo") arranca en la primera venta. Incluye los días/meses sin ventas, en 0.
 */
export function serieTemporal(ventas: VentaAnalitica[], rango: [Date, Date] | null, tcActual: number | null): { puntos: PuntoSerie[]; porMes: boolean } {
  const fechas = ventas.map(fechaDe);
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  let desde = rango ? rango[0] : fechas.length ? new Date(Math.min(...fechas.map((f) => f.getTime()))) : hoy;
  // Un rango "Elegir fechas" sin desde arranca en 1970: se recorta a la primera venta
  if (rango && desde.getTime() === 0 && fechas.length) desde = new Date(Math.min(...fechas.map((f) => f.getTime())));
  const finHoy = new Date(hoy.getTime() + DIA);
  const hasta = rango ? new Date(Math.min(rango[1].getTime(), finHoy.getTime())) : finHoy;
  const porMes = hasta.getTime() - desde.getTime() > 62 * DIA;

  const puntos: PuntoSerie[] = [];
  const indice = new Map<string, PuntoSerie>();
  const clave = (d: Date) => (porMes ? `${d.getFullYear()}-${d.getMonth()}` : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);

  const cursor = porMes ? new Date(desde.getFullYear(), desde.getMonth(), 1) : new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  while (cursor < hasta && puntos.length < 400) {
    const p: PuntoSerie = porMes
      ? {
          inicio: new Date(cursor),
          etiqueta: `${MESES[cursor.getMonth()]}${cursor.getMonth() === 0 ? ` ${String(cursor.getFullYear()).slice(2)}` : ''}`,
          titulo: `${MESES_LARGO[cursor.getMonth()]} ${cursor.getFullYear()}`,
          gananciaUsd: 0,
          facturadoUsd: 0,
          ventas: 0,
        }
      : {
          inicio: new Date(cursor),
          etiqueta: `${cursor.getDate()}/${cursor.getMonth() + 1}`,
          titulo: `${DIAS_SEMANA[cursor.getDay()]} ${dd(cursor.getDate())}/${dd(cursor.getMonth() + 1)}`,
          gananciaUsd: 0,
          facturadoUsd: 0,
          ventas: 0,
        };
    puntos.push(p);
    indice.set(clave(cursor), p);
    if (porMes) cursor.setMonth(cursor.getMonth() + 1);
    else cursor.setDate(cursor.getDate() + 1);
  }

  ventas.forEach((v, i) => {
    const p = indice.get(clave(fechas[i]));
    if (!p) return;
    p.gananciaUsd += gananciaVenta(v, tcActual);
    p.facturadoUsd += Number(v.total_usd);
    p.ventas++;
  });
  return { puntos, porMes };
}

// ---------- Rankings ----------

export interface FilaRanking {
  clave: string;
  nombre: string;
  /** Dato secundario ya formateable (unidades, ventas…) */
  cantidad: number;
  montoUsd: number;
  /** Ganancia bruta en dólares (en productos y categorías, solo de lo que tiene costo cargado) */
  gananciaUsd?: number;
  /** Unidades vendidas sin costo cargado: su ganancia no se puede calcular */
  sinCosto?: number;
  extraUsd?: number;
}

/** Por facturación (se usa en productos y métodos de pago) */
function ordenar(filas: Iterable<FilaRanking>): FilaRanking[] {
  return [...filas].sort((a, b) => b.montoUsd - a.montoUsd || b.cantidad - a.cantidad);
}

/** Por ganancia: vendedores, categorías y clientes */
function ordenarPorGanancia(filas: Iterable<FilaRanking>): FilaRanking[] {
  return [...filas].sort((a, b) => (b.gananciaUsd ?? 0) - (a.gananciaUsd ?? 0) || b.cantidad - a.cantidad);
}

/** "iPhone 15 Pro 256 GB · Titanio azul (Usado)" → "iPhone 15 Pro 256 GB": agrupa todos los colores */
function nombreProducto(descripcion: string): string {
  return descripcion.split(' · ')[0].trim() || descripcion;
}

/** Suma un producto vendido a la fila: unidades, facturación y ganancia (si tiene costo) */
function sumarItem(f: FilaRanking, it: VentaAnalitica['venta_items'][number], tc: number | null): void {
  const monto = aUsd(Number(it.precio) * it.cantidad, it.moneda, tc);
  f.cantidad += it.cantidad;
  f.montoUsd += monto;
  if (it.costo === null) f.sinCosto! += it.cantidad;
  else f.gananciaUsd! += monto - aUsd(Number(it.costo) * it.cantidad, it.costo_moneda, tc);
}

/** Productos más vendidos (por facturación), agrupando colores del mismo modelo y capacidad */
export function rankingProductos(ventas: VentaAnalitica[], tcActual: number | null): FilaRanking[] {
  const filas = new Map<string, FilaRanking>();
  for (const v of ventas) {
    const tc = tcDe(v, tcActual);
    for (const it of v.venta_items) {
      const nombre = nombreProducto(it.descripcion);
      const clave = nombre.toLowerCase();
      const f = filas.get(clave) ?? { clave, nombre, cantidad: 0, montoUsd: 0, gananciaUsd: 0, sinCosto: 0 };
      sumarItem(f, it, tc);
      filas.set(clave, f);
    }
  }
  return ordenar(filas.values());
}

/** Rendimiento por vendedor: ventas, ganancia que dejaron y comisiones */
export function rankingVendedores(ventas: VentaAnalitica[], tcActual: number | null): FilaRanking[] {
  const filas = new Map<string, FilaRanking>();
  for (const v of ventas) {
    const clave = v.vendedor_id ?? '-';
    const f = filas.get(clave) ?? { clave, nombre: v.staff?.nombre ?? 'Sin vendedor', cantidad: 0, montoUsd: 0, gananciaUsd: 0, extraUsd: 0 };
    f.cantidad++;
    f.montoUsd += Number(v.total_usd);
    f.gananciaUsd! += gananciaVenta(v, tcActual);
    f.extraUsd! += aUsd(Number(v.comision), v.comision_moneda, tcDe(v, tcActual));
    filas.set(clave, f);
  }
  return ordenarPorGanancia(filas.values());
}

/** Cuánto entró por cada método de pago (en dólares) */
export function rankingPagos(ventas: VentaAnalitica[], tcActual: number | null): FilaRanking[] {
  const filas = new Map<string, FilaRanking>();
  for (const v of ventas) {
    const tc = tcDe(v, tcActual);
    for (const p of v.venta_pagos) {
      const f = filas.get(p.metodo) ?? { clave: p.metodo, nombre: p.metodo, cantidad: 0, montoUsd: 0 };
      f.cantidad++;
      f.montoUsd += aUsd(Number(p.monto), p.moneda, tc);
      filas.set(p.metodo, f);
    }
  }
  return ordenar(filas.values());
}

/** Unidades y ganancia por categoría (si el producto no la tiene: equipo / accesorio) */
export function rankingCategorias(ventas: VentaAnalitica[], tcActual: number | null): FilaRanking[] {
  const filas = new Map<string, FilaRanking>();
  for (const v of ventas) {
    const tc = tcDe(v, tcActual);
    for (const it of v.venta_items) {
      const nombre = it.categoria?.trim() || (esEquipo(null, it.descripcion) ? 'Otros equipos' : 'Otros accesorios');
      const clave = nombre.toLowerCase();
      const f = filas.get(clave) ?? { clave, nombre, cantidad: 0, montoUsd: 0, gananciaUsd: 0, sinCosto: 0 };
      sumarItem(f, it, tc);
      filas.set(clave, f);
    }
  }
  return ordenarPorGanancia(filas.values());
}

export interface ResumenClientes {
  conCliente: number;
  sinCliente: number;
  /** Clientes distintos que compraron en el período */
  unicos: number;
  /** De esos, cuántos compraron más de una vez */
  recurrentes: number;
  mejores: FilaRanking[];
}

export function resumenClientes(ventas: VentaAnalitica[], tcActual: number | null): ResumenClientes {
  const filas = new Map<string, FilaRanking>();
  let sinCliente = 0;
  for (const v of ventas) {
    if (!v.cliente_id) {
      sinCliente++;
      continue;
    }
    const f = filas.get(v.cliente_id) ?? { clave: v.cliente_id, nombre: v.clientes?.nombre ?? 'Cliente', cantidad: 0, montoUsd: 0, gananciaUsd: 0 };
    f.cantidad++;
    f.montoUsd += Number(v.total_usd);
    f.gananciaUsd! += gananciaVenta(v, tcActual);
    filas.set(v.cliente_id, f);
  }
  const lista = ordenarPorGanancia(filas.values());
  return {
    conCliente: ventas.length - sinCliente,
    sinCliente,
    unicos: lista.length,
    recurrentes: lista.filter((f) => f.cantidad > 1).length,
    mejores: lista.slice(0, 5),
  };
}

/** Ventas y ganancia por día de la semana, de lunes a domingo */
export function porDiaSemana(ventas: VentaAnalitica[], tcActual: number | null): FilaRanking[] {
  const filas = DIAS_SEMANA.map((nombre, i) => ({ clave: String(i), nombre, cantidad: 0, montoUsd: 0, gananciaUsd: 0 }));
  for (const v of ventas) {
    const f = filas[fechaDe(v).getDay()];
    f.cantidad++;
    f.montoUsd += Number(v.total_usd);
    f.gananciaUsd += gananciaVenta(v, tcActual);
  }
  return [...filas.slice(1), filas[0]];
}

// ---------- Egresos ----------

export function egresosEnRango(egresos: Egreso[], rango: [Date, Date] | null): Egreso[] {
  if (!rango) return egresos;
  return egresos.filter((g) => {
    const d = new Date(g.fecha);
    return d >= rango[0] && d < rango[1];
  });
}

// ---------- Inventario (foto de hoy, no depende del período) ----------

export interface ProductoQuieto {
  id: string;
  nombre: string;
  dias: number;
  cantidad: number;
}

export interface ResumenInventario {
  unidades: number;
  productosConStock: number;
  costoUsd: number;
  ventaUsd: number;
  /** Unidades con stock sin costo cargado (no suman a costoUsd) */
  sinCosto: number;
  sinPrecio: number;
  enTecnico: number;
  ocultos: number;
  /** Con stock hace más de 60 días */
  quietos: number;
  masAntiguos: ProductoQuieto[];
  porCategoria: FilaRanking[];
}

export function resumenInventario(productos: ProductoConModelo[], tcActual: number | null): ResumenInventario {
  const r: ResumenInventario = {
    unidades: 0, productosConStock: 0, costoUsd: 0, ventaUsd: 0, sinCosto: 0, sinPrecio: 0,
    enTecnico: 0, ocultos: 0, quietos: 0, masAntiguos: [], porCategoria: [],
  };
  const categorias = new Map<string, FilaRanking>();
  const ahora = Date.now();
  const antiguos: ProductoQuieto[] = [];

  for (const p of productos) {
    if (p.en_tecnico) r.enTecnico++;
    if (p.cantidad <= 0) continue;
    r.productosConStock++;
    r.unidades += p.cantidad;
    if (!p.visible || !p.modelos.activo) r.ocultos++;

    if (p.costo === null) r.sinCosto += p.cantidad;
    else r.costoUsd += aUsd(p.costo * p.cantidad, p.costo_moneda, tcActual);
    const precio = p.precio_descuento ?? p.precio;
    if (precio === null) r.sinPrecio += p.cantidad;
    else r.ventaUsd += aUsd(precio * p.cantidad, p.precio_moneda, tcActual);

    const nombreCat = p.modelos.categoria || 'Sin categoría';
    const cat = categorias.get(nombreCat) ?? { clave: nombreCat, nombre: nombreCat, cantidad: 0, montoUsd: 0 };
    cat.cantidad += p.cantidad;
    if (p.costo !== null) cat.montoUsd += aUsd(p.costo * p.cantidad, p.costo_moneda, tcActual);
    categorias.set(nombreCat, cat);

    const dias = Math.floor((ahora - Date.parse(p.creado_en)) / DIA);
    if (dias > 60) r.quietos++;
    antiguos.push({
      id: p.id,
      nombre: [p.modelos.nombre, p.capacidad].filter(Boolean).join(' ') + ` · ${p.modelo_colores.nombre}`,
      dias,
      cantidad: p.cantidad,
    });
  }

  r.masAntiguos = antiguos.sort((a, b) => b.dias - a.dias).slice(0, 5);
  r.porCategoria = [...categorias.values()].sort((a, b) => b.cantidad - a.cantidad);
  return r;
}
