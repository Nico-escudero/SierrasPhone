/** Minúsculas y sin tildes, para buscar ("Cargador" == "cargador", "camara" == "Cámara") */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Para rutas del bucket: minúsculas, sin tildes, sin espacios ni símbolos. "iPad 11\" (A16)" -> "ipad-11-a16" */
export function slug(texto: string): string {
  return normalizar(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Orden natural de capacidades: 128 GB < 256 GB < 1 TB < 2 TB */
export function valorCapacidad(cap: string | null): number {
  if (!cap) return 0;
  const m = /([\d.,]+)\s*(TB|GB)/i.exec(cap);
  if (!m) return Number.MAX_SAFE_INTEGER;
  const n = parseFloat(m[1].replace(',', '.'));
  return m[2].toUpperCase() === 'TB' ? n * 1024 : n;
}

export function ordenarCapacidades(caps: Iterable<string>): string[] {
  return [...caps].sort((a, b) => valorCapacidad(a) - valorCapacidad(b));
}

/** Primera letra de cada palabra en mayúscula y el resto en minúscula: "nICOLAS escudero" → "Nicolas Escudero" (también después de "-" y "'") */
export function capitalizarPalabras(texto: string): string {
  return texto.toLocaleLowerCase('es').replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toLocaleUpperCase('es'));
}
