import { environment } from '../../environments/environment';

/**
 * URL pública de una foto del bucket "modelos" (no necesita el cliente: sirve también en SSR).
 * `version` (imagen_actualizada) va como ?v=: al reemplazar una foto la ruta es la misma,
 * y sin esto el navegador y el CDN siguen mostrando la vieja hasta que vence la cache.
 */
export function urlImagen(path: string | null | undefined, version?: string | null): string | null {
  if (!path) return null;
  const ruta = path.split('/').map(encodeURIComponent).join('/');
  const url = `${environment.supabaseUrl}/storage/v1/object/public/${environment.bucketModelos}/${ruta}`;
  const v = version ? Date.parse(version) : NaN;
  return Number.isNaN(v) ? url : `${url}?v=${v}`;
}
