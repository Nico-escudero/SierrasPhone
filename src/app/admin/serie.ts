import { Modelo } from '../core/tipos';
import { normalizar } from '../core/texto';

/** Texto de ayuda con las categorías que piden código de serie */
export const AYUDA_SERIE = 'Obligatorio para celulares, usados, tablets, compus, AirPods y cables o cargadores Apple.';

const CATEGORIAS_CON_SERIE = ['iphone', 'celulares', 'ipad', 'tablet', 'tablets', 'mac', 'compus'];

/**
 * ¿Este producto necesita código de serie?
 * Espejo de public.producto_requiere_serie() (migración 20261209120000): mantener las dos iguales.
 */
export function requiereSerie(modelo: Pick<Modelo, 'marca' | 'nombre' | 'categoria'> | null, condicion: string | null): boolean {
  if (condicion === 'Usado') return true;
  if (!modelo) return false;
  const categoria = normalizar(modelo.categoria);
  const nombre = normalizar(modelo.nombre);
  if (CATEGORIAS_CON_SERIE.includes(categoria)) return true;
  if (nombre.includes('airpods')) return true;
  return (
    modelo.marca === 'Apple' &&
    categoria === 'accesorios' &&
    (nombre.includes('cable') || nombre.includes('cargador')) &&
    !nombre.includes('funda')
  );
}

/** Como lo guarda la base: sin espacios a los costados y en mayúsculas */
export function limpiarSerie(valor: string): string {
  return valor.trim().toUpperCase();
}
