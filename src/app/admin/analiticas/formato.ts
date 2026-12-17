const ENTERO = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const UN_DECIMAL = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

/** Dólares redondeados, sin centavos: "US$ 9.575" (negativos: "-US$ 120") */
export function usd(n: number): string {
  const r = Math.round(n);
  return `${r < 0 ? '-' : ''}US$ ${ENTERO.format(Math.abs(r))}`;
}

/** Para ejes: "US$ 0" / "US$ 950" / "US$ 12,5k" */
export function usdCorto(n: number): string {
  if (Math.abs(n) >= 1000) return `US$ ${UN_DECIMAL.format(n / 1000)}k`;
  return `US$ ${ENTERO.format(n)}`;
}

export function entero(n: number): string {
  return ENTERO.format(n);
}

/** 0.234 → "23,4%" */
export function pct(n: number): string {
  return `${UN_DECIMAL.format(n * 100)}%`;
}
