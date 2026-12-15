import { ProductoConModelo } from '../admin-datos';

const FORMATOS: Record<string, Intl.NumberFormat> = {
  USD: new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  USDT: new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  ARS: new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }),
};
const PREFIJOS: Record<string, string> = { USD: 'US$ ', USDT: 'USDT ', ARS: '$ ' };

/** 1234.5 → "US$ 1.234,50" / "$ 1.235" */
export function dinero(n: number, moneda: string): string {
  return (PREFIJOS[moneda] ?? '') + (FORMATOS[moneda] ?? FORMATOS['USD']).format(n);
}

/** Date → valor de <input type="datetime-local"> en hora local ("2026-12-09T15:05") */
export function aLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Date → "2026-12-09" en hora local (para <input type="date">) */
export function aLocalDia(d: Date): string {
  return aLocalInput(d).slice(0, 10);
}

/** "iPhone 15 Pro 256 GB · Titanio azul (Usado)" — se guarda como copia en la venta */
export function descripcionProducto(p: ProductoConModelo): string {
  const nombre = [p.modelos.nombre, p.capacidad].filter(Boolean).join(' ');
  return `${nombre} · ${p.modelo_colores.nombre}${p.condicion === 'Usado' ? ' (Usado)' : ''}`;
}

/** Ícono de cada método de pago (nombres de <app-icono>) */
export const ICONO_PAGO: Record<string, string> = {
  Efectivo: 'egreso',
  'Efectivo USD': 'egreso',
  Transferencia: 'tarjeta',
  USDT: 'moneda',
  Canje: 'canje',
};

/** Texto corto que acompaña al ícono en los botones de método de pago */
const CORTO_PAGO: Record<string, string> = {
  Efectivo: 'Pesos',
  'Efectivo USD': 'Dólares',
  Transferencia: 'Transf.',
  USDT: 'USDT',
  Canje: 'Canje',
};

export function iconoPago(metodo: string): string {
  return ICONO_PAGO[metodo] ?? 'tarjeta';
}

export function cortoPago(metodo: string): string {
  return CORTO_PAGO[metodo] ?? metodo;
}

/** Texto corto para el historial de ventas: la transferencia muestra la cuenta */
const LISTA_PAGO: Record<string, string> = { Efectivo: 'Pesos', 'Efectivo USD': 'USD', Transferencia: 'Transf.' };

export function etiquetaPagoLista(metodo: string, cuenta?: string | null): string {
  return cuenta ?? LISTA_PAGO[metodo] ?? metodo;
}
