import { Egreso } from '../../core/tipos';
import { normalizar } from '../../core/texto';
import { VentaParaStats } from '../gestion-datos';

/** Categorías que cuentan como "equipo" (el resto son accesorios) */
const EQUIPOS = ['iphone', 'celulares', 'ipad', 'tablet', 'tablets', 'mac', 'compus'];
const PALABRAS_ACCESORIO = ['airpods', 'funda', 'cable', 'cargador', 'jbl', 'vidrio', 'templado', 'auricular', 'parlante', 'watch', 'malla'];

/** ¿El producto vendido es un equipo (celular, tablet, compu) o un accesorio? */
export function esEquipo(categoria: string | null, descripcion: string): boolean {
  if (categoria) return EQUIPOS.includes(normalizar(categoria));
  const d = normalizar(descripcion);
  if (PALABRAS_ACCESORIO.some((p) => d.includes(p))) return false;
  return /iphone|ipad|macbook|\bmac\b|samsung|motorola|xiaomi/.test(d);
}

/** Monto a dólares. USDT cuenta como dólar; pesos con el TC dado (sin TC no se puede convertir → 0). */
export function aUsd(monto: number, moneda: string, tc: number | null): number {
  if (moneda !== 'ARS') return monto;
  return tc ? monto / tc : 0;
}

export interface Estadisticas {
  ventas: number;
  totalUsd: number;
  equipos: number;
  accesorios: number;
  costoUsd: number;
  costoPorMoneda: { USD: number; ARS: number };
  /** Unidades vendidas sin costo cargado (la ganancia de esas no se puede calcular bien) */
  sinCosto: number;
  comisionesUsd: number;
  egresosUsd: number;
  egresosPorMoneda: { USD: number; ARS: number };
  canjesUsd: number;
  brutaUsd: number;
  margen: number;
  netaUsd: number;
  margenNeto: number;
}

/**
 * Números del período. Solo cuentan las ventas registradas (los borradores no).
 * Los pesos de cada venta se convierten con el TC guardado en esa venta; los egresos, con el suyo.
 */
export function calcularEstadisticas(ventas: VentaParaStats[], egresos: Egreso[], tcActual: number | null): Estadisticas {
  const e: Estadisticas = {
    ventas: 0,
    totalUsd: 0,
    equipos: 0,
    accesorios: 0,
    costoUsd: 0,
    costoPorMoneda: { USD: 0, ARS: 0 },
    sinCosto: 0,
    comisionesUsd: 0,
    egresosUsd: 0,
    egresosPorMoneda: { USD: 0, ARS: 0 },
    canjesUsd: 0,
    brutaUsd: 0,
    margen: 0,
    netaUsd: 0,
    margenNeto: 0,
  };

  for (const v of ventas) {
    if (v.estado !== 'publicada') continue;
    const tc = v.tc_dolar ? Number(v.tc_dolar) : tcActual;
    e.ventas++;
    e.totalUsd += Number(v.total_usd);
    e.comisionesUsd += aUsd(Number(v.comision), v.comision_moneda, tc);
    for (const it of v.venta_items) {
      if (esEquipo(it.categoria, it.descripcion)) e.equipos += it.cantidad;
      else e.accesorios += it.cantidad;
      if (it.costo === null) {
        e.sinCosto += it.cantidad;
        continue;
      }
      const costo = Number(it.costo) * it.cantidad;
      e.costoPorMoneda[it.costo_moneda] += costo;
      e.costoUsd += aUsd(costo, it.costo_moneda, tc);
    }
    for (const p of v.venta_pagos) {
      if (p.metodo === 'Canje') e.canjesUsd += aUsd(Number(p.monto), p.moneda, tc);
    }
  }

  for (const g of egresos) {
    const monto = Number(g.monto);
    e.egresosPorMoneda[g.moneda] += monto;
    e.egresosUsd += aUsd(monto, g.moneda, g.tc_dolar ? Number(g.tc_dolar) : tcActual);
  }

  e.brutaUsd = e.totalUsd - e.costoUsd;
  e.margen = e.totalUsd ? e.brutaUsd / e.totalUsd : 0;
  e.netaUsd = e.brutaUsd - e.egresosUsd - e.comisionesUsd;
  e.margenNeto = e.totalUsd ? e.netaUsd / e.totalUsd : 0;
  return e;
}
